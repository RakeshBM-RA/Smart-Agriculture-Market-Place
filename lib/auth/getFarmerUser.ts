import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { parseSessionToken, SESSION_COOKIE } from './session';
import { verifySuperAdminRequest, type VerifiedAdminContext } from './adminSecurity';
import type { MarketplaceRole } from '@/lib/types/marketplace';
import { getDbPool } from '@/lib/db/mysql';

export interface AuthenticatedFarmer {
  id: number;
  name: string;
  email: string;
  phone?: string;
  role: string;
  farmName?: string;
  state?: string;
  district?: string;
  villageOrCity?: string;
  isVerified?: boolean;
  verificationStatus?: string;
}

export interface VerifiedSession {
  userId: number;
  modeRole: MarketplaceRole;
  expiresAt: number;
}

export function parsePositiveDbId(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str) return null;

  if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(str)) return null;

  const stripped = /^(?:ord-|usr-|addr-|cart-|farm-)?(\d+)$/i.exec(str);
  if (!stripped) return null;

  const num = Number(stripped[1]);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return num;
}

export async function getVerifiedSession(): Promise<VerifiedSession | null> {
  try {
    const cookieStore = await cookies();
    const identity = await parseSessionToken(cookieStore.get(SESSION_COOKIE)?.value);
    if (!identity) return null;

    const userId = parsePositiveDbId(identity.userId);
    if (!userId) return null;

    return {
      userId,
      modeRole: identity.modeRole,
      expiresAt: identity.expiresAt,
    };
  } catch {
    return null;
  }
}

export async function getAuthenticatedSession(): Promise<{
  dbUser: any;
  modeRole: MarketplaceRole;
} | null> {
  const session = await getVerifiedSession();
  if (!session) return null;

  const pool = getDbPool();
  const [rows]: any = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [session.userId]);
  if (!rows || rows.length === 0) return null;

  return { dbUser: rows[0], modeRole: session.modeRole };
}

export async function getSessionUserId(): Promise<number | null> {
  const session = await getVerifiedSession();
  return session?.userId ?? null;
}

export async function getAuthenticatedUserStrict() {
  try {
    const auth = await getAuthenticatedSession();
    return auth?.dbUser ?? null;
  } catch {
    return null;
  }
}

function unauthorizedResponse() {
  return NextResponse.json(
    { success: false, error: 'Authentication required. Please sign in.' },
    { status: 401 },
  );
}

function authUnavailableResponse() {
  return NextResponse.json(
    { success: false, error: 'Authentication service unavailable. Please try again shortly.' },
    { status: 503 },
  );
}

export async function requireSessionUser(): Promise<
  { ok: true; user: any; modeRole: MarketplaceRole } | { ok: false; response: NextResponse }
> {
  let auth: Awaited<ReturnType<typeof getAuthenticatedSession>>;
  try {
    auth = await getAuthenticatedSession();
  } catch {
    return { ok: false, response: authUnavailableResponse() };
  }

  if (!auth) {
    return { ok: false, response: unauthorizedResponse() };
  }

  const acctStatus = String(auth.dbUser.account_status || 'ACTIVE').toUpperCase();
  if (acctStatus !== 'ACTIVE') {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Account is suspended or locked. Please contact platform support.' },
        { status: 403 },
      ),
    };
  }

  return { ok: true, user: auth.dbUser, modeRole: auth.modeRole };
}

export async function requireAdminUser(req?: NextRequest): Promise<
  { ok: true; user: any; modeRole: MarketplaceRole; adminContext: VerifiedAdminContext } | { ok: false; response: NextResponse }
> {
  const res = await verifySuperAdminRequest(req);
  if (!res.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, code: res.code, error: res.error },
        { status: res.status },
      ),
    };
  }

  return {
    ok: true,
    user: res.adminUser,
    modeRole: 'ADMIN',
    adminContext: res,
  };
}

export async function requireAuthenticatedFarmer(): Promise<
  { ok: true; farmer: AuthenticatedFarmer } | { ok: false; response: NextResponse }
> {
  let auth: Awaited<ReturnType<typeof getAuthenticatedSession>>;
  try {
    auth = await getAuthenticatedSession();
  } catch {
    return { ok: false, response: authUnavailableResponse() };
  }

  if (!auth) {
    return { ok: false, response: unauthorizedResponse() };
  }

  const r = auth.dbUser;
  const dbRole = String(r.role || '').toLowerCase();
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const isAdmin = dbRole === 'admin' || (adminEmail && String(r.email || '').toLowerCase() === adminEmail);

  if (auth.modeRole !== 'FARMER' && !isAdmin) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Forbidden: Farmer account role is required for this action.' },
        { status: 403 },
      ),
    };
  }

  return {
    ok: true,
    farmer: {
      id: Number(r.id),
      name: r.name,
      email: r.email,
      phone: r.phone,
      role: auth.modeRole,
      farmName: r.farm_name || undefined,
      state: r.state || undefined,
      district: r.district || undefined,
      villageOrCity: r.village_or_city || undefined,
      isVerified: r.is_verified === 1,
      verificationStatus: r.verification_status || 'UNVERIFIED',
    },
  };
}

export async function getAuthenticatedFarmer(_req?: Request): Promise<AuthenticatedFarmer> {
  const res = await requireAuthenticatedFarmer();
  if (res.ok) return res.farmer;

  const err: any = new Error('Farmer authentication required.');
  err.statusCode = res.response.status;
  throw err;
}

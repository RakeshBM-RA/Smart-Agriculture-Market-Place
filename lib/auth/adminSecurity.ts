import crypto from 'crypto';
import { cookies, headers } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { decryptSession, encryptSession, getCookieOptions } from './session';

export const ADMIN_SESSION_COOKIE = 'sam_admin_session';
export const ADMIN_CSRF_COOKIE = 'sam_admin_csrf';
export const ADMIN_2FA_PENDING_COOKIE = 'sam_admin_2fa_pending';

export interface SecurityPolicyConfig {
  ipAllowlistEnabled: boolean;
  allowedIps: string[];
  require2faForAdmin: boolean;
  sessionTimeoutMinutes: number;
  maxLoginAttempts: number;
  lockoutMinutes: number;
}

const DEFAULT_SECURITY_POLICY: SecurityPolicyConfig = {
  ipAllowlistEnabled: false,
  allowedIps: [],
  require2faForAdmin: false,
  sessionTimeoutMinutes: 240,
  maxLoginAttempts: 5,
  lockoutMinutes: 15,
};

interface AdminTokenPayload {
  sub: string;
  jti: string;
  scope: 'SUPER_ADMIN';
  twoFa: boolean;
  exp: number;
}

interface PendingTwoFactorPayload {
  sub: string;
  email: string;
  rememberMe: boolean;
  exp: number;
}

export function normalizeIp(rawIp: string | null | undefined): string {
  const first = String(rawIp || '').split(',')[0].trim();
  if (!first || first === '::1' || first === '::ffff:127.0.0.1' || first === 'localhost') {
    return '127.0.0.1';
  }
  if (first.startsWith('::ffff:')) {
    return first.slice(7);
  }
  return first;
}

export async function getRequestClientInfo(req?: NextRequest) {
  if (req) {
    const ip = normalizeIp(
      req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || '127.0.0.1'
    );
    const userAgent = String(req.headers.get('user-agent') || 'unknown').slice(0, 250);
    return { ip, userAgent };
  }
  try {
    const h = await headers();
    const ip = normalizeIp(
      h.get('x-forwarded-for') || h.get('x-real-ip') || '127.0.0.1'
    );
    const userAgent = String(h.get('user-agent') || 'unknown').slice(0, 250);
    return { ip, userAgent };
  } catch {
    return { ip: '127.0.0.1', userAgent: 'unknown' };
  }
}

export async function getSecurityPolicy(): Promise<SecurityPolicyConfig> {
  try {
    const pool = getDbPool();
    const [rows]: any = await pool.query(
      'SELECT setting_value FROM platform_settings WHERE setting_key = ? LIMIT 1',
      ['security_policy']
    );
    if (!rows || rows.length === 0) return DEFAULT_SECURITY_POLICY;
    const raw =
      typeof rows[0].setting_value === 'string'
        ? JSON.parse(rows[0].setting_value)
        : rows[0].setting_value;
    return {
      ipAllowlistEnabled: Boolean(raw?.ipAllowlistEnabled),
      allowedIps: Array.isArray(raw?.allowedIps)
        ? raw.allowedIps.map((x: unknown) => normalizeIp(String(x))).filter(Boolean)
        : [],
      require2faForAdmin: Boolean(raw?.require2faForAdmin),
      sessionTimeoutMinutes: Math.max(15, Math.min(1440, Number(raw?.sessionTimeoutMinutes) || 240)),
      maxLoginAttempts: Math.max(3, Math.min(20, Number(raw?.maxLoginAttempts) || 5)),
      lockoutMinutes: Math.max(1, Math.min(120, Number(raw?.lockoutMinutes) || 15)),
    };
  } catch {
    return DEFAULT_SECURITY_POLICY;
  }
}

export function isIpAllowed(clientIp: string, policy: SecurityPolicyConfig): boolean {
  if (!policy.ipAllowlistEnabled) return true;
  if (!policy.allowedIps || policy.allowedIps.length === 0) return true;
  const norm = normalizeIp(clientIp);
  return policy.allowedIps.some((allowed) => normalizeIp(allowed) === norm);
}

export async function checkAdminLoginRateLimit(identifier: string, ip: string): Promise<{
  allowed: boolean;
  remainingAttempts: number;
  retryAfterSec: number;
}> {
  const policy = await getSecurityPolicy();
  const pool = getDbPool();
  const cleanId = String(identifier || '').trim().toLowerCase();

  try {
    const [rows]: any = await pool.query(
      `SELECT COUNT(*) AS failedCount, MAX(created_at) AS lastFailedAt
       FROM admin_login_attempts
       WHERE success = 0
         AND created_at >= DATE_SUB(NOW(), INTERVAL ? MINUTE)
         AND (ip_address = ? OR LOWER(identifier) = ?)`,
      [policy.lockoutMinutes, ip, cleanId]
    );

    const failedCount = Number(rows?.[0]?.failedCount || 0);
    if (failedCount >= policy.maxLoginAttempts) {
      const lastMs = rows?.[0]?.lastFailedAt ? new Date(rows[0].lastFailedAt).getTime() : Date.now();
      const unlockAt = lastMs + policy.lockoutMinutes * 60 * 1000;
      const retryAfterSec = Math.max(30, Math.ceil((unlockAt - Date.now()) / 1000));
      return {
        allowed: false,
        remainingAttempts: 0,
        retryAfterSec,
      };
    }

    return {
      allowed: true,
      remainingAttempts: Math.max(0, policy.maxLoginAttempts - failedCount),
      retryAfterSec: 0,
    };
  } catch {
    return { allowed: true, remainingAttempts: policy.maxLoginAttempts, retryAfterSec: 0 };
  }
}

export async function recordAdminLoginAttempt(params: {
  identifier: string;
  ip: string;
  userAgent: string;
  success: boolean;
  failureReason?: string | null;
}) {
  try {
    const pool = getDbPool();
    await pool.query(
      `INSERT INTO admin_login_attempts (identifier, ip_address, user_agent, success, failure_reason)
       VALUES (?, ?, ?, ?, ?)`,
      [
        String(params.identifier || '').slice(0, 145),
        params.ip.slice(0, 60),
        params.userAgent.slice(0, 250),
        params.success ? 1 : 0,
        params.failureReason ? String(params.failureReason).slice(0, 250) : null,
      ]
    );
  } catch (err) {
    console.warn('recordAdminLoginAttempt error:', err);
  }
}

export async function logAdminAudit(params: {
  adminUserId?: number | null;
  adminEmail?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | number | null;
  details?: Record<string, any> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  try {
    const pool = getDbPool();
    const info = params.ipAddress ? { ip: params.ipAddress, userAgent: params.userAgent || '' } : await getRequestClientInfo();
    await pool.query(
      `INSERT INTO admin_audit_logs
         (admin_user_id, admin_email, action, target_type, target_id, details, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.adminUserId ?? null,
        params.adminEmail ? String(params.adminEmail).slice(0, 145) : null,
        String(params.action).slice(0, 115),
        params.targetType ? String(params.targetType).slice(0, 75) : null,
        params.targetId != null ? String(params.targetId).slice(0, 75) : null,
        params.details ? JSON.stringify(params.details) : null,
        info.ip.slice(0, 60),
        String(params.userAgent || info.userAgent).slice(0, 250),
      ]
    );
  } catch (err) {
    console.warn('logAdminAudit error:', err);
  }
}

export function generateCsrfToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function getReadableCsrfCookieOptions(maxAge: number) {
  const isHttps = (process.env.NEXT_PUBLIC_APP_URL || '').startsWith('https://');
  return {
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production' && isHttps,
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  };
}

export async function createAndAttachAdminSession(params: {
  response: NextResponse;
  adminUserId: number;
  is2faVerified: boolean;
  ip: string;
  userAgent: string;
  rememberMe?: boolean;
}) {
  const policy = await getSecurityPolicy();
  const baseMinutes = params.rememberMe === false ? 120 : policy.sessionTimeoutMinutes;
  const maxAgeSec = baseMinutes * 60;
  const jti = crypto.randomBytes(24).toString('hex');
  const expUnix = Math.floor(Date.now() / 1000) + maxAgeSec;
  const expiresAtDate = new Date(expUnix * 1000);

  const pool = getDbPool();
  await pool.query(
    `INSERT INTO admin_sessions (session_token_id, admin_user_id, ip_address, user_agent, is_2fa_verified, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [jti, params.adminUserId, params.ip, params.userAgent, params.is2faVerified ? 1 : 0, expiresAtDate]
  );

  await pool.query(
    'UPDATE users SET last_login_at = NOW(), last_login_ip = ? WHERE id = ?',
    [params.ip, params.adminUserId]
  );

  const token = await encryptSession<AdminTokenPayload>({
    sub: String(params.adminUserId),
    jti,
    scope: 'SUPER_ADMIN',
    twoFa: params.is2faVerified,
    exp: expUnix,
  });

  const csrfToken = generateCsrfToken();
  params.response.cookies.set(ADMIN_SESSION_COOKIE, token, getCookieOptions(maxAgeSec));
  params.response.cookies.set(ADMIN_CSRF_COOKIE, csrfToken, getReadableCsrfCookieOptions(maxAgeSec));
  return { jti, csrfToken, expiresAt: expiresAtDate.toISOString() };
}

export async function attachPendingTwoFactorCookie(
  response: NextResponse,
  payload: { userId: number; email: string; rememberMe: boolean }
) {
  const maxAgeSec = 5 * 60;
  const token = await encryptSession<PendingTwoFactorPayload>({
    sub: String(payload.userId),
    email: payload.email,
    rememberMe: payload.rememberMe,
    exp: Math.floor(Date.now() / 1000) + maxAgeSec,
  });
  response.cookies.set(ADMIN_2FA_PENDING_COOKIE, token, getCookieOptions(maxAgeSec));
}

export async function readPendingTwoFactorCookie(): Promise<PendingTwoFactorPayload | null> {
  try {
    const store = await cookies();
    const raw = store.get(ADMIN_2FA_PENDING_COOKIE)?.value;
    if (!raw) return null;
    const decoded = await decryptSession<PendingTwoFactorPayload>(raw);
    if (!decoded || decoded.exp <= Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function clearAdminCookies(response: NextResponse) {
  response.cookies.set(ADMIN_SESSION_COOKIE, '', getCookieOptions(0));
  response.cookies.set(ADMIN_CSRF_COOKIE, '', getReadableCsrfCookieOptions(0));
  response.cookies.set(ADMIN_2FA_PENDING_COOKIE, '', getCookieOptions(0));
}

export function verifySameOriginRequest(req: NextRequest): boolean {
  const host = req.headers.get('host');
  if (!host) return true;
  const origin = req.headers.get('origin');
  const referer = req.headers.get('referer');

  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) return false;
    } catch {
      return false;
    }
  } else if (referer) {
    try {
      const refHost = new URL(referer).host;
      if (refHost !== host) return false;
    } catch {
      return false;
    }
  }
  return true;
}

export async function verifyAdminCsrf(req: NextRequest): Promise<boolean> {
  if (!verifySameOriginRequest(req)) return false;

  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  const headerToken = req.headers.get('x-admin-csrf') || '';
  const cookieToken = req.cookies.get(ADMIN_CSRF_COOKIE)?.value || '';
  if (!headerToken || !cookieToken) return false;

  const a = Buffer.from(headerToken, 'utf8');
  const b = Buffer.from(cookieToken, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export interface VerifiedAdminContext {
  ok: true;
  adminUser: {
    id: number;
    name: string;
    email: string;
    phone: string;
    role: 'admin';
    accountStatus: string;
    twoFactorEnabled: boolean;
    lastLoginAt: string | null;
    lastLoginIp: string | null;
  };
  sessionId: string;
  expiresAt: string;
  is2faVerified: boolean;
  clientIp: string;
  userAgent: string;
}

export type AdminVerificationFailure = {
  ok: false;
  code: 'UNAUTHENTICATED' | 'FORBIDDEN' | 'SUSPENDED' | 'IP_BLOCKED' | 'SESSION_REVOKED' | 'TWO_FACTOR_REQUIRED' | 'CSRF_INVALID' | 'DB_ERROR';
  error: string;
  status: number;
};

export async function verifySuperAdminRequest(req?: NextRequest): Promise<
  VerifiedAdminContext | AdminVerificationFailure
> {
  try {
    const store = await cookies();
    const rawToken = req?.cookies.get(ADMIN_SESSION_COOKIE)?.value ?? store.get(ADMIN_SESSION_COOKIE)?.value;
    if (!rawToken) {
      return {
        ok: false,
        code: 'UNAUTHENTICATED',
        error: 'Super Admin authentication required. Sign in at /admin/login.',
        status: 401,
      };
    }

    const decoded = await decryptSession<AdminTokenPayload>(rawToken);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!decoded || decoded.scope !== 'SUPER_ADMIN' || !decoded.jti || !decoded.sub || decoded.exp <= nowSec) {
      return {
        ok: false,
        code: 'UNAUTHENTICATED',
        error: 'Admin session expired or invalid. Please sign in again.',
        status: 401,
      };
    }

    const { ip, userAgent } = await getRequestClientInfo(req);
    const policy = await getSecurityPolicy();
    if (!isIpAllowed(ip, policy)) {
      return {
        ok: false,
        code: 'IP_BLOCKED',
        error: `Access denied: client IP (${ip}) is not on the Super Admin allowlist.`,
        status: 403,
      };
    }

    if (req) {
      const csrfOk = await verifyAdminCsrf(req);
      if (!csrfOk) {
        return {
          ok: false,
          code: 'CSRF_INVALID',
          error: 'Invalid or missing CSRF verification token.',
          status: 403,
        };
      }
    }

    const pool = getDbPool();
    const [rows]: any = await pool.query(
      `SELECT s.session_token_id, s.is_2fa_verified, s.revoked_at, s.expires_at,
              u.id, u.name, u.email, u.phone, u.role, u.account_status,
              u.two_factor_enabled, u.last_login_at, u.last_login_ip
       FROM admin_sessions s
       INNER JOIN users u ON s.admin_user_id = u.id
       WHERE s.session_token_id = ? AND u.id = ?
       LIMIT 1`,
      [decoded.jti, Number(decoded.sub)]
    );

    if (!rows || rows.length === 0) {
      return {
        ok: false,
        code: 'SESSION_REVOKED',
        error: 'Admin session no longer exists. Please sign in again.',
        status: 401,
      };
    }

    const row = rows[0];
    if (row.revoked_at || new Date(row.expires_at).getTime() <= Date.now()) {
      return {
        ok: false,
        code: 'SESSION_REVOKED',
        error: 'Admin session has expired or been revoked.',
        status: 401,
      };
    }

    if (String(row.role || '').toLowerCase() !== 'admin') {
      return {
        ok: false,
        code: 'FORBIDDEN',
        error: 'Forbidden: Super Admin privileges are required.',
        status: 403,
      };
    }

    if (String(row.account_status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
      return {
        ok: false,
        code: 'SUSPENDED',
        error: 'Administrator account is suspended or locked.',
        status: 403,
      };
    }

    const twoFaEnabled = row.two_factor_enabled === 1;
    const is2faVerified = row.is_2fa_verified === 1;
    if (twoFaEnabled && !is2faVerified) {
      return {
        ok: false,
        code: 'TWO_FACTOR_REQUIRED',
        error: 'Two-factor authentication verification required.',
        status: 401,
      };
    }

    // Update last_active_at best-effort
    pool
      .query('UPDATE admin_sessions SET last_active_at = NOW() WHERE session_token_id = ?', [decoded.jti])
      .catch(() => {});

    return {
      ok: true,
      adminUser: {
        id: Number(row.id),
        name: row.name,
        email: row.email,
        phone: row.phone || '',
        role: 'admin',
        accountStatus: row.account_status || 'ACTIVE',
        twoFactorEnabled: twoFaEnabled,
        lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
        lastLoginIp: row.last_login_ip || null,
      },
      sessionId: row.session_token_id,
      expiresAt: new Date(row.expires_at).toISOString(),
      is2faVerified,
      clientIp: ip,
      userAgent,
    };
  } catch (err: any) {
    console.error('verifySuperAdminRequest error:', err);
    return {
      ok: false,
      code: 'DB_ERROR',
      error: 'Admin verification service temporarily unavailable.',
      status: 503,
    };
  }
}

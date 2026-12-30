import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { verifyPasswordPbkdf2 } from '@/lib/auth/password';
import {
  attachPendingTwoFactorCookie,
  checkAdminLoginRateLimit,
  createAndAttachAdminSession,
  getRequestClientInfo,
  getSecurityPolicy,
  isIpAllowed,
  logAdminAudit,
  recordAdminLoginAttempt,
  verifySameOriginRequest,
} from '@/lib/auth/adminSecurity';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    if (!verifySameOriginRequest(req)) {
      return NextResponse.json(
        { success: false, error: 'Cross-origin admin authentication request blocked.' },
        { status: 403 }
      );
    }

    const { ip, userAgent } = await getRequestClientInfo(req);
    const policy = await getSecurityPolicy();
    if (!isIpAllowed(ip, policy)) {
      await recordAdminLoginAttempt({
        identifier: 'ip-blocked',
        ip,
        userAgent,
        success: false,
        failureReason: 'IP not on allowlist',
      });
      return NextResponse.json(
        { success: false, error: `Access denied: IP ${ip} is not authorized on the admin allowlist.` },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const identifier = String(body.identifier || body.email || '').trim();
    const password = String(body.password || '');
    const rememberMe = body.rememberMe !== false;

    if (!identifier || !password) {
      return NextResponse.json(
        { success: false, error: 'Administrator email/phone and password are required.' },
        { status: 400 }
      );
    }

    const rate = await checkAdminLoginRateLimit(identifier, ip);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          success: false,
          code: 'RATE_LIMITED',
          error: `Too many failed login attempts. Try again in ${rate.retryAfterSec} seconds.`,
        },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } }
      );
    }

    const pool = getDbPool();
    const normalizedEmail = identifier.toLowerCase();
    const digits = identifier.replace(/\D/g, '').slice(-10);

    let dbUser: any = null;
    const [emailRows]: any = await pool.query(
      'SELECT * FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1',
      [normalizedEmail]
    );
    if (emailRows && emailRows.length > 0) {
      dbUser = emailRows[0];
    } else if (digits.length === 10) {
      const [phoneRows]: any = await pool.query(
        'SELECT * FROM users WHERE phone IS NOT NULL AND phone != "" AND role = "admin"'
      );
      dbUser =
        (phoneRows || []).find((r: any) => {
          const d = String(r.phone || '').replace(/\D/g, '');
          return (d.length >= 10 ? d.slice(-10) : d) === digits;
        }) || null;
    }

    if (!dbUser || !verifyPasswordPbkdf2(password, String(dbUser.password || ''))) {
      await recordAdminLoginAttempt({
        identifier,
        ip,
        userAgent,
        success: false,
        failureReason: 'Invalid credentials',
      });
      return NextResponse.json(
        { success: false, error: 'Invalid administrator credentials.' },
        { status: 401 }
      );
    }

    if (String(dbUser.role || '').toLowerCase() !== 'admin') {
      await recordAdminLoginAttempt({
        identifier,
        ip,
        userAgent,
        success: false,
        failureReason: `Non-admin role attempted /admin/login (${dbUser.role})`,
      });
      await logAdminAudit({
        adminUserId: Number(dbUser.id),
        adminEmail: dbUser.email,
        action: 'ADMIN_LOGIN_DENIED_ROLE',
        targetType: 'user',
        targetId: dbUser.id,
        details: { attemptedRole: dbUser.role },
        ipAddress: ip,
        userAgent,
      });
      return NextResponse.json(
        {
          success: false,
          code: 'FORBIDDEN',
          error: 'Access denied: Farmers and buyers cannot access the Super Admin Console.',
        },
        { status: 403 }
      );
    }

    if (String(dbUser.account_status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
      await recordAdminLoginAttempt({
        identifier,
        ip,
        userAgent,
        success: false,
        failureReason: `Account status ${dbUser.account_status}`,
      });
      return NextResponse.json(
        { success: false, error: 'Administrator account is suspended or locked.' },
        { status: 403 }
      );
    }

    // Two-factor authentication challenge if enabled on account
    if (dbUser.two_factor_enabled === 1 && dbUser.two_factor_secret_enc) {
      const res = NextResponse.json({
        success: true,
        requiresTwoFactor: true,
        adminName: dbUser.name,
        message: 'Enter the 6-digit authenticator code or backup code to complete sign-in.',
      });
      await attachPendingTwoFactorCookie(res, {
        userId: Number(dbUser.id),
        email: dbUser.email,
        rememberMe,
      });
      return res;
    }

    const res = NextResponse.json({
      success: true,
      requiresTwoFactor: false,
      admin: {
        id: Number(dbUser.id),
        name: dbUser.name,
        email: dbUser.email,
        role: 'admin',
        twoFactorEnabled: false,
      },
    });

    const sess = await createAndAttachAdminSession({
      response: res,
      adminUserId: Number(dbUser.id),
      is2faVerified: false,
      ip,
      userAgent,
      rememberMe,
    });

    await recordAdminLoginAttempt({
      identifier: dbUser.email,
      ip,
      userAgent,
      success: true,
    });

    await logAdminAudit({
      adminUserId: Number(dbUser.id),
      adminEmail: dbUser.email,
      action: 'ADMIN_LOGIN_SUCCESS',
      targetType: 'admin_session',
      targetId: sess.jti,
      details: { twoFactor: false, rememberMe },
      ipAddress: ip,
      userAgent,
    });

    return res;
  } catch (err: any) {
    console.error('Admin login error:', err);
    return NextResponse.json(
      { success: false, error: 'Authentication service error.' },
      { status: 500 }
    );
  }
}

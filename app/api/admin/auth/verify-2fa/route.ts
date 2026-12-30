import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import {
  ADMIN_2FA_PENDING_COOKIE,
  checkAdminLoginRateLimit,
  createAndAttachAdminSession,
  getRequestClientInfo,
  logAdminAudit,
  readPendingTwoFactorCookie,
  recordAdminLoginAttempt,
  verifySameOriginRequest,
} from '@/lib/auth/adminSecurity';
import { consumeBackupCode, decryptTwoFactorSecret, verifyTotpCode } from '@/lib/auth/totp';
import { getCookieOptions } from '@/lib/auth/session';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    if (!verifySameOriginRequest(req)) {
      return NextResponse.json(
        { success: false, error: 'Cross-origin request blocked.' },
        { status: 403 }
      );
    }

    const pending = await readPendingTwoFactorCookie();
    if (!pending) {
      return NextResponse.json(
        { success: false, error: '2FA verification session expired. Please sign in again.' },
        { status: 401 }
      );
    }

    const { ip, userAgent } = await getRequestClientInfo(req);
    const rate = await checkAdminLoginRateLimit(pending.email, ip);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          success: false,
          code: 'RATE_LIMITED',
          error: `Too many failed 2FA attempts. Wait ${rate.retryAfterSec}s before retrying.`,
        },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const code = String(body.code || '').trim();
    if (!code) {
      return NextResponse.json(
        { success: false, error: '6-digit verification code or backup code is required.' },
        { status: 400 }
      );
    }

    const pool = getDbPool();
    const [rows]: any = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [
      Number(pending.sub),
    ]);
    const dbUser = rows?.[0];

    if (!dbUser || String(dbUser.role || '').toLowerCase() !== 'admin' || dbUser.account_status !== 'ACTIVE') {
      return NextResponse.json(
        { success: false, error: 'Administrator account unavailable.' },
        { status: 403 }
      );
    }

    const secret = decryptTwoFactorSecret(dbUser.two_factor_secret_enc);
    if (!secret) {
      return NextResponse.json(
        { success: false, error: 'Two-factor secret configuration missing on account.' },
        { status: 500 }
      );
    }

    let verifiedMethod: 'totp' | 'backup' | null = null;
    if (verifyTotpCode(secret, code)) {
      verifiedMethod = 'totp';
    } else {
      const backupRes = consumeBackupCode(code, dbUser.two_factor_backup_hashes);
      if (backupRes.matched) {
        verifiedMethod = 'backup';
        await pool.query('UPDATE users SET two_factor_backup_hashes = ? WHERE id = ?', [
          JSON.stringify(backupRes.remainingHashes),
          dbUser.id,
        ]);
      }
    }

    if (!verifiedMethod) {
      await recordAdminLoginAttempt({
        identifier: dbUser.email,
        ip,
        userAgent,
        success: false,
        failureReason: 'Invalid 2FA code',
      });
      return NextResponse.json(
        { success: false, error: 'Invalid 2FA authenticator or backup code.' },
        { status: 401 }
      );
    }

    const res = NextResponse.json({
      success: true,
      admin: {
        id: Number(dbUser.id),
        name: dbUser.name,
        email: dbUser.email,
        role: 'admin',
        twoFactorEnabled: true,
      },
    });
    res.cookies.set(ADMIN_2FA_PENDING_COOKIE, '', getCookieOptions(0));

    const sess = await createAndAttachAdminSession({
      response: res,
      adminUserId: Number(dbUser.id),
      is2faVerified: true,
      ip,
      userAgent,
      rememberMe: pending.rememberMe,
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
      action: 'ADMIN_LOGIN_2FA_SUCCESS',
      targetType: 'admin_session',
      targetId: sess.jti,
      details: { verifiedMethod },
      ipAddress: ip,
      userAgent,
    });

    return res;
  } catch (err: any) {
    console.error('Admin 2FA error:', err);
    return NextResponse.json({ success: false, error: '2FA verification failed.' }, { status: 500 });
  }
}

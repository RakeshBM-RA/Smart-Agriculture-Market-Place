import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireAdminUser } from '@/lib/auth/getFarmerUser';
import { getSecurityPolicy, logAdminAudit, normalizeIp } from '@/lib/auth/adminSecurity';
import {
  buildOtpAuthUri,
  decryptTwoFactorSecret,
  encryptTwoFactorSecret,
  generateBackupCodes,
  generateTotpSecret,
  verifyTotpCode,
} from '@/lib/auth/totp';
import { verifyPasswordPbkdf2 } from '@/lib/auth/password';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const pool = getDbPool();

    const policy = await getSecurityPolicy();

    const [sessions]: any = await pool.query(`
      SELECT s.id, s.session_token_id, s.admin_user_id, s.ip_address, s.user_agent,
             s.is_2fa_verified, s.revoked_at, s.expires_at, s.last_active_at, s.created_at,
             u.name AS admin_name, u.email AS admin_email
      FROM admin_sessions s
      LEFT JOIN users u ON s.admin_user_id = u.id
      ORDER BY s.id DESC
      LIMIT 40
    `);

    const [loginAttempts]: any = await pool.query(`
      SELECT id, identifier, ip_address, user_agent, success, failure_reason, created_at
      FROM admin_login_attempts
      ORDER BY id DESC
      LIMIT 50
    `);

    const [auditLogs]: any = await pool.query(`
      SELECT id, admin_user_id, admin_email, action, target_type, target_id, details, ip_address, created_at
      FROM admin_audit_logs
      ORDER BY id DESC
      LIMIT 80
    `);

    return NextResponse.json({
      success: true,
      currentAdmin: auth.adminContext.adminUser,
      currentSessionId: auth.adminContext.sessionId,
      clientIp: auth.adminContext.clientIp,
      policy,
      sessions: (sessions || []).map((s: any) => ({
        ...s,
        isCurrent: s.session_token_id === auth.adminContext.sessionId,
        isActive: !s.revoked_at && new Date(s.expires_at).getTime() > Date.now(),
      })),
      loginAttempts: loginAttempts || [],
      auditLogs: auditLogs || [],
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const body = await req.json();
    const action = String(body.action || '');
    const pool = getDbPool();

    if (action === 'init_2fa') {
      const secret = generateTotpSecret();
      const encSecret = encryptTwoFactorSecret(secret);
      const otpauthUri = buildOtpAuthUri({
        secret,
        accountEmail: auth.user.email,
      });

      // Store pending encrypted secret until verified by enable_2fa
      await pool.query(
        'UPDATE users SET two_factor_secret_enc = ? WHERE id = ?',
        [encSecret, auth.user.id]
      );

      await logAdminAudit({
        adminUserId: auth.user.id,
        adminEmail: auth.user.email,
        action: 'ADMIN_2FA_INIT_SETUP',
        targetType: 'user',
        targetId: auth.user.id,
        ipAddress: auth.adminContext.clientIp,
        userAgent: auth.adminContext.userAgent,
      });

      return NextResponse.json({
        success: true,
        secret,
        otpauthUri,
      });
    }

    if (action === 'enable_2fa') {
      const code = String(body.code || '').trim();
      const [rows]: any = await pool.query('SELECT two_factor_secret_enc FROM users WHERE id = ? LIMIT 1', [
        auth.user.id,
      ]);
      const secret = decryptTwoFactorSecret(rows?.[0]?.two_factor_secret_enc);
      if (!secret) {
        return NextResponse.json({ success: false, error: 'Initialize 2FA setup first.' }, { status: 400 });
      }
      if (!verifyTotpCode(secret, code)) {
        return NextResponse.json({ success: false, error: 'Invalid 6-digit TOTP code. Check device clock and try again.' }, { status: 400 });
      }

      const backup = generateBackupCodes(8);
      await pool.query(
        'UPDATE users SET two_factor_enabled = 1, two_factor_backup_hashes = ? WHERE id = ?',
        [JSON.stringify(backup.hashed), auth.user.id]
      );
      await pool.query('UPDATE admin_sessions SET is_2fa_verified = 1 WHERE session_token_id = ?', [
        auth.adminContext.sessionId,
      ]);

      await logAdminAudit({
        adminUserId: auth.user.id,
        adminEmail: auth.user.email,
        action: 'ADMIN_2FA_ENABLED',
        targetType: 'user',
        targetId: auth.user.id,
        ipAddress: auth.adminContext.clientIp,
        userAgent: auth.adminContext.userAgent,
      });

      return NextResponse.json({
        success: true,
        backupCodes: backup.plain,
      });
    }

    if (action === 'disable_2fa') {
      const password = String(body.password || '');
      const [rows]: any = await pool.query('SELECT password FROM users WHERE id = ? LIMIT 1', [
        auth.user.id,
      ]);
      if (!rows?.[0] || !verifyPasswordPbkdf2(password, String(rows[0].password || ''))) {
        return NextResponse.json({ success: false, error: 'Current administrator password is required to disable 2FA.' }, { status: 401 });
      }

      await pool.query(
        'UPDATE users SET two_factor_enabled = 0, two_factor_secret_enc = NULL, two_factor_backup_hashes = NULL WHERE id = ?',
        [auth.user.id]
      );

      await logAdminAudit({
        adminUserId: auth.user.id,
        adminEmail: auth.user.email,
        action: 'ADMIN_2FA_DISABLED',
        targetType: 'user',
        targetId: auth.user.id,
        ipAddress: auth.adminContext.clientIp,
        userAgent: auth.adminContext.userAgent,
      });

      return NextResponse.json({ success: true });
    }

    if (action === 'revoke_session') {
      const targetJti = String(body.sessionTokenId || '').trim();
      if (!targetJti) {
        return NextResponse.json({ success: false, error: 'sessionTokenId is required.' }, { status: 400 });
      }
      if (targetJti === auth.adminContext.sessionId) {
        return NextResponse.json({ success: false, error: 'Use Sign Out to end your active session.' }, { status: 400 });
      }
      await pool.query('UPDATE admin_sessions SET revoked_at = NOW() WHERE session_token_id = ?', [targetJti]);
      await logAdminAudit({
        adminUserId: auth.user.id,
        adminEmail: auth.user.email,
        action: 'ADMIN_REVOKE_SESSION',
        targetType: 'admin_session',
        targetId: targetJti,
        ipAddress: auth.adminContext.clientIp,
        userAgent: auth.adminContext.userAgent,
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'revoke_other_sessions') {
      const [res]: any = await pool.query(
        'UPDATE admin_sessions SET revoked_at = NOW() WHERE session_token_id != ? AND revoked_at IS NULL',
        [auth.adminContext.sessionId]
      );
      await logAdminAudit({
        adminUserId: auth.user.id,
        adminEmail: auth.user.email,
        action: 'ADMIN_REVOKE_OTHER_SESSIONS',
        targetType: 'admin_session',
        details: { revokedCount: res.affectedRows || 0 },
        ipAddress: auth.adminContext.clientIp,
        userAgent: auth.adminContext.userAgent,
      });
      return NextResponse.json({ success: true, revokedCount: res.affectedRows || 0 });
    }

    if (action === 'update_policy') {
      const incoming = body.policy || {};
      const allowedIps = Array.isArray(incoming.allowedIps)
        ? incoming.allowedIps.map((x: unknown) => normalizeIp(String(x))).filter(Boolean)
        : [];
      const ipAllowlistEnabled = Boolean(incoming.ipAllowlistEnabled);

      if (ipAllowlistEnabled && !allowedIps.includes(normalizeIp(auth.adminContext.clientIp))) {
        return NextResponse.json(
          {
            success: false,
            error: `Anti-lockout guard: Your current IP (${auth.adminContext.clientIp}) must be included in the allowlist before enabling IP allowlisting.`,
          },
          { status: 400 }
        );
      }

      const nextPolicy = {
        ipAllowlistEnabled,
        allowedIps,
        require2faForAdmin: Boolean(incoming.require2faForAdmin),
        sessionTimeoutMinutes: Math.max(15, Math.min(1440, Number(incoming.sessionTimeoutMinutes) || 240)),
        maxLoginAttempts: Math.max(3, Math.min(20, Number(incoming.maxLoginAttempts) || 5)),
        lockoutMinutes: Math.max(1, Math.min(120, Number(incoming.lockoutMinutes) || 15)),
      };

      await pool.query(
        `INSERT INTO platform_settings (setting_key, setting_value, updated_by)
         VALUES ('security_policy', ?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
        [JSON.stringify(nextPolicy), auth.user.id]
      );

      await logAdminAudit({
        adminUserId: auth.user.id,
        adminEmail: auth.user.email,
        action: 'ADMIN_UPDATE_SECURITY_POLICY',
        targetType: 'platform_settings',
        targetId: 'security_policy',
        details: nextPolicy,
        ipAddress: auth.adminContext.clientIp,
        userAgent: auth.adminContext.userAgent,
      });

      return NextResponse.json({ success: true, policy: nextPolicy });
    }

    return NextResponse.json({ success: false, error: 'Unsupported security action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

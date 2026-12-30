import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import {
  clearAdminCookies,
  logAdminAudit,
  verifySuperAdminRequest,
} from '@/lib/auth/adminSecurity';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const auth = await verifySuperAdminRequest(req);
  if (auth.ok) {
    try {
      const pool = getDbPool();
      await pool.query(
        'UPDATE admin_sessions SET revoked_at = NOW() WHERE session_token_id = ?',
        [auth.sessionId]
      );
      await logAdminAudit({
        adminUserId: auth.adminUser.id,
        adminEmail: auth.adminUser.email,
        action: 'ADMIN_LOGOUT',
        targetType: 'admin_session',
        targetId: auth.sessionId,
        ipAddress: auth.clientIp,
        userAgent: auth.userAgent,
      });
    } catch {}
  }

  const res = NextResponse.json({ success: true });
  clearAdminCookies(res);
  return res;
}

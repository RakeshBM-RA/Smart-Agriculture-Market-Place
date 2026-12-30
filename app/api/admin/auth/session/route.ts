import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_CSRF_COOKIE,
  generateCsrfToken,
  getReadableCsrfCookieOptions,
  verifySuperAdminRequest,
} from '@/lib/auth/adminSecurity';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const auth = await verifySuperAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json(
      { success: false, authenticated: false, code: auth.code, error: auth.error },
      { status: auth.status }
    );
  }

  let csrfToken = req.cookies.get(ADMIN_CSRF_COOKIE)?.value || '';
  const shouldSetCsrf = !csrfToken;
  if (shouldSetCsrf) {
    csrfToken = generateCsrfToken();
  }

  const res = NextResponse.json({
    success: true,
    authenticated: true,
    admin: auth.adminUser,
    sessionId: auth.sessionId,
    expiresAt: auth.expiresAt,
    is2faVerified: auth.is2faVerified,
    clientIp: auth.clientIp,
    csrfToken,
  });

  if (shouldSetCsrf) {
    res.cookies.set(ADMIN_CSRF_COOKIE, csrfToken, getReadableCsrfCookieOptions(60 * 60 * 8));
  }

  return res;
}

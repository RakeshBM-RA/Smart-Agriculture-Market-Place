import { NextRequest, NextResponse } from 'next/server';
import { attachSessionCookie } from '@/lib/auth/session';
import { getAuthenticatedSession } from '@/lib/auth/getFarmerUser';
import { mapDbUserToProfile } from '@/lib/auth/userMapper';
import type { MarketplaceRole } from '@/lib/types/marketplace';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedSession();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'Authentication required. Please sign in.' },
        { status: 401 },
      );
    }

    const body = await req.json();
    const requestedRole = String(body.role || '').toUpperCase() as MarketplaceRole;
    if (requestedRole !== 'BUYER' && requestedRole !== 'FARMER') {
      return NextResponse.json(
        { success: false, error: 'Role switch restricted to BUYER or FARMER. Use /admin/login for Super Admin access.' },
        { status: 403 },
      );
    }

    const acctStatus = String(auth.dbUser.account_status || 'ACTIVE').toUpperCase();
    if (acctStatus !== 'ACTIVE') {
      return NextResponse.json(
        { success: false, error: 'Account is suspended.' },
        { status: 403 },
      );
    }

    const user = mapDbUserToProfile(auth.dbUser, requestedRole);
    const response = NextResponse.json({ success: true, user });
    await attachSessionCookie(response, user, true);
    return response;
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

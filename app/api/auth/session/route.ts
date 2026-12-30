import { NextResponse } from 'next/server';
import { getAuthenticatedSession } from '@/lib/auth/getFarmerUser';
import { mapDbUserToProfile } from '@/lib/auth/userMapper';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  try {
    const auth = await getAuthenticatedSession();
    if (!auth) {
      return NextResponse.json(
        { user: null },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const user = mapDbUserToProfile(auth.dbUser, auth.modeRole);
    return NextResponse.json(
      { user },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    console.error('[session] authentication lookup failed:', err instanceof Error ? err.message : 'unknown error');
    return NextResponse.json(
      { user: null, error: 'Authentication service unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

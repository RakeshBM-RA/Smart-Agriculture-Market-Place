import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { verifyPasswordPbkdf2 } from '@/lib/auth/password';
import { attachSessionCookie } from '@/lib/auth/session';
import { mapDbUserToProfile } from '@/lib/auth/userMapper';
import type { MarketplaceRole } from '@/lib/types/marketplace';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const identifier = String(body.identifier || body.emailOrPhone || '').trim();
    const password = String(body.password || '');
    const rememberMe = body.rememberMe !== false;
    const roleChoice = body.roleChoice as MarketplaceRole | undefined;

    if (!identifier || !password) {
      return NextResponse.json(
        { success: false, error: 'Email or phone number and password are required.' },
        { status: 400 }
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
        'SELECT * FROM users WHERE phone IS NOT NULL AND phone != ""'
      );
      dbUser =
        (phoneRows || []).find((r: any) => {
          const d = String(r.phone || '').replace(/\D/g, '');
          return (d.length >= 10 ? d.slice(-10) : d) === digits;
        }) || null;
    }

    if (!dbUser) {
      return NextResponse.json(
        { success: false, error: 'Invalid credentials. No matching account found.' },
        { status: 401 }
      );
    }
    const valid = verifyPasswordPbkdf2(password, String(dbUser.password || ''));
    if (!valid) {
      return NextResponse.json(
        { success: false, error: 'Invalid email/phone or password.' },
        { status: 401 }
      );
    }

    const acctStatus = String(dbUser.account_status || 'ACTIVE').toUpperCase();
    if (acctStatus !== 'ACTIVE') {
      return NextResponse.json(
        {
          success: false,
          error: dbUser.suspension_reason
            ? `Account suspended: ${dbUser.suspension_reason}`
            : 'This account is suspended. Please contact administrator support.',
        },
        { status: 403 }
      );
    }

    // Standard /login only activates BUYER or FARMER modes; Super Admin must authenticate via /admin/login.
    const safeRoleChoice =
      roleChoice === 'FARMER' || roleChoice === 'BUYER'
        ? roleChoice
        : String(dbUser.role || '').toLowerCase() === 'farmer'
        ? 'FARMER'
        : 'BUYER';

    const ip = String(req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || '127.0.0.1').split(',')[0].trim();
    pool.query('UPDATE users SET last_login_at = NOW(), last_login_ip = ? WHERE id = ?', [ip, dbUser.id]).catch(() => {});

    const userProfile = mapDbUserToProfile(dbUser, safeRoleChoice);
    const response = NextResponse.json({ success: true, user: userProfile });
    await attachSessionCookie(response, userProfile, rememberMe);
    return response;
  } catch (err: any) {
    console.error('Login error:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Authentication failed.' },
      { status: 500 }
    );
  }
}

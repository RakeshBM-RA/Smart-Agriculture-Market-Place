import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { hashPasswordPbkdf2 } from '@/lib/auth/password';
import { attachSessionCookie } from '@/lib/auth/session';
import { mapDbUserToProfile } from '@/lib/auth/userMapper';
import type { MarketplaceRole } from '@/lib/types/marketplace';

export const runtime = 'nodejs';

function normalizeEmail(raw: unknown): string {
  return String(raw || '').trim().toLowerCase();
}

function normalizePhoneLast10(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

export async function POST(req: NextRequest) {
  let conn: any = null;
  let txStarted = false;

  try {
    const body = await req.json();
    const name = String(body.name || '').trim();
    const rawEmail = normalizeEmail(body.email);
    const rawPhone = String(body.phone || '').trim();
    const password = String(body.password || '');
    const roleInput = String(body.role || 'BUYER').toUpperCase();
    const role: MarketplaceRole = roleInput === 'FARMER' ? 'FARMER' : 'BUYER';
    const dbRole = role === 'FARMER' ? 'farmer' : 'buyer';

    const state = String(body.state || '').trim();
    const district = String(body.district || '').trim();
    const villageOrCity = String(body.villageOrCity || '').trim();
    const pincode = String(body.pincode || '').trim();
    const farmName = body.farmName ? String(body.farmName).trim() : null;
    const farmSizeAcres =
      body.farmSizeAcres != null && !isNaN(Number(body.farmSizeAcres))
        ? Number(body.farmSizeAcres)
        : null;
    const farmingType = body.farmingType ? String(body.farmingType).trim() : null;
    const avatarUrl = body.avatarUrl ? String(body.avatarUrl).trim() : null;

    if (!name || !password || password.length < 6) {
      return NextResponse.json(
        {
          success: false,
          code: 'VALIDATION_ERROR',
          error: 'Full name and a password of at least 6 characters are required.',
        },
        { status: 400 }
      );
    }

    const phoneLast10 = normalizePhoneLast10(rawPhone);
    if (!rawEmail && phoneLast10.length !== 10) {
      return NextResponse.json(
        {
          success: false,
          code: 'VALIDATION_ERROR',
          error: 'A valid email address or 10-digit mobile number is required.',
        },
        { status: 400 }
      );
    }

    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return NextResponse.json(
        {
          success: false,
          code: 'VALIDATION_ERROR',
          error: 'Please enter a valid email address.',
        },
        { status: 400 }
      );
    }

    const email = rawEmail || `user.${phoneLast10}@agrimarket.in`;
    const canonicalPhone = phoneLast10.length === 10 ? `+91 ${phoneLast10}` : rawPhone || null;

    const pool = getDbPool();

    // Enforce Admin Registration Feature Flags cleanly
    try {
      const [flagRows]: any = await pool.query(
        "SELECT setting_value FROM platform_settings WHERE setting_key = 'feature_flags' LIMIT 1"
      );
      if (flagRows?.[0]?.setting_value) {
        const flags =
          typeof flagRows[0].setting_value === 'string'
            ? JSON.parse(flagRows[0].setting_value)
            : flagRows[0].setting_value;
        if (role === 'FARMER' && flags?.farmerRegistration === false) {
          return NextResponse.json(
            { success: false, code: 'REGISTRATION_DISABLED', error: 'New farmer registration is temporarily paused by administrator.' },
            { status: 403 }
          );
        }
        if (role === 'BUYER' && flags?.buyerRegistration === false) {
          return NextResponse.json(
            { success: false, code: 'REGISTRATION_DISABLED', error: 'New buyer registration is temporarily paused by administrator.' },
            { status: 403 }
          );
        }
      }
    } catch {}

    conn = await pool.getConnection();
    await conn.beginTransaction();
    txStarted = true;

    // 1. Check email duplicate explicitly
    const [emailRows]: any = await conn.query(
      'SELECT id FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1',
      [email]
    );
    const emailExists = Array.isArray(emailRows) && emailRows.length > 0;

    // 2. Check normalized 10-digit mobile duplicate explicitly across all formatting variants
    let phoneExists = false;
    if (phoneLast10.length === 10) {
      const [allPhoneRows]: any = await conn.query(
        'SELECT id, phone FROM users WHERE phone IS NOT NULL AND phone != ""'
      );
      phoneExists = (allPhoneRows || []).some(
        (row: any) => normalizePhoneLast10(row.phone) === phoneLast10
      );
    }

    if (emailExists && phoneExists) {
      await conn.rollback();
      txStarted = false;
      return NextResponse.json(
        {
          success: false,
          code: 'EMAIL_AND_PHONE_EXIST',
          error: 'Both email and mobile number are already registered.',
        },
        { status: 409 }
      );
    }

    if (emailExists) {
      await conn.rollback();
      txStarted = false;
      return NextResponse.json(
        {
          success: false,
          code: 'EMAIL_EXISTS',
          error: 'Email already registered.',
        },
        { status: 409 }
      );
    }

    if (phoneExists) {
      await conn.rollback();
      txStarted = false;
      return NextResponse.json(
        {
          success: false,
          code: 'PHONE_EXISTS',
          error: 'Mobile number already registered.',
        },
        { status: 409 }
      );
    }

    const passwordHash = hashPasswordPbkdf2(password);
    const verificationStatus = role === 'FARMER' ? 'PENDING_VERIFICATION' : 'ACTIVE';

    const metadata = {
      state,
      district,
      villageOrCity,
      pincode,
      farmName,
      farmSizeAcres,
      farmingType,
      isVerified: false,
      verificationStatus,
    };

    const [insertRes]: any = await conn.query(
      `INSERT INTO users
        (name, email, password, role, phone, farm_name, avatar_url, state, district, village_or_city, pincode, is_verified, verification_status, farm_size_acres, farming_type, metadata, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, NOW())`,
      [
        name,
        email,
        passwordHash,
        dbRole,
        canonicalPhone,
        farmName,
        avatarUrl,
        state || null,
        district || null,
        villageOrCity || null,
        pincode || null,
        verificationStatus,
        farmSizeAcres,
        farmingType,
        JSON.stringify(metadata),
      ]
    );

    const newUserId = insertRes.insertId;

    if (villageOrCity || district || pincode) {
      await conn.query(
        `INSERT INTO addresses (user_id, full_name, phone, address_line, city, district, state, pincode, is_default)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          newUserId,
          name,
          canonicalPhone || '',
          `${villageOrCity || district}${district ? ', ' + district : ''}`,
          villageOrCity || district || 'Bengaluru',
          district || null,
          state || null,
          pincode || null,
        ]
      );
    }

    const [rows]: any = await conn.query('SELECT * FROM users WHERE id = ? LIMIT 1', [newUserId]);
    await conn.commit();
    txStarted = false;

    const userProfile = mapDbUserToProfile(rows[0], role);
    const response = NextResponse.json({ success: true, user: userProfile }, { status: 201 });
    await attachSessionCookie(response, userProfile, true);
    return response;
  } catch (err: any) {
    if (conn && txStarted) {
      try {
        await conn.rollback();
      } catch {}
    }

    console.error('Register error:', err?.code || err?.message);

    if (err?.code === 'ER_DUP_ENTRY') {
      return NextResponse.json(
        {
          success: false,
          code: 'EMAIL_EXISTS',
          error: 'Email already registered.',
        },
        { status: 409 }
      );
    }

    if (
      err?.code === 'ECONNREFUSED' ||
      err?.code === 'ER_ACCESS_DENIED_ERROR' ||
      err?.code === 'PROTOCOL_CONNECTION_LOST' ||
      err?.code === 'ENOTFOUND'
    ) {
      return NextResponse.json(
        {
          success: false,
          code: 'DB_CONNECTION_ERROR',
          error: 'Database connection failure. Unable to connect to MySQL.',
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        code: 'UNEXPECTED_ERROR',
        error: err?.message || 'Unexpected registration failure.',
      },
      { status: 500 }
    );
  } finally {
    if (conn) {
      conn.release();
    }
  }
}

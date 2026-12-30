import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { getSessionUserId } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

// GET /api/buyer/addresses
export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ success: true, authenticated: false, addresses: [] });
    }

    const pool = getDbPool();
    const [userRows]: any = await pool.query(
      'SELECT name, phone FROM users WHERE id = ? LIMIT 1',
      [userId]
    );
    const user = userRows?.[0];

    const [rows]: any = await pool.query(
      'SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC',
      [userId]
    );

    const addresses = rows.map((r: any) => ({
      id: `addr-${r.id}`,
      dbId: r.id,
      fullName: r.full_name || user?.name || '',
      phone: r.phone || user?.phone || '',
      addressLine: r.address_line || '',
      villageOrCity: r.city || '',
      district: r.district || r.city || '',
      state: r.state || '',
      pincode: r.pincode || '',
      isDefault: Boolean(r.is_default === 1),
    }));

    return NextResponse.json({ success: true, authenticated: true, addresses });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// POST /api/buyer/addresses
export async function POST(req: NextRequest) {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    const body = await req.json();
    const fullName = String(body.fullName || '').trim();
    const phone = String(body.phone || '').trim();
    const addressLine = String(body.addressLine || '').trim();
    const city = String(body.villageOrCity || body.city || '').trim();
    const district = String(body.district || city).trim();
    const state = String(body.state || '').trim();
    const pincode = String(body.pincode || '').trim();
    const isDefault = Boolean(body.isDefault);

    if (!addressLine || !city) {
      return NextResponse.json(
        { success: false, error: 'Address line and city/village are required.' },
        { status: 400 }
      );
    }

    const pool = getDbPool();
    if (isDefault) {
      await pool.query('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [userId]);
    }

    const [res]: any = await pool.query(
      `INSERT INTO addresses (user_id, full_name, phone, address_line, city, district, state, pincode, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, fullName || null, phone || null, addressLine, city, district || null, state || null, pincode || null, isDefault ? 1 : 0]
    );

    return NextResponse.json(
      {
        success: true,
        address: {
          id: `addr-${res.insertId}`,
          dbId: res.insertId,
          fullName,
          phone,
          addressLine,
          villageOrCity: city,
          district,
          state,
          pincode,
          isDefault,
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// DELETE /api/buyer/addresses?id=addr-1
export async function DELETE(req: NextRequest) {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }
    const { searchParams } = new URL(req.url);
    const rawId = searchParams.get('id') || '';
    const dbId = Number(rawId.replace(/\D/g, ''));
    if (!dbId) {
      return NextResponse.json({ success: false, error: 'Invalid address ID.' }, { status: 400 });
    }

    const pool = getDbPool();
    await pool.query('DELETE FROM addresses WHERE id = ? AND user_id = ?', [dbId, userId]);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

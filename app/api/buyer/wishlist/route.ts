import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { getSessionUserId } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

// GET /api/buyer/wishlist
export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ success: true, authenticated: false, productIds: [] });
    }
    const pool = getDbPool();
    const [rows]: any = await pool.query(
      'SELECT product_id FROM wishlist WHERE user_id = ? ORDER BY created_at DESC',
      [userId]
    );
    return NextResponse.json({
      success: true,
      authenticated: true,
      productIds: rows.map((r: any) => String(r.product_id)),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// POST /api/buyer/wishlist - toggle item
export async function POST(req: NextRequest) {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }
    const body = await req.json();
    const productId = Number(body.productId);
    if (!productId || isNaN(productId)) {
      return NextResponse.json({ success: false, error: 'Valid productId required.' }, { status: 400 });
    }

    const pool = getDbPool();
    const [existing]: any = await pool.query(
      'SELECT id FROM wishlist WHERE user_id = ? AND product_id = ? LIMIT 1',
      [userId, productId]
    );

    let added = false;
    if (existing && existing.length > 0) {
      await pool.query('DELETE FROM wishlist WHERE id = ?', [existing[0].id]);
    } else {
      await pool.query('INSERT IGNORE INTO wishlist (user_id, product_id) VALUES (?, ?)', [
        userId,
        productId,
      ]);
      added = true;
    }

    return NextResponse.json({ success: true, added });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

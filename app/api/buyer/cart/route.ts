import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { getSessionUserId } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

// GET /api/buyer/cart
export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ success: true, authenticated: false, items: [] });
    }

    const pool = getDbPool();
    const [rows]: any = await pool.query(
      `SELECT c.id AS cart_id, c.product_id, c.quantity AS cart_qty, c.created_at AS added_at,
              p.name, p.category, p.price, p.quantity AS available_qty, p.unit, p.image_url, p.is_available,
              p.quality_grade, p.is_organic, p.harvested_at, p.metadata,
              u.id AS farmer_id, u.name AS farmer_name, u.farm_name, u.village_or_city, u.district, u.state,
              u.is_verified, u.verification_status
       FROM cart c
       INNER JOIN products p ON c.product_id = p.id
       INNER JOIN users u ON p.farmer_id = u.id
       WHERE c.user_id = ?
       ORDER BY c.id DESC`,
      [userId]
    );

    const items = rows.map((r: any) => {
      let meta: Record<string, any> = {};
      try {
        meta = r.metadata ? (typeof r.metadata === 'string' ? JSON.parse(r.metadata) : r.metadata) : {};
      } catch {
        meta = {};
      }
      const images: string[] = [];
      if (r.image_url) images.push(r.image_url);
      if (Array.isArray(meta.images)) {
        meta.images.forEach((img: string) => {
          if (img && !images.includes(img)) images.push(img);
        });
      }

      const avail = Number(r.available_qty || 0);
      return {
        id: `cart-${r.cart_id}`,
        productId: String(r.product_id),
        quantity: Number(r.cart_qty),
        addedAt: r.added_at ? new Date(r.added_at).toISOString() : new Date().toISOString(),
        product: {
          id: String(r.product_id),
          name: r.name,
          category: r.category || 'Vegetables',
          images,
          price: Number(r.price),
          unit: r.unit || 'kg',
          availableQty: avail,
          soldQty: 0,
          reservedQty: 0,
          isAvailable: Boolean(r.is_available === 1 && avail > 0),
          farmerId: String(r.farmer_id),
          farmerName: r.farmer_name,
          farmName: r.farm_name || r.farmer_name,
          farmerLocation: {
            village: r.village_or_city || '',
            district: r.district || '',
            state: r.state || '',
          },
          farmerRating: 0,
          isVerifiedFarmer: Boolean(r.is_verified === 1 && r.verification_status === 'VERIFIED'),
          qualityGrade: r.quality_grade || 'A',
          harvestDate: r.harvested_at ? new Date(r.harvested_at).toISOString().slice(0, 10) : null,
          isOrganic: Boolean(r.is_organic === 1),
          freshnessScore: null,
          description: '',
          deliveryEstimateDays: meta.deliveryEstimateDays || '2-3 Days',
          reviewsCount: 0,
          status: r.is_available === 0 ? 'PAUSED' : avail <= 0 ? 'OUT_OF_STOCK' : 'IN_STOCK',
          createdAt: new Date().toISOString(),
        },
      };
    });

    return NextResponse.json({ success: true, authenticated: true, items });
  } catch (err: any) {
    console.error('Error fetching buyer cart:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// POST /api/buyer/cart - Add/Update item
export async function POST(req: NextRequest) {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    const body = await req.json();
    const productId = Number(body.productId);
    const quantity = Number(body.quantity || 1);
    const mode = body.mode === 'set' ? 'set' : 'increment';

    if (!productId || isNaN(productId) || quantity <= 0) {
      return NextResponse.json({ success: false, error: 'Valid productId and positive quantity required.' }, { status: 400 });
    }

    const pool = getDbPool();
    const [pRows]: any = await pool.query(
      'SELECT id, quantity, is_available FROM products WHERE id = ? LIMIT 1',
      [productId]
    );
    if (!pRows || pRows.length === 0) {
      return NextResponse.json({ success: false, error: 'Product not found.' }, { status: 404 });
    }

    const p = pRows[0];
    if (p.is_available !== 1 || Number(p.quantity) <= 0) {
      return NextResponse.json({ success: false, error: 'Product is currently out of stock or unavailable.' }, { status: 409 });
    }

    const [existing]: any = await pool.query(
      'SELECT id, quantity FROM cart WHERE user_id = ? AND product_id = ? LIMIT 1',
      [userId, productId]
    );

    const desiredQty = mode === 'set'
      ? quantity
      : Number(existing?.[0]?.quantity || 0) + quantity;
    const clampedQty = Math.min(desiredQty, Number(p.quantity));

    if (existing && existing.length > 0) {
      await pool.query('UPDATE cart SET quantity = ? WHERE id = ?', [clampedQty, existing[0].id]);
    } else {
      await pool.query('INSERT INTO cart (user_id, product_id, quantity) VALUES (?, ?, ?)', [
        userId,
        productId,
        clampedQty,
      ]);
    }

    return NextResponse.json({ success: true, quantity: clampedQty });
  } catch (err: any) {
    console.error('Error updating cart:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// DELETE /api/buyer/cart?productId=... (or clearAll=true)
export async function DELETE(req: NextRequest) {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const productId = searchParams.get('productId');
    const clearAll = searchParams.get('clearAll') === 'true';

    const pool = getDbPool();
    if (clearAll) {
      await pool.query('DELETE FROM cart WHERE user_id = ?', [userId]);
    } else if (productId) {
      await pool.query('DELETE FROM cart WHERE user_id = ? AND product_id = ?', [
        userId,
        Number(productId),
      ]);
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

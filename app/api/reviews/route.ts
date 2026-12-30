import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { getSessionUserId } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

// GET /api/reviews?productId=...&farmerId=...
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const productId = searchParams.get('productId');
    const farmerId = searchParams.get('farmerId');
    const mineOnly = searchParams.get('mine') === 'true';

    const pool = getDbPool();
    let whereSql = 'WHERE 1=1';
    const params: any[] = [];

    if (productId) {
      whereSql += ' AND pr.product_id = ?';
      params.push(Number(productId));
    }
    if (farmerId) {
      whereSql += ' AND pr.farmer_id = ?';
      params.push(Number(String(farmerId).replace(/\D/g, '')));
    }
    if (mineOnly) {
      const uid = await getSessionUserId();
      if (!uid) {
        return NextResponse.json({ success: true, reviews: [] });
      }
      whereSql += ' AND pr.buyer_id = ?';
      params.push(uid);
    }

    const [rows]: any = await pool.query(
      `SELECT pr.*, u.name AS buyer_name, u.district AS buyer_district, u.state AS buyer_state,
              p.name AS product_name
       FROM product_reviews pr
       INNER JOIN users u ON pr.buyer_id = u.id
       LEFT JOIN products p ON pr.product_id = p.id
       ${whereSql}
       ORDER BY pr.created_at DESC
       LIMIT 100`,
      params
    );

    const reviews = rows.map((r: any) => ({
      id: String(r.id),
      productId: String(r.product_id),
      productName: r.product_name || '',
      buyerName: r.buyer_name,
      buyerLocation: [r.buyer_district, r.buyer_state].filter(Boolean).join(', ') || 'Registered Buyer',
      rating: Number(r.rating),
      qualityRating: Number(r.quality_rating || r.rating),
      freshnessRating: Number(r.freshness_rating || r.rating),
      farmerRating: Number(r.farmer_rating || r.rating),
      deliveryRating: Number(r.delivery_rating || r.rating),
      comment: r.comment,
      verifiedPurchase: Boolean(r.verified_purchase === 1),
      helpfulCount: Number(r.helpful_count || 0),
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : '',
    }));

    return NextResponse.json({ success: true, reviews });
  } catch (err: any) {
    console.error('Error fetching reviews:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// POST /api/reviews
export async function POST(req: NextRequest) {
  try {
    const buyerId = await getSessionUserId();
    if (!buyerId) {
      return NextResponse.json(
        { success: false, error: 'Please sign in to submit a product review.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const productId = Number(body.productId);
    const rating = Math.min(5, Math.max(1, Number(body.rating || 5)));
    const qualityRating = Math.min(5, Math.max(1, Number(body.qualityRating || rating)));
    const freshnessRating = Math.min(5, Math.max(1, Number(body.freshnessRating || rating)));
    const farmerRating = Math.min(5, Math.max(1, Number(body.farmerRating || rating)));
    const deliveryRating = Math.min(5, Math.max(1, Number(body.deliveryRating || rating)));
    const comment = String(body.comment || '').trim();

    if (!productId || !comment) {
      return NextResponse.json(
        { success: false, error: 'Product and review comment are required.' },
        { status: 400 }
      );
    }

    const pool = getDbPool();
    const [pRows]: any = await pool.query('SELECT id, farmer_id FROM products WHERE id = ? LIMIT 1', [
      productId,
    ]);
    if (!pRows || pRows.length === 0) {
      return NextResponse.json({ success: false, error: 'Product not found.' }, { status: 404 });
    }
    const farmerId = pRows[0].farmer_id;

    // Check if buyer genuinely purchased this product
    const [purchaseRows]: any = await pool.query(
      `SELECT o.id AS order_id
       FROM orders o
       INNER JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = ? AND oi.product_id = ? AND o.status != 'cancelled'
       ORDER BY o.id DESC LIMIT 1`,
      [buyerId, productId]
    );

    const orderId = purchaseRows && purchaseRows.length > 0 ? purchaseRows[0].order_id : null;
    const verifiedPurchase = orderId ? 1 : 0;

    // Prevent duplicate review by same buyer on same product+order
    const [dup]: any = await pool.query(
      `SELECT id FROM product_reviews WHERE buyer_id = ? AND product_id = ? AND COALESCE(order_id, 0) = COALESCE(?, 0) LIMIT 1`,
      [buyerId, productId, orderId]
    );
    if (dup && dup.length > 0) {
      return NextResponse.json(
        { success: false, error: 'You have already reviewed this product.' },
        { status: 409 }
      );
    }

    const [ins]: any = await pool.query(
      `INSERT INTO product_reviews
        (product_id, farmer_id, buyer_id, order_id, rating, quality_rating, freshness_rating, farmer_rating, delivery_rating, comment, verified_purchase)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        productId,
        farmerId,
        buyerId,
        orderId,
        rating,
        qualityRating,
        freshnessRating,
        farmerRating,
        deliveryRating,
        comment,
        verifiedPurchase,
      ]
    );

    return NextResponse.json(
      {
        success: true,
        reviewId: String(ins.insertId),
        verifiedPurchase: Boolean(verifiedPurchase),
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error('Error submitting review:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { getSessionUserId } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

// GET /api/farmers/[id]
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const farmerId = Number(String(id).replace(/\D/g, ''));
    if (!farmerId || isNaN(farmerId)) {
      return NextResponse.json({ success: false, error: 'Invalid farmer ID' }, { status: 400 });
    }

    const pool = getDbPool();
    const sessionUserId = await getSessionUserId();

    const [rows]: any = await pool.query(
      `SELECT id, name, email, phone, role, farm_name, avatar_url, state, district, village_or_city, pincode,
              is_verified, verification_status, farm_size_acres, farming_type, created_at
       FROM users
       WHERE id = ? AND role = 'farmer'
       LIMIT 1`,
      [farmerId]
    );

    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: 'Farmer not found' }, { status: 404 });
    }

    const f = rows[0];
    const [products]: any = await pool.query(
      `SELECT id, name, description, category, price, quantity, unit, image_url, harvested_at, quality_grade, is_organic, organic_cert_no, is_available, created_at
       FROM products
       WHERE farmer_id = ? AND is_available = 1
       ORDER BY (quantity > 0) DESC, id DESC`,
      [farmerId]
    );

    const [reviews]: any = await pool.query(
      `SELECT pr.*, u.name AS buyer_name, u.district AS buyer_district, u.state AS buyer_state, p.name AS product_name
       FROM product_reviews pr
       INNER JOIN users u ON pr.buyer_id = u.id
       LEFT JOIN products p ON pr.product_id = p.id
       WHERE pr.farmer_id = ?
       ORDER BY pr.created_at DESC
       LIMIT 50`,
      [farmerId]
    );

    const [[revAgg]]: any = await pool.query(
      `SELECT AVG(COALESCE(farmer_rating, rating)) AS avg_rating, COUNT(*) AS reviews_count
       FROM product_reviews
       WHERE farmer_id = ?`,
      [farmerId]
    );

    const reviewsCount = Number(revAgg?.reviews_count || 0);

    return NextResponse.json({
      success: true,
      farmer: {
        id: String(f.id),
        name: f.name,
        farmName: f.farm_name || null,
        avatarUrl: f.avatar_url || null,
        isVerified: Boolean(f.is_verified === 1 && f.verification_status === 'VERIFIED'),
        verificationStatus: f.verification_status || 'UNVERIFIED',
        location: {
          villageOrCity: f.village_or_city || '',
          district: f.district || '',
          state: f.state || '',
          pincode: f.pincode || '',
        },
        farmSizeAcres: f.farm_size_acres != null ? Number(f.farm_size_acres) : null,
        farmingType: f.farming_type || null,
        rating: reviewsCount > 0 ? Number(Number(revAgg.avg_rating).toFixed(1)) : null,
        reviewsCount,
        // Only expose direct contact phone/email to authenticated buyers
        contactAvailable: Boolean(sessionUserId),
        phone: sessionUserId ? f.phone : null,
        joinedAt: f.created_at ? new Date(f.created_at).toISOString() : null,
      },
      products: products.map((p: any) => ({
        id: String(p.id),
        name: p.name,
        description: p.description || '',
        category: p.category || 'Vegetables',
        price: Number(p.price),
        availableQty: Number(p.quantity || 0),
        unit: p.unit || 'kg',
        imageUrl: p.image_url || null,
        harvestDate: p.harvested_at ? new Date(p.harvested_at).toISOString().slice(0, 10) : null,
        qualityGrade: p.quality_grade || 'A',
        isOrganic: Boolean(p.is_organic === 1),
        organicCertNo: p.organic_cert_no || undefined,
        isAvailable: Boolean(p.is_available === 1 && Number(p.quantity) > 0),
      })),
      reviews: reviews.map((r: any) => ({
        id: String(r.id),
        productId: String(r.product_id),
        productName: r.product_name || '',
        buyerName: r.buyer_name,
        buyerLocation: [r.buyer_district, r.buyer_state].filter(Boolean).join(', '),
        rating: Number(r.rating),
        qualityRating: r.quality_rating ? Number(r.quality_rating) : Number(r.rating),
        freshnessRating: r.freshness_rating ? Number(r.freshness_rating) : Number(r.rating),
        farmerRating: r.farmer_rating ? Number(r.farmer_rating) : Number(r.rating),
        deliveryRating: r.delivery_rating ? Number(r.delivery_rating) : Number(r.rating),
        comment: r.comment,
        verifiedPurchase: Boolean(r.verified_purchase === 1),
        createdAt: r.created_at ? new Date(r.created_at).toISOString() : '',
      })),
    });
  } catch (err: any) {
    console.error('Error fetching farmer detail:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Database error' },
      { status: 500 }
    );
  }
}

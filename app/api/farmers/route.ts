import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { resolveLocationContext } from '@/lib/services/marketSyncService';

export const runtime = 'nodejs';

// GET /api/farmers
export async function GET(req: NextRequest) {
  try {
    const pool = getDbPool();
    const { searchParams } = new URL(req.url);
    const verifiedOnly = searchParams.get('verifiedOnly') === 'true';
    const state = searchParams.get('state');
    const search = searchParams.get('search');
    const locationParam = searchParams.get('location');
    const locCtx = resolveLocationContext({
      location: locationParam,
      state: searchParams.get('buyerState') || state,
      district: searchParams.get('buyerDistrict'),
      city: searchParams.get('buyerCity'),
    });
    const buyerState = locCtx.state || '';
    const buyerDistrict = locCtx.district || '';
    const page = Math.max(1, Number(searchParams.get('page')) || 1);
    const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit')) || 20));
    const offset = (page - 1) * limit;

    let whereSql = "WHERE u.role = 'farmer'";
    const params: any[] = [];

    if (verifiedOnly) {
      whereSql += " AND u.is_verified = 1 AND u.verification_status = 'VERIFIED' AND LOWER(u.email) NOT LIKE 'demo.%'";
    }

    if (state && state !== 'All') {
      whereSql += ' AND LOWER(u.state) = LOWER(?)';
      params.push(state);
    }

    if (search && search.trim()) {
      whereSql += ' AND (u.name LIKE ? OR u.farm_name LIKE ? OR u.district LIKE ? OR u.state LIKE ? OR u.village_or_city LIKE ?)';
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term, term);
    }

    const [farmers]: any = await pool.query(
      `SELECT
        u.id, u.name, u.email, u.phone, u.farm_name, u.avatar_url,
        u.state, u.district, u.village_or_city, u.pincode,
        u.is_verified, u.verification_status, u.farm_size_acres, u.farming_type, u.created_at,
        COALESCE(rev.avg_rating, 0) AS avg_rating,
        COALESCE(rev.reviews_count, 0) AS reviews_count,
        COALESCE(prod_cnt.active_products_count, 0) AS active_products_count
      FROM users u
      LEFT JOIN (
        SELECT farmer_id, AVG(COALESCE(farmer_rating, rating)) AS avg_rating, COUNT(*) AS reviews_count
        FROM product_reviews
        GROUP BY farmer_id
      ) rev ON rev.farmer_id = u.id
      LEFT JOIN (
        SELECT farmer_id, COUNT(*) AS active_products_count
        FROM products
        WHERE is_available = 1 AND quantity > 0
        GROUP BY farmer_id
      ) prod_cnt ON prod_cnt.farmer_id = u.id
      ${whereSql}
      ORDER BY u.is_verified DESC, active_products_count DESC, u.id DESC
      LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const farmerIds = farmers.map((f: any) => f.id);
    const productsByFarmer: Record<number, any[]> = {};

    if (farmerIds.length > 0) {
      const placeholders = farmerIds.map(() => '?').join(',');
      const [prodRows]: any = await pool.query(
        `SELECT id, farmer_id, name, category, price, quantity, unit, image_url, harvested_at, quality_grade, is_organic
         FROM products
         WHERE farmer_id IN (${placeholders}) AND is_available = 1 AND quantity > 0
         ORDER BY id DESC`,
        farmerIds
      );
      for (const p of prodRows) {
        if (!productsByFarmer[p.farmer_id]) productsByFarmer[p.farmer_id] = [];
        productsByFarmer[p.farmer_id].push({
          id: String(p.id),
          name: p.name,
          category: p.category,
          price: Number(p.price),
          quantity: Number(p.quantity),
          unit: p.unit || 'kg',
          imageUrl: p.image_url || null,
          harvestDate: p.harvested_at ? new Date(p.harvested_at).toISOString().slice(0, 10) : null,
          qualityGrade: p.quality_grade || 'A',
          isOrganic: Boolean(p.is_organic === 1),
        });
      }
    }

    const formatted = farmers.map((f: any) => {
      const farmerDistrict = (f.district || '').trim();
      const farmerState = (f.state || '').trim();

      let proximityLabel: string | null = null;
      let proximityScore = 4;
      const farmerCity = (f.village_or_city || '').trim().toLowerCase();
      if (
        (buyerDistrict && farmerDistrict && buyerDistrict.toLowerCase() === farmerDistrict.toLowerCase()) ||
        locCtx.aliases.some((a) => farmerDistrict.toLowerCase().includes(a) || farmerCity.includes(a))
      ) {
        proximityLabel = `Local district (${farmerDistrict || f.village_or_city})`;
        proximityScore = 1;
      } else if (locCtx.neighbors.some((n) => farmerDistrict.toLowerCase().includes(n))) {
        proximityLabel = `Nearby district (${farmerDistrict})`;
        proximityScore = 2;
      } else if (buyerState && farmerState && buyerState.toLowerCase() === farmerState.toLowerCase()) {
        proximityLabel = `Same state (${farmerState})`;
        proximityScore = 3;
      }

      const reviewsCount = Number(f.reviews_count || 0);
      const productsList = productsByFarmer[f.id] || [];

      return {
        id: String(f.id),
        name: f.name,
        farmName: f.farm_name || null,
        avatarUrl: f.avatar_url || null,
        isVerified: Boolean(f.is_verified === 1 && f.verification_status === 'VERIFIED'),
        verificationStatus: f.verification_status || 'UNVERIFIED',
        location: {
          villageOrCity: f.village_or_city || '',
          district: farmerDistrict,
          state: farmerState,
          pincode: f.pincode || '',
        },
        proximityLabel,
        proximityScore,
        farmSizeAcres: f.farm_size_acres != null ? Number(f.farm_size_acres) : null,
        farmingType: f.farming_type || null,
        rating: reviewsCount > 0 ? Number(Number(f.avg_rating).toFixed(1)) : null,
        reviewsCount,
        activeProductsCount: productsList.length,
        products: productsList,
        joinedAt: f.created_at ? new Date(f.created_at).toISOString() : null,
      };
    });

    formatted.sort((a: any, b: any) => {
      if (a.proximityScore !== b.proximityScore) return a.proximityScore - b.proximityScore;
      return b.activeProductsCount - a.activeProductsCount;
    });

    return NextResponse.json({
      success: true,
      count: formatted.length,
      data: formatted,
    });
  } catch (err: any) {
    console.error('Error fetching farmers:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Database error' },
      { status: 500 }
    );
  }
}

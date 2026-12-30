import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireAuthenticatedFarmer } from '@/lib/auth/getFarmerUser';
import { normalizeCommodityKey } from '@/lib/data/commodityCatalog';
import { queryMarketPrices } from '@/lib/services/marketSyncService';

export const runtime = 'nodejs';

const VALID_UNITS = new Set(['kg', 'quintal', 'crate', 'dozen', 'bag']);

function sanitizeImageList(imageUrl: string | null, metaImages: unknown): string[] {
  const list: string[] = [];
  const pushValid = (val: unknown) => {
    if (typeof val !== 'string') return;
    const trimmed = val.trim();
    if (!trimmed) return;
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/')) {
      if (!list.includes(trimmed)) list.push(trimmed);
    }
  };
  pushValid(imageUrl);
  if (Array.isArray(metaImages)) {
    metaImages.forEach(pushValid);
  }
  return list;
}

// GET /api/farmer/products
export async function GET(req: NextRequest) {
  try {
    const pool = getDbPool();
    const { searchParams } = new URL(req.url);
    const category = searchParams.get('category');
    const search = searchParams.get('search');
    const organic = searchParams.get('organic');
    const grade = searchParams.get('grade');
    const inStock = searchParams.get('inStock');
    const includeUnavailable = searchParams.get('includeUnavailable') === 'true';
    const farmerIdParam = searchParams.get('farmerId');
    const mineOnly = searchParams.get('mine') === 'true';
    const location = searchParams.get('location');
    const sort = searchParams.get('sort') || 'recommended';
    const page = Math.max(1, Number(searchParams.get('page')) || 1);
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit')) || 50));
    const offset = (page - 1) * limit;

    let effectiveFarmerId = farmerIdParam ? Number(String(farmerIdParam).replace(/\D/g, '')) : null;
    if (mineOnly) {
      const auth = await requireAuthenticatedFarmer();
      if (!auth.ok) return auth.response;
      effectiveFarmerId = auth.farmer.id;
    }

    let whereSql = 'WHERE 1=1';
    const params: any[] = [];

    if (!includeUnavailable) {
      whereSql += ' AND p.is_available = 1';
    }

    if (!mineOnly) {
      whereSql += " AND (p.approval_status = 'APPROVED' OR p.approval_status IS NULL)";
    }

    if (effectiveFarmerId && !isNaN(effectiveFarmerId)) {
      whereSql += ' AND p.farmer_id = ?';
      params.push(effectiveFarmerId);
    }

    if (category && category !== 'All') {
      whereSql += ' AND LOWER(p.category) = LOWER(?)';
      params.push(category);
    }

    if (organic === 'true') {
      whereSql += ' AND p.is_organic = 1';
    }

    if (grade && grade !== 'All') {
      whereSql += ' AND p.quality_grade = ?';
      params.push(grade);
    }

    if (inStock === 'true') {
      whereSql += ' AND p.quantity > 0 AND p.is_available = 1';
    }

    if (search && search.trim()) {
      whereSql += ' AND (p.name LIKE ? OR p.category LIKE ? OR p.description LIKE ? OR u.name LIKE ? OR u.farm_name LIKE ?)';
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term, term);
    }

    let orderBySql = 'ORDER BY (p.quantity > 0 AND p.is_available = 1) DESC, u.is_verified DESC, (p.harvested_at IS NOT NULL) DESC, p.harvested_at DESC, COALESCE(rev.avg_rating, 0) DESC, p.id DESC';
    if (sort === 'price_low') orderBySql = 'ORDER BY p.price ASC, p.id DESC';
    else if (sort === 'price_high') orderBySql = 'ORDER BY p.price DESC, p.id DESC';
    else if (sort === 'rating') orderBySql = 'ORDER BY COALESCE(rev.avg_rating, 0) DESC, COALESCE(rev.reviews_count, 0) DESC, p.id DESC';
    else if (sort === 'freshest') orderBySql = 'ORDER BY (p.harvested_at IS NOT NULL) DESC, p.harvested_at DESC, p.created_at DESC, p.id DESC';
    else if (sort === 'popularity') orderBySql = 'ORDER BY COALESCE(sales.sold_qty, 0) DESC, p.id DESC';
    else if (sort === 'newest') orderBySql = 'ORDER BY p.created_at DESC, p.id DESC';

    const query = `
      SELECT
        p.*,
        u.name AS db_farmer_name,
        u.email AS db_farmer_email,
        u.phone AS db_farmer_phone,
        u.farm_name AS db_farm_name,
        u.avatar_url AS db_farmer_avatar,
        u.village_or_city AS db_farmer_village,
        u.district AS db_farmer_district,
        u.state AS db_farmer_state,
        u.is_verified AS db_farmer_verified,
        u.verification_status AS db_farmer_verification_status,
        COALESCE(rev.avg_rating, 0) AS avg_rating,
        COALESCE(rev.reviews_count, 0) AS reviews_count,
        COALESCE(sales.sold_qty, 0) AS sold_qty
      FROM products p
      INNER JOIN users u ON p.farmer_id = u.id
      LEFT JOIN (
        SELECT product_id, AVG(rating) AS avg_rating, COUNT(*) AS reviews_count
        FROM product_reviews
        GROUP BY product_id
      ) rev ON rev.product_id = p.id
      LEFT JOIN (
        SELECT oi.product_id, SUM(oi.quantity) AS sold_qty
        FROM order_items oi
        INNER JOIN orders o ON oi.order_id = o.id
        WHERE o.status != 'cancelled'
        GROUP BY oi.product_id
      ) sales ON sales.product_id = p.id
      ${whereSql}
      ${orderBySql}
      LIMIT ? OFFSET ?
    `;

    const [rows]: any = await pool.query(query, [...params, limit, offset]);

    const [[{ totalCount }]]: any = await pool.query(
      `SELECT COUNT(*) AS totalCount
       FROM products p
       INNER JOIN users u ON p.farmer_id = u.id
       ${whereSql}`,
      params
    );

    const [catRows]: any = await pool.query(
      `SELECT category, COUNT(*) AS count
       FROM products
       WHERE is_available = 1 AND quantity > 0
       GROUP BY category
       ORDER BY count DESC`
    );

    // Load latest location-matched mandi benchmarks once per request
    const mandiByCanon = new Map<string, any>();
    try {
      const mRes = await queryMarketPrices({ location, sync: false, limit: 300 });
      for (const rec of mRes.records) {
        if (!mandiByCanon.has(rec.canonicalKey)) {
          mandiByCanon.set(rec.canonicalKey, rec);
        }
      }
    } catch (e) {
      console.warn('Could not join mandi benchmarks:', e);
    }

    const formatted = rows.map((r: any) => {
      let meta: Record<string, any> = {};
      if (r.metadata) {
        try {
          meta = typeof r.metadata === 'string' ? JSON.parse(r.metadata) : r.metadata;
        } catch {
          meta = {};
        }
      }

      const qty = Number(r.quantity || 0);
      const isAvailFlag = r.is_available === 1;
      const isAvailable = isAvailFlag && qty > 0;
      const status = !isAvailFlag
        ? 'PAUSED'
        : qty <= 0
        ? 'OUT_OF_STOCK'
        : qty < 50
        ? 'LOW_STOCK'
        : 'IN_STOCK';

      const isVerifiedFarmer = Boolean(
        r.db_farmer_verified === 1 &&
          String(r.db_farmer_verification_status || '').toUpperCase() === 'VERIFIED'
      );
      const isDemoFarmer =
        String(r.db_farmer_verification_status || '').toUpperCase() === 'DEMO' ||
        String(r.db_farmer_email || '').toLowerCase().startsWith('demo.');

      const reviewsCount = Number(r.reviews_count || 0);
      const farmerRating = reviewsCount > 0 ? Number(Number(r.avg_rating).toFixed(1)) : 0;
      const harvestedAtIso = r.harvested_at
        ? new Date(r.harvested_at).toISOString().slice(0, 10)
        : null;

      const images = sanitizeImageList(r.image_url, meta.images);
      const canon = normalizeCommodityKey(r.name || '');
      const matchedMandi = mandiByCanon.get(canon) || null;
      const resolvedFarmLocation =
        r.farm_location ||
        [r.db_farmer_village, r.db_farmer_district, r.db_farmer_state].filter(Boolean).join(', ') ||
        '';

      return {
        id: String(r.id),
        name: r.name,
        category: r.category || 'Vegetables',
        images,
        imageUrl: images[0] || null,
        price: Number(r.price),
        unit: VALID_UNITS.has(r.unit) ? r.unit : 'kg',
        availableQty: qty,
        soldQty: Number(r.sold_qty || 0),
        reservedQty: 0,
        isAvailable,
        farmerId: String(r.farmer_id),
        farmerName: r.db_farmer_name || 'Registered Farmer',
        farmerPhoto: r.db_farmer_avatar || undefined,
        farmName: r.db_farm_name || r.db_farmer_name || 'Registered Farm',
        farmLocation: resolvedFarmLocation,
        storageInstructions: r.storage_instructions || meta.storageInstructions || '',
        mandiReference: matchedMandi
          ? {
              commodity: matchedMandi.commodity,
              modalPriceKg: matchedMandi.modalPriceKg,
              minPriceKg: matchedMandi.minPriceKg,
              maxPriceKg: matchedMandi.maxPriceKg,
              modalPriceQuintal: matchedMandi.modalPriceQuintal,
              market: matchedMandi.market,
              district: matchedMandi.district,
              state: matchedMandi.state,
              arrivalDate: matchedMandi.arrivalDate,
              dataSource: matchedMandi.dataSource,
              proximityLabel: matchedMandi.proximityLabel,
            }
          : null,
        farmerLocation: {
          village: r.db_farmer_village || '',
          district: r.db_farmer_district || '',
          state: r.db_farmer_state || '',
        },
        farmerRating,
        reviewsCount,
        isVerifiedFarmer,
        verificationStatus: r.db_farmer_verification_status || 'UNVERIFIED',
        isDemoFarmer,
        qualityGrade: r.quality_grade || meta.qualityGrade || 'A',
        harvestDate: harvestedAtIso,
        isOrganic: Boolean(r.is_organic === 1 || meta.isOrganic),
        organicCertNo: r.organic_cert_no || meta.organicCertNo || undefined,
        freshnessScore: null,
        description: r.description || '',
        deliveryEstimateDays: meta.deliveryEstimateDays || '2-3 Days',
        minBulkQty: meta.minBulkQty ? Number(meta.minBulkQty) : undefined,
        bulkDiscountPct: meta.bulkDiscountPct ? Number(meta.bulkDiscountPct) : undefined,
        variety: meta.variety || undefined,
        status,
        createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
      };
    });

    return NextResponse.json({
      success: true,
      count: formatted.length,
      totalCount: Number(totalCount || 0),
      page,
      limit,
      categoriesSummary: catRows.map((c: any) => ({
        category: c.category || 'Other',
        count: Number(c.count || 0),
      })),
      data: formatted,
    });
  } catch (error: any) {
    console.error('Error fetching farmer products:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Database error' },
      { status: 500 }
    );
  }
}

// POST /api/farmer/products
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const authFarmer = auth.farmer;
    const body = await req.json();

    const name = String(body.name || '').trim();
    const category = String(body.category || 'Vegetables').trim();
    const price = Number(body.price);
    const quantity = Number(body.quantity);
    const unit = VALID_UNITS.has(body.unit) ? body.unit : 'kg';
    const description = String(body.description || '').trim();
    const qualityGrade = ['A+', 'A', 'B'].includes(body.qualityGrade) ? body.qualityGrade : 'A';
    const cropVariety = body.cropVariety ? String(body.cropVariety).trim() : null;
    const farmLocation = body.farmLocation ? String(body.farmLocation).trim() : null;
    const storageInstructions = body.storageInstructions ? String(body.storageInstructions).trim() : null;
    const isOrganic = Boolean(body.isOrganic);
    const organicCertNo = isOrganic && body.organicCertNo ? String(body.organicCertNo).trim() : null;
    const lotCode = body.lotCode ? String(body.lotCode).trim() : null;

    // Only accept a genuine ISO date (YYYY-MM-DD) for harvested_at
    let harvestedAt: string | null = null;
    const rawHarvest = body.harvestedAt || body.harvestDate;
    if (typeof rawHarvest === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawHarvest.trim())) {
      harvestedAt = rawHarvest.trim();
    }

    const imageList = sanitizeImageList(body.imageUrl || null, body.images);
    const primaryImage = imageList[0] || null;

    if (!name || isNaN(price) || price <= 0 || isNaN(quantity) || quantity < 0) {
      return NextResponse.json(
        { success: false, error: 'Valid product name, positive price, and non-negative quantity are required.' },
        { status: 400 }
      );
    }

    const pool = getDbPool();

    // Respect admin productAutoApprove feature flag
    let initialApprovalStatus: 'APPROVED' | 'PENDING' = 'APPROVED';
    try {
      const [flagRows]: any = await pool.query(
        "SELECT setting_value FROM platform_settings WHERE setting_key = 'feature_flags' LIMIT 1"
      );
      if (flagRows?.[0]?.setting_value) {
        const flags =
          typeof flagRows[0].setting_value === 'string'
            ? JSON.parse(flagRows[0].setting_value)
            : flagRows[0].setting_value;
        if (flags?.productAutoApprove === false) {
          initialApprovalStatus = 'PENDING';
        }
      }
    } catch {}

    // Prevent accidental duplicate submissions within 60s
    const [recentDup]: any = await pool.query(
      `SELECT id FROM products
       WHERE farmer_id = ? AND LOWER(name) = LOWER(?) AND category = ? AND price = ?
         AND created_at >= (NOW() - INTERVAL 60 SECOND)
       LIMIT 1`,
      [authFarmer.id, name, category, price]
    );
    if (recentDup && recentDup.length > 0) {
      return NextResponse.json(
        {
          success: true,
          deduplicated: true,
          message: 'Product listing already recorded.',
          productId: recentDup[0].id,
        },
        { status: 200 }
      );
    }

    const metadata = {
      images: imageList,
      variety: cropVariety,
      storageInstructions,
      qualityGrade,
      isOrganic,
      organicCertNo,
      minBulkQty: body.minBulkQty ? Number(body.minBulkQty) : null,
      bulkDiscountPct: body.bulkDiscountPct ? Number(body.bulkDiscountPct) : null,
      deliveryEstimateDays: body.deliveryEstimateDays || '2-3 Days',
    };

    const [result]: any = await pool.query(
      `INSERT INTO products
        (farmer_id, name, description, category, price, quantity, unit, image_url, is_available, approval_status, harvested_at, quality_grade, is_organic, organic_cert_no, lot_code, farm_location, storage_instructions, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        authFarmer.id,
        name,
        description,
        category,
        price,
        quantity,
        unit,
        primaryImage,
        quantity > 0 ? 1 : 0,
        initialApprovalStatus,
        harvestedAt,
        qualityGrade,
        isOrganic ? 1 : 0,
        organicCertNo,
        lotCode,
        farmLocation,
        storageInstructions,
        JSON.stringify(metadata),
      ]
    );

    return NextResponse.json(
      {
        success: true,
        message: 'Product listed successfully in database.',
        productId: result.insertId,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('Error creating product:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Database write error' },
      { status: 500 }
    );
  }
}

// PUT /api/farmer/products
export async function PUT(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const authFarmer = auth.farmer;
    const body = await req.json();
    const id = Number(body.id);

    if (!id || isNaN(id)) {
      return NextResponse.json({ success: false, error: 'Valid numeric Product ID is required.' }, { status: 400 });
    }

    const pool = getDbPool();
    const [existingRows]: any = await pool.query('SELECT * FROM products WHERE id = ? LIMIT 1', [id]);
    if (!existingRows || existingRows.length === 0) {
      return NextResponse.json({ success: false, error: 'Product not found.' }, { status: 404 });
    }

    const existing = existingRows[0];
    if (authFarmer.role.toLowerCase() !== 'admin' && Number(existing.farmer_id) !== Number(authFarmer.id)) {
      return NextResponse.json({ success: false, error: 'Not authorized to modify this product.' }, { status: 403 });
    }

    const updates: string[] = [];
    const params: any[] = [];

    if (body.name !== undefined && String(body.name).trim()) {
      updates.push('name = ?');
      params.push(String(body.name).trim());
    }
    if (body.category !== undefined) {
      updates.push('category = ?');
      params.push(String(body.category).trim());
    }
    if (body.quantity != null) {
      const q = Math.max(0, Number(body.quantity));
      updates.push('quantity = ?');
      params.push(q);
    }
    if (body.price != null) {
      const pr = Number(body.price);
      if (isNaN(pr) || pr <= 0) {
        return NextResponse.json({ success: false, error: 'Price must be positive.' }, { status: 400 });
      }
      updates.push('price = ?');
      params.push(pr);
    }
    if (body.unit !== undefined && VALID_UNITS.has(body.unit)) {
      updates.push('unit = ?');
      params.push(body.unit);
    }
    if (body.description !== undefined) {
      updates.push('description = ?');
      params.push(String(body.description));
    }
    if (body.isAvailable !== undefined) {
      updates.push('is_available = ?');
      params.push(body.isAvailable ? 1 : 0);
    }
    if (body.status === 'PAUSED') {
      updates.push('is_available = 0');
    } else if (body.status === 'IN_STOCK') {
      updates.push('is_available = 1');
    }
    if (body.qualityGrade !== undefined && ['A+', 'A', 'B'].includes(body.qualityGrade)) {
      updates.push('quality_grade = ?');
      params.push(body.qualityGrade);
    }
    if (body.isOrganic !== undefined) {
      updates.push('is_organic = ?');
      params.push(body.isOrganic ? 1 : 0);
    }
    if (body.harvestedAt !== undefined) {
      const rawH = body.harvestedAt;
      if (rawH === null || rawH === '') {
        updates.push('harvested_at = NULL');
      } else if (typeof rawH === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawH.trim())) {
        updates.push('harvested_at = ?');
        params.push(rawH.trim());
      }
    }
    if (body.farmLocation !== undefined) {
      updates.push('farm_location = ?');
      params.push(body.farmLocation ? String(body.farmLocation).trim() : null);
    }
    if (body.storageInstructions !== undefined) {
      updates.push('storage_instructions = ?');
      params.push(body.storageInstructions ? String(body.storageInstructions).trim() : null);
    }
    if (body.imageUrl !== undefined || body.images !== undefined || body.cropVariety !== undefined) {
      const oldMeta = existing.metadata
        ? typeof existing.metadata === 'string'
          ? JSON.parse(existing.metadata)
          : existing.metadata
        : {};
      if (body.imageUrl !== undefined || body.images !== undefined) {
        const imgs = sanitizeImageList(body.imageUrl || null, body.images);
        updates.push('image_url = ?');
        params.push(imgs[0] || null);
        oldMeta.images = imgs;
      }
      if (body.cropVariety !== undefined) {
        oldMeta.variety = body.cropVariety ? String(body.cropVariety).trim() : null;
      }
      updates.push('metadata = ?');
      params.push(JSON.stringify(oldMeta));
    }

    if (updates.length === 0) {
      return NextResponse.json({ success: false, error: 'No fields to update.' }, { status: 400 });
    }

    params.push(id);
    await pool.query(`UPDATE products SET ${updates.join(', ')} WHERE id = ?`, params);

    return NextResponse.json({ success: true, message: 'Product updated successfully.' });
  } catch (error: any) {
    console.error('Error updating product:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Database update error' },
      { status: 500 }
    );
  }
}

// DELETE /api/farmer/products
export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const authFarmer = auth.farmer;
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get('id'));

    if (!id || isNaN(id)) {
      return NextResponse.json({ success: false, error: 'Valid numeric Product ID is required.' }, { status: 400 });
    }

    const pool = getDbPool();
    const [existingRows]: any = await pool.query('SELECT farmer_id FROM products WHERE id = ? LIMIT 1', [id]);
    if (!existingRows || existingRows.length === 0) {
      return NextResponse.json({ success: false, error: 'Product not found.' }, { status: 404 });
    }

    if (authFarmer.role.toLowerCase() !== 'admin' && Number(existingRows[0].farmer_id) !== Number(authFarmer.id)) {
      return NextResponse.json({ success: false, error: 'Not authorized to delete this product.' }, { status: 403 });
    }

    // Preserve historical orders: if product has order_items, mark unavailable instead of hard delete
    const [[{ refCount }]]: any = await pool.query(
      'SELECT COUNT(*) as refCount FROM order_items WHERE product_id = ?',
      [id]
    );

    if (refCount > 0) {
      await pool.query('UPDATE products SET is_available = 0, quantity = 0 WHERE id = ?', [id]);
      return NextResponse.json({
        success: true,
        softDisabled: true,
        message: 'Product marked unavailable to preserve historical order records.',
      });
    }

    await pool.query('DELETE FROM products WHERE id = ?', [id]);
    return NextResponse.json({ success: true, message: 'Product deleted successfully.' });
  } catch (error: any) {
    console.error('Error deleting product:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Database delete error' },
      { status: 500 }
    );
  }
}

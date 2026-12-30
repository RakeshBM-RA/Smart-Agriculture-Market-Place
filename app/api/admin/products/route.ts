import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireAdminUser } from '@/lib/auth/getFarmerUser';
import { logAdminAudit } from '@/lib/auth/adminSecurity';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const pool = getDbPool();

    const [products]: any = await pool.query(`
      SELECT p.id, p.farmer_id, p.name, p.description, p.category, p.price, p.quantity, p.unit,
             p.image_url, p.is_available, p.harvested_at, p.quality_grade, p.is_organic,
             p.organic_cert_no, p.farm_location, p.approval_status, p.rejection_reason,
             p.created_at, u.name AS farmer_name, u.farm_name, u.district, u.state, u.is_verified AS farmer_verified
      FROM products p
      LEFT JOIN users u ON p.farmer_id = u.id
      ORDER BY p.id DESC
    `);

    const [catalog]: any = await pool.query(`
      SELECT id, name, canonical_key, category, default_unit, seasonality, source, is_active
      FROM commodities_catalog
      ORDER BY category ASC, name ASC
    `);

    return NextResponse.json({
      success: true,
      products: (products || []).map((p: any) => {
        let images: string[] = [];
        if (p.image_url) {
          try {
            const parsed = JSON.parse(p.image_url);
            images = Array.isArray(parsed) ? parsed : [String(p.image_url)];
          } catch {
            images = [String(p.image_url)];
          }
        }
        return {
          id: String(p.id),
          farmerId: String(p.farmer_id),
          name: p.name,
          description: p.description || '',
          category: p.category,
          price: Number(p.price),
          availableQty: Number(p.quantity),
          unit: p.unit || 'kg',
          images,
          isAvailable: p.is_available === 1,
          qualityGrade: p.quality_grade || 'A',
          isOrganic: p.is_organic === 1,
          organicCertNo: p.organic_cert_no || null,
          farmLocation: p.farm_location || [p.district, p.state].filter(Boolean).join(', ') || 'India',
          farmerName: p.farm_name || p.farmer_name || 'Registered Farmer',
          farmerVerified: p.farmer_verified === 1,
          approvalStatus: p.approval_status || 'APPROVED',
          rejectionReason: p.rejection_reason || null,
          createdAt: p.created_at ? new Date(p.created_at).toISOString() : '',
        };
      }),
      commoditiesCatalog: catalog || [],
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// POST /api/admin/products - Add official commodity to commodities_catalog
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const name = String(body.name || '').trim();
    const category = String(body.category || '').trim();
    const defaultUnit = String(body.defaultUnit || 'kg').trim();
    const seasonality = String(body.seasonality || 'Year-round').trim();

    if (!name || !category) {
      return NextResponse.json({ success: false, error: 'Commodity name and category are required.' }, { status: 400 });
    }

    const canonicalKey = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const pool = getDbPool();
    await pool.query(
      `INSERT INTO commodities_catalog (name, canonical_key, category, default_unit, seasonality, source, is_active)
       VALUES (?, ?, ?, ?, ?, 'Admin Curated', 1)
       ON DUPLICATE KEY UPDATE category = VALUES(category), default_unit = VALUES(default_unit), is_active = 1`,
      [name, canonicalKey, category, defaultUnit, seasonality]
    );

    await logAdminAudit({
      adminUserId: auth.user.id,
      adminEmail: auth.user.email,
      action: 'ADMIN_UPSERT_COMMODITY',
      targetType: 'commodity',
      targetId: canonicalKey,
      details: { name, category },
      ipAddress: auth.adminContext.clientIp,
      userAgent: auth.adminContext.userAgent,
    });

    return NextResponse.json({ success: true, canonicalKey });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// PATCH /api/admin/products - Moderate listing approval, stock/availability, or catalog status
export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const pool = getDbPool();

    if (body.catalogId) {
      const catalogId = Number(body.catalogId);
      const isActive = Boolean(body.isActive);
      await pool.query('UPDATE commodities_catalog SET is_active = ? WHERE id = ?', [isActive ? 1 : 0, catalogId]);
      await logAdminAudit({
        adminUserId: auth.user.id,
        adminEmail: auth.user.email,
        action: 'ADMIN_TOGGLE_COMMODITY',
        targetType: 'commodity',
        targetId: catalogId,
        details: { isActive },
        ipAddress: auth.adminContext.clientIp,
        userAgent: auth.adminContext.userAgent,
      });
      return NextResponse.json({ success: true });
    }

    const productId = Number(body.productId);
    if (!Number.isSafeInteger(productId) || productId <= 0) {
      return NextResponse.json({ success: false, error: 'Valid productId is required.' }, { status: 400 });
    }

    const updates: string[] = [];
    const params: any[] = [];
    const details: Record<string, any> = {};

    if (body.approvalStatus) {
      const st = String(body.approvalStatus).toUpperCase();
      if (!['PENDING', 'APPROVED', 'REJECTED'].includes(st)) {
        return NextResponse.json({ success: false, error: 'Invalid approvalStatus.' }, { status: 400 });
      }
      updates.push('approval_status = ?', 'rejection_reason = ?', 'moderated_by = ?', 'moderated_at = NOW()');
      params.push(st, st === 'REJECTED' ? String(body.reason || 'Listing policy review').slice(0, 250) : null, auth.user.id);
      if (st === 'REJECTED') {
        updates.push('is_available = 0');
      } else if (st === 'APPROVED' && body.isAvailable === undefined) {
        updates.push('is_available = 1');
      }
      details.approvalStatus = st;
      details.reason = body.reason || null;
    }

    if (typeof body.isAvailable === 'boolean') {
      updates.push('is_available = ?');
      params.push(body.isAvailable ? 1 : 0);
      details.isAvailable = body.isAvailable;
    }

    if (body.quantity !== undefined && Number.isFinite(Number(body.quantity)) && Number(body.quantity) >= 0) {
      updates.push('quantity = ?');
      params.push(Number(body.quantity));
      details.quantity = Number(body.quantity);
    }

    if (updates.length === 0) {
      return NextResponse.json({ success: false, error: 'No updates supplied.' }, { status: 400 });
    }

    params.push(productId);
    await pool.query(`UPDATE products SET ${updates.join(', ')} WHERE id = ?`, params);

    await logAdminAudit({
      adminUserId: auth.user.id,
      adminEmail: auth.user.email,
      action: 'ADMIN_MODERATE_PRODUCT',
      targetType: 'product',
      targetId: productId,
      details,
      ipAddress: auth.adminContext.clientIp,
      userAgent: auth.adminContext.userAgent,
    });

    return NextResponse.json({ success: true, productId: String(productId), ...details });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;

    const productId = Number(req.nextUrl.searchParams.get('id'));
    if (!Number.isSafeInteger(productId) || productId <= 0) {
      return NextResponse.json({ success: false, error: 'Valid product id is required.' }, { status: 400 });
    }

    const pool = getDbPool();
    const [[refRow]]: any = await pool.query('SELECT COUNT(*) AS cnt FROM order_items WHERE product_id = ?', [productId]);
    if (Number(refRow?.cnt || 0) > 0) {
      await pool.query(
        "UPDATE products SET is_available = 0, approval_status = 'REJECTED', rejection_reason = 'Archived by Admin (has order history)' WHERE id = ?",
        [productId]
      );
      await logAdminAudit({
        adminUserId: auth.user.id,
        adminEmail: auth.user.email,
        action: 'ADMIN_ARCHIVE_PRODUCT',
        targetType: 'product',
        targetId: productId,
        details: { orderItemsCount: Number(refRow.cnt) },
        ipAddress: auth.adminContext.clientIp,
        userAgent: auth.adminContext.userAgent,
      });
      return NextResponse.json({
        success: true,
        archived: true,
        message: 'Product has historical order references; archived and unlisted cleanly instead of deleting order history.',
      });
    }

    await pool.query('DELETE FROM cart WHERE product_id = ?', [productId]);
    await pool.query('DELETE FROM wishlist WHERE product_id = ?', [productId]);
    await pool.query('DELETE FROM products WHERE id = ?', [productId]);

    await logAdminAudit({
      adminUserId: auth.user.id,
      adminEmail: auth.user.email,
      action: 'ADMIN_DELETE_PRODUCT',
      targetType: 'product',
      targetId: productId,
      ipAddress: auth.adminContext.clientIp,
      userAgent: auth.adminContext.userAgent,
    });

    return NextResponse.json({ success: true, deleted: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

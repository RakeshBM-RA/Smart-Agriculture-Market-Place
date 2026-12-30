import { NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireAuthenticatedFarmer } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

// GET /api/farmer/buyers - Registered buyers and purchase history scoped strictly to the authenticated farmer (or all if Admin)
export async function GET() {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const farmer = auth.farmer;
    const isAdmin = String(farmer.role || '').toLowerCase() === 'admin';

    const pool = getDbPool();
    let whereSql = '';
    const params: any[] = [];

    if (!isAdmin) {
      whereSql = 'WHERE pr.farmer_id = ?';
      params.push(farmer.id);
    }

    const [rows]: any = await pool.query(
      `SELECT
         u.id AS buyer_id,
         u.name AS buyer_name,
         u.is_verified AS buyer_verified,
         u.verification_status AS buyer_verification_status,
         u.district AS buyer_district,
         u.state AS buyer_state,
         o.id AS order_id,
         o.status AS order_status,
         o.total_amount AS order_total,
         o.created_at AS order_date,
         o.metadata AS order_metadata,
         pr.id AS product_id,
         pr.name AS product_name,
         pr.unit AS product_unit,
         oi.quantity AS qty_purchased,
         oi.price AS unit_price,
         pay.payment_method,
         pay.payment_status
       FROM order_items oi
       INNER JOIN orders o ON oi.order_id = o.id
       INNER JOIN products pr ON oi.product_id = pr.id
       INNER JOIN users u ON o.user_id = u.id
       LEFT JOIN payments pay ON pay.id = (
         SELECT p2.id FROM payments p2 WHERE p2.order_id = o.id ORDER BY p2.id DESC LIMIT 1
       )
       ${whereSql}
       ORDER BY o.created_at DESC, o.id DESC`,
      params
    );

    const buyersMap = new Map<number, any>();
    for (const r of rows) {
      const bid = Number(r.buyer_id);
      if (!buyersMap.has(bid)) {
        buyersMap.set(bid, {
          buyerId: String(bid),
          buyerName: r.buyer_name,
          isVerified: Boolean(r.buyer_verified === 1),
          verificationStatus: r.buyer_verification_status || 'ACTIVE',
          location: [r.buyer_district, r.buyer_state].filter(Boolean).join(', ') || 'Registered Buyer',
          totalOrdersSet: new Set<number>(),
          totalSpent: 0,
          purchases: [],
        });
      }

      const entry = buyersMap.get(bid)!;
      entry.totalOrdersSet.add(Number(r.order_id));
      const lineTotal = Number(r.qty_purchased) * Number(r.unit_price);
      if (String(r.order_status).toLowerCase() !== 'cancelled') {
        entry.totalSpent += lineTotal;
      }

      let meta: Record<string, any> = {};
      try {
        meta = r.order_metadata
          ? typeof r.order_metadata === 'string'
            ? JSON.parse(r.order_metadata)
            : r.order_metadata
          : {};
      } catch {
        meta = {};
      }

      entry.purchases.push({
        orderId: `ord-${r.order_id}`,
        orderNumber: meta.orderNumber || `SAM-2026-${1000 + Number(r.order_id)}`,
        productId: String(r.product_id),
        productName: r.product_name,
        quantity: Number(r.qty_purchased),
        unit: r.product_unit || 'kg',
        unitPrice: Number(r.unit_price),
        lineTotal,
        orderDate: r.order_date ? new Date(r.order_date).toISOString() : '',
        orderStatus: String(r.order_status || 'pending').toUpperCase(),
        paymentMethod: String(r.payment_method || meta.paymentMethod || 'COD').toUpperCase(),
        paymentStatus: String(r.payment_status || 'pending').toUpperCase(),
      });
    }

    const buyers = Array.from(buyersMap.values()).map((b) => ({
      buyerId: b.buyerId,
      buyerName: b.buyerName,
      isVerified: b.isVerified,
      verificationStatus: b.verificationStatus,
      location: b.location,
      totalOrders: b.totalOrdersSet.size,
      totalSpent: Number(b.totalSpent.toFixed(2)),
      purchases: b.purchases,
    }));

    return NextResponse.json({
      success: true,
      count: buyers.length,
      buyers,
    });
  } catch (err: any) {
    console.error('Error fetching farmer buyers:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Database error' },
      { status: 500 }
    );
  }
}

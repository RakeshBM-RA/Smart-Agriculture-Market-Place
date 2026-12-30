import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireAdminUser } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;

    const timeframe = String(req.nextUrl.searchParams.get('timeframe') || '30d');
    const days =
      timeframe === '7d' ? 7 : timeframe === 'quarter' ? 90 : timeframe === 'year' ? 365 : 30;

    const pool = getDbPool();

    const [[summary]]: any = await pool.query(
      `SELECT
         COUNT(*) AS ordersCount,
         COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS gmv,
         COALESCE(AVG(CASE WHEN status != 'cancelled' THEN total_amount ELSE NULL END), 0) AS aov
       FROM orders
       WHERE created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)`,
      [days]
    );

    const [[payoutAgg]]: any = await pool.query(
      `SELECT
         COALESCE(SUM(net_payout), 0) AS payoutsTotal,
         COALESCE(SUM(platform_fee), 0) AS platformCommission
       FROM farmer_settlements
       WHERE created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)`,
      [days]
    );

    const [[activeFarmers]]: any = await pool.query(
      `SELECT COUNT(DISTINCT p.farmer_id) AS cnt
       FROM products p
       WHERE p.is_available = 1`
    );

    const [catRows]: any = await pool.query(
      `SELECT
         COALESCE(p.category, 'Other') AS category,
         COALESCE(SUM(oi.quantity), 0) AS totalQty,
         COALESCE(SUM(oi.quantity * oi.price), 0) AS gmv,
         COUNT(DISTINCT oi.order_id) AS orderCount
       FROM order_items oi
       INNER JOIN orders o ON oi.order_id = o.id
       LEFT JOIN products p ON oi.product_id = p.id
       WHERE o.status != 'cancelled' AND o.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
       GROUP BY COALESCE(p.category, 'Other')
       ORDER BY gmv DESC`,
      [days]
    );

    // Fallback inventory category breakdown if no orders yet in timeframe
    const [invCatRows]: any = await pool.query(`
      SELECT category, COUNT(*) AS productCount, COALESCE(SUM(quantity), 0) AS stockQty
      FROM products
      GROUP BY category
      ORDER BY productCount DESC
    `);

    const [topFarmersRows]: any = await pool.query(
      `SELECT
         u.id, u.name, u.farm_name, u.district, u.state,
         COALESCE(SUM(oi.quantity), 0) AS totalVolume,
         COALESCE(SUM(oi.quantity * oi.price), 0) AS totalSales,
         COUNT(DISTINCT oi.order_id) AS ordersCount,
         (SELECT ROUND(AVG(pr.rating), 1) FROM product_reviews pr WHERE pr.farmer_id = u.id) AS avgRating
       FROM users u
       LEFT JOIN products p ON p.farmer_id = u.id
       LEFT JOIN order_items oi ON oi.product_id = p.id
       LEFT JOIN orders o ON oi.order_id = o.id AND o.status != 'cancelled' AND o.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
       WHERE u.role = 'farmer'
       GROUP BY u.id, u.name, u.farm_name, u.district, u.state
       ORDER BY totalSales DESC, ordersCount DESC
       LIMIT 15`,
      [days]
    );

    const [paySplit]: any = await pool.query(
      `SELECT
         COALESCE(payment_method, 'COD') AS paymentMethod,
         COUNT(*) AS txCount,
         COALESCE(SUM(amount), 0) AS totalAmount
       FROM payments
       WHERE created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
       GROUP BY COALESCE(payment_method, 'COD')`,
      [days]
    );

    const [mandiSpread]: any = await pool.query(`
      SELECT
        p.id, p.name AS crop, p.category, p.price AS platformPrice, p.unit,
        mp.market AS mandiName, mp.modal_price_kg AS mandiModalKg, mp.arrival_date
      FROM products p
      LEFT JOIN market_prices mp ON mp.id = (
        SELECT mp2.id FROM market_prices mp2
        WHERE LOWER(mp2.commodity) = LOWER(p.name)
           OR LOWER(p.name) LIKE CONCAT('%', LOWER(mp2.commodity), '%')
        ORDER BY mp2.arrival_date DESC, mp2.id DESC
        LIMIT 1
      )
      WHERE p.is_available = 1
      ORDER BY p.id DESC
      LIMIT 15
    `);

    const totalGmv = Number(summary?.gmv || 0);
    const categoryBreakdown = (catRows || []).map((c: any) => {
      const catGmv = Number(c.gmv || 0);
      return {
        category: c.category,
        share: totalGmv > 0 ? Math.round((catGmv / totalGmv) * 100) : 0,
        volume: `${Number(c.totalQty || 0).toLocaleString('en-IN')} units`,
        gmv: catGmv,
        orderCount: Number(c.orderCount || 0),
      };
    });

    return NextResponse.json({
      success: true,
      timeframe,
      metrics: {
        gmv: totalGmv,
        orders: Number(summary?.ordersCount || 0),
        aov: Math.round(Number(summary?.aov || 0)),
        payouts: Number(payoutAgg?.payoutsTotal || 0),
        platformRev: Number(payoutAgg?.platformCommission || 0),
        farmersActive: Number(activeFarmers?.cnt || 0),
      },
      categoryBreakdown,
      inventoryByCategory: (invCatRows || []).map((r: any) => ({
        category: r.category,
        productCount: Number(r.productCount || 0),
        stockQty: Number(r.stockQty || 0),
      })),
      topFarmers: (topFarmersRows || []).map((f: any) => ({
        id: String(f.id),
        name: f.farm_name || f.name,
        ownerName: f.name,
        location: [f.district, f.state].filter(Boolean).join(', ') || 'India',
        volume: Number(f.totalVolume || 0),
        sales: Number(f.totalSales || 0),
        ordersCount: Number(f.ordersCount || 0),
        rating: f.avgRating != null ? Number(f.avgRating) : null,
      })),
      paymentBreakdown: (paySplit || []).map((p: any) => ({
        method: p.paymentMethod,
        count: Number(p.txCount || 0),
        amount: Number(p.totalAmount || 0),
      })),
      mandiSpread: (mandiSpread || []).map((m: any) => {
        const plat = Number(m.platformPrice || 0);
        const mandi = m.mandiModalKg != null ? Number(m.mandiModalKg) : null;
        const diffPct = mandi && mandi > 0 ? Number((((plat - mandi) / mandi) * 100).toFixed(1)) : null;
        return {
          crop: m.crop,
          category: m.category,
          unit: m.unit || 'kg',
          platformPrice: plat,
          mandiModalKg: mandi,
          mandiName: m.mandiName || 'No matching AGMARKNET record',
          diffPct,
          arrivalDate: m.arrival_date || null,
        };
      }),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireAdminUser } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const pool = getDbPool();

    const [[usersAgg]]: any = await pool.query(`
      SELECT
        COUNT(*) AS totalUsers,
        SUM(CASE WHEN role = 'farmer' THEN 1 ELSE 0 END) AS farmersCount,
        SUM(CASE WHEN role = 'buyer' THEN 1 ELSE 0 END) AS buyersCount,
        SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS adminsCount,
        SUM(CASE WHEN account_status != 'ACTIVE' THEN 1 ELSE 0 END) AS suspendedCount,
        SUM(CASE WHEN role = 'farmer' AND is_verified = 1 AND verification_status = 'VERIFIED' THEN 1 ELSE 0 END) AS verifiedFarmersCount,
        SUM(CASE WHEN role = 'farmer' AND (is_verified = 0 OR verification_status != 'VERIFIED') AND LOWER(email) NOT LIKE 'demo.%' THEN 1 ELSE 0 END) AS pendingFarmerApprovals
      FROM users
    `);

    const [[prodAgg]]: any = await pool.query(`
      SELECT
        COUNT(*) AS totalProducts,
        COUNT(DISTINCT category) AS categoriesCount,
        SUM(CASE WHEN is_available = 1 AND quantity > 0 AND approval_status = 'APPROVED' THEN 1 ELSE 0 END) AS availableProducts,
        SUM(CASE WHEN approval_status = 'PENDING' THEN 1 ELSE 0 END) AS pendingProducts
      FROM products
    `);

    const [[ordersAgg]]: any = await pool.query(`
      SELECT
        COUNT(*) AS totalOrders,
        SUM(CASE WHEN status IN ('pending','confirmed','shipped') THEN 1 ELSE 0 END) AS activeOrders,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelledOrders,
        COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS totalRevenue
      FROM orders
    `);

    const [[payAgg]]: any = await pool.query(`
      SELECT
        COALESCE(SUM(CASE WHEN payment_status = 'PAID' THEN amount ELSE 0 END), 0) AS paidVolume,
        COALESCE(SUM(CASE WHEN payment_status IN ('PENDING_COD','PENDING_VERIFICATION','PENDING') THEN amount ELSE 0 END), 0) AS pendingPaymentVolume,
        COALESCE(SUM(CASE WHEN payment_status = 'REFUNDED' THEN amount ELSE 0 END), 0) AS refundedVolume
      FROM payments
    `);

    const [[bcAgg]]: any = await pool.query(`
      SELECT
        COUNT(*) AS totalBlockchainRecords,
        SUM(CASE WHEN is_onchain = 1 THEN 1 ELSE 0 END) AS onChainCount
      FROM blockchain_transactions
    `);

    const [[compAgg]]: any = await pool.query(`
      SELECT COUNT(*) AS openComplaints FROM complaints WHERE status IN ('OPEN','IN_PROGRESS')
    `);

    const [[iotAgg]]: any = await pool.query(`
      SELECT MAX(created_at) AS latestAt, COUNT(*) AS liveReadingsCount
      FROM sensor_readings WHERE is_live_hardware = 1
    `);

    const [monthlyRows]: any = await pool.query(`
      SELECT DATE_FORMAT(created_at, '%b %y') AS month, COALESCE(SUM(total_amount), 0) AS rev, COUNT(*) AS ordersCount
      FROM orders
      WHERE status != 'cancelled'
      GROUP BY YEAR(created_at), MONTH(created_at), DATE_FORMAT(created_at, '%b %y')
      ORDER BY YEAR(created_at) ASC, MONTH(created_at) ASC
      LIMIT 6
    `);

    const [recentAudit]: any = await pool.query(`
      SELECT id, admin_email, action, target_type, target_id, ip_address, created_at
      FROM admin_audit_logs
      ORDER BY id DESC
      LIMIT 10
    `);

    const [maintRows]: any = await pool.query(
      'SELECT setting_value FROM platform_settings WHERE setting_key = ? LIMIT 1',
      ['maintenance_mode']
    );
    let maintenanceEnabled = false;
    if (maintRows?.[0]?.setting_value) {
      const val =
        typeof maintRows[0].setting_value === 'string'
          ? JSON.parse(maintRows[0].setting_value)
          : maintRows[0].setting_value;
      maintenanceEnabled = Boolean(val?.enabled);
    }

    const latestIotMs = iotAgg?.latestAt ? new Date(iotAgg.latestAt).getTime() : 0;
    const iotElapsedSec = latestIotMs ? Math.floor((Date.now() - latestIotMs) / 1000) : null;
    const iotStatus =
      iotElapsedSec == null ? 'NO_DATA' : iotElapsedSec < 15 ? 'ONLINE' : iotElapsedSec < 120 ? 'STALE' : 'OFFLINE';

    return NextResponse.json({
      success: true,
      stats: {
        totalUsers: Number(usersAgg?.totalUsers || 0),
        farmersCount: Number(usersAgg?.farmersCount || 0),
        buyersCount: Number(usersAgg?.buyersCount || 0),
        adminsCount: Number(usersAgg?.adminsCount || 0),
        suspendedCount: Number(usersAgg?.suspendedCount || 0),
        verifiedFarmersCount: Number(usersAgg?.verifiedFarmersCount || 0),
        pendingFarmerApprovals: Number(usersAgg?.pendingFarmerApprovals || 0),
        totalProducts: Number(prodAgg?.totalProducts || 0),
        categoriesCount: Number(prodAgg?.categoriesCount || 0),
        availableProducts: Number(prodAgg?.availableProducts || 0),
        pendingProducts: Number(prodAgg?.pendingProducts || 0),
        totalOrders: Number(ordersAgg?.totalOrders || 0),
        activeOrders: Number(ordersAgg?.activeOrders || 0),
        cancelledOrders: Number(ordersAgg?.cancelledOrders || 0),
        totalRevenue: Number(ordersAgg?.totalRevenue || 0),
        paidVolume: Number(payAgg?.paidVolume || 0),
        pendingPaymentVolume: Number(payAgg?.pendingPaymentVolume || 0),
        refundedVolume: Number(payAgg?.refundedVolume || 0),
        totalBlockchainRecords: Number(bcAgg?.totalBlockchainRecords || 0),
        onChainCount: Number(bcAgg?.onChainCount || 0),
        openComplaints: Number(compAgg?.openComplaints || 0),
        liveReadingsCount: Number(iotAgg?.liveReadingsCount || 0),
        iotStatus,
      },
      maintenanceEnabled,
      monthlyRevenue: monthlyRows.map((m: any) => ({
        month: m.month,
        rev: Number(m.rev || 0),
        ordersCount: Number(m.ordersCount || 0),
      })),
      recentAudit: recentAudit || [],
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

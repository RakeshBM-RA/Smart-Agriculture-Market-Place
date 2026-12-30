import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { recordOnChainTransaction } from '@/lib/blockchain/ledgerService';
import { syncFarmerSettlementForOrder } from '@/lib/payment/settlementService';
import { parsePositiveDbId, requireSessionUser } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

/**
 * POST /api/payment/collect-cod
 * Records collection of payment for a COD order by authorized supplying farmer or admin.
 */
export async function POST(req: NextRequest) {
  const pool = getDbPool();
  const conn = await pool.getConnection();

  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const { orderId, amountCollected, notes, collectedBy } = body;

    const cleanOrderId = parsePositiveDbId(orderId);
    if (!cleanOrderId) {
      return NextResponse.json(
        { success: false, error: 'Valid Order ID is required to record COD payment collection' },
        { status: 400 }
      );
    }

    const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const isAdmin =
      String(auth.user.role || '').toLowerCase() === 'admin' ||
      (adminEmail && String(auth.user.email || '').toLowerCase() === adminEmail);

    if (!isAdmin) {
      const [owns]: any = await conn.query(
        `SELECT 1 FROM order_items oi
         INNER JOIN products p ON oi.product_id = p.id
         WHERE oi.order_id = ? AND p.farmer_id = ? LIMIT 1`,
        [cleanOrderId, auth.user.id]
      );
      if (!owns || owns.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: Only the supplying farmer or admin can confirm COD collection.' },
          { status: 403 }
        );
      }
    }

    // Begin atomic transaction
    await conn.beginTransaction();

    // 1. Fetch order and associated payment
    const [orderRows]: any = await conn.execute(
      `SELECT o.*, u.name as buyer_name, u.email as buyer_email, u.phone as buyer_phone
       FROM orders o
       LEFT JOIN users u ON o.user_id = u.id
       WHERE o.id = ? FOR UPDATE`,
      [cleanOrderId]
    );

    if (!orderRows || orderRows.length === 0) {
      await conn.rollback();
      return NextResponse.json(
        { success: false, error: `Order #${cleanOrderId} not found.` },
        { status: 404 }
      );
    }

    const order = orderRows[0];

    const [paymentRows]: any = await conn.execute(
      `SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1 FOR UPDATE`,
      [cleanOrderId]
    );

    if (!paymentRows || paymentRows.length === 0) {
      await conn.rollback();
      return NextResponse.json(
        { success: false, error: `Payment record for Order #${cleanOrderId} not found.` },
        { status: 404 }
      );
    }

    const payment = paymentRows[0];

    // Verify it is a COD payment
    const isCod = (payment.payment_method || '').toUpperCase() === 'COD';
    if (!isCod) {
      await conn.rollback();
      return NextResponse.json(
        {
          success: false,
          error: `Order #${cleanOrderId} is not a COD order. Existing payment method is ${payment.payment_method}.`,
        },
        { status: 400 }
      );
    }

    // 2. Update payment status to 'paid'
    await conn.execute(
      `UPDATE payments 
       SET payment_status = 'paid', updated_at = NOW() 
       WHERE id = ?`,
      [payment.id]
    );

    // 3. Update order status and tracking metadata
    let orderMeta: any = {};
    if (order.metadata) {
      orderMeta = typeof order.metadata === 'string' ? JSON.parse(order.metadata) : order.metadata;
    }

    const nowIso = new Date().toISOString();
    orderMeta.orderStatus = 'DELIVERED';
    orderMeta.codCollection = {
      collectedAt: nowIso,
      collectedBy: collectedBy || 'Delivery Executive',
      amountCollected: amountCollected || Number(order.total_amount),
      notes: notes || 'Cash collected and verified at doorstep delivery.',
    };

    orderMeta.trackingSteps = [
      { title: 'Order Placed', time: orderMeta.createdAt || order.created_at, completed: true },
      { title: 'Confirmed by Farmer', time: order.created_at, completed: true },
      { title: 'Dispatched from Farm Gate', time: nowIso, completed: true },
      { title: 'Delivered & Payment Collected', time: nowIso, completed: true },
    ];

    await conn.execute(
      `UPDATE orders 
       SET status = 'delivered', metadata = ? 
       WHERE id = ?`,
      [JSON.stringify(orderMeta), cleanOrderId]
    );

    // Commit SQL transaction
    await conn.commit();

    // 4. Record COD_COLLECTED lifecycle audit entry & settle farmer payout
    const txRef = `${payment.transaction_id || `TXN-COD-${cleanOrderId}`}-COLLECTED`;

    const blockchainRecord = await recordOnChainTransaction({
      orderId: cleanOrderId,
      paymentId: payment.id,
      eventType: 'COD_COLLECTED',
      transactionReference: txRef,
      buyerId: order.user_id,
      farmerId: payment.farmer_id || 1,
      amount: Number(order.total_amount),
      currency: 'INR',
      paymentMethod: 'COD',
      gatewayPaymentId: `COD_COLLECTED_${Date.now()}`,
      status: 'PAID',
    });

    await syncFarmerSettlementForOrder({
      orderId: cleanOrderId,
      payoutMethod: 'COD_DIRECT_COLLECTION',
      status: 'SETTLED',
      payoutReference: txRef,
      blockchainTxHash: blockchainRecord.transactionHash || null,
    });

    return NextResponse.json({
      success: true,
      message: `COD payment for Order #${cleanOrderId} recorded as collected and reconciled.`,
      orderId: cleanOrderId,
      paymentId: payment.id,
      transactionReference: txRef,
      paymentStatus: 'PAID',
      orderStatus: 'DELIVERED',
      blockchainRecord,
    });
  } catch (error: any) {
    await conn.rollback();
    console.error('Error in collect-cod API:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to record COD collection' },
      { status: 500 }
    );
  } finally {
    conn.release();
  }
}

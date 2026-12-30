import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { processGatewayRefund } from '@/lib/payment/gateway';
import { recordOnChainTransaction } from '@/lib/blockchain/ledgerService';
import { syncFarmerSettlementForOrder } from '@/lib/payment/settlementService';
import { requireSessionUser } from '@/lib/auth/getFarmerUser';
import { RefundRequestParams } from '@/lib/payment/types';

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const body: RefundRequestParams = await req.json();

    if (!body.orderId && !body.paymentId) {
      return NextResponse.json(
        { success: false, error: 'Order ID or Payment ID is required for refund processing' },
        { status: 400 }
      );
    }

    const pool = getDbPool();

    const [pRows]: any = await pool.execute(
      `SELECT p.*, o.total_amount, o.user_id as order_user_id
       FROM payments p 
       JOIN orders o ON p.order_id = o.id 
       WHERE p.order_id = ? OR p.id = ?
       LIMIT 1`,
      [body.orderId || 0, body.paymentId || 0]
    );

    if (!pRows || pRows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Payment record not found for refund' },
        { status: 404 }
      );
    }

    const paymentRecord = pRows[0];
    const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const isAdmin =
      String(auth.user.role || '').toLowerCase() === 'admin' ||
      (adminEmail && String(auth.user.email || '').toLowerCase() === adminEmail);
    const isOwnerOrFarmer =
      Number(paymentRecord.order_user_id) === Number(auth.user.id) ||
      Number(paymentRecord.farmer_id) === Number(auth.user.id);

    if (!isAdmin && !isOwnerOrFarmer) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Not authorized to refund this order.' },
        { status: 403 }
      );
    }

    const refundAmount = Number(body.amount || paymentRecord.total_amount);

    const refundRes = await processGatewayRefund({
      orderId: paymentRecord.order_id,
      paymentId: paymentRecord.id,
      amount: refundAmount,
      reason: body.reason || 'Customer requested return / order cancellation',
    });

    const bcRefund = await recordOnChainTransaction({
      orderId: paymentRecord.order_id,
      paymentId: paymentRecord.id,
      eventType: 'REFUND_COMPLETED',
      transactionReference: refundRes.refundReference,
      buyerId: paymentRecord.buyer_id || paymentRecord.order_user_id,
      farmerId: paymentRecord.farmer_id || 1,
      amount: refundAmount,
      currency: paymentRecord.currency || 'INR',
      paymentMethod: paymentRecord.payment_method || 'UPI',
      gatewayPaymentId: refundRes.gatewayRefundId || refundRes.refundReference,
      status: 'REFUNDED',
    });

    await pool.execute(
      `INSERT INTO refunds 
        (payment_id, order_id, refund_reference, refund_amount, refund_reason, refund_status, gateway_refund_id, blockchain_tx_hash)
       VALUES (?, ?, ?, ?, ?, 'COMPLETED', ?, ?)`,
      [
        paymentRecord.id,
        paymentRecord.order_id,
        refundRes.refundReference,
        refundAmount,
        body.reason || 'Customer requested cancellation',
        refundRes.gatewayRefundId || null,
        bcRefund.transactionHash || null,
      ]
    );

    await pool.execute(
      `UPDATE payments SET payment_status = 'refunded', updated_at = NOW() WHERE id = ?`,
      [paymentRecord.id]
    );

    await pool.execute(
      `UPDATE orders SET status = 'cancelled' WHERE id = ?`,
      [paymentRecord.order_id]
    );

    await syncFarmerSettlementForOrder({
      orderId: paymentRecord.order_id,
      payoutMethod: paymentRecord.payment_method || 'UPI',
      status: 'CANCELLED',
    });

    return NextResponse.json({
      success: true,
      refundReference: refundRes.refundReference,
      refundAmount,
      status: 'PROCESSED',
      blockchainTxHash: bcRefund.transactionHash || null,
      recordHash: bcRefund.recordHash,
    });
  } catch (err: any) {
    console.error('Error processing refund:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Refund processing failed' },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { parsePositiveDbId, requireAdminUser } from '@/lib/auth/getFarmerUser';
import { logAdminAudit } from '@/lib/auth/adminSecurity';
import { processGatewayRefund } from '@/lib/payment/gateway';
import { recordOnChainTransaction } from '@/lib/blockchain/ledgerService';
import { syncFarmerSettlementForOrder } from '@/lib/payment/settlementService';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const pool = getDbPool();

    const [payments]: any = await pool.query(`
      SELECT p.id, p.order_id, p.buyer_id, p.farmer_id, p.gateway, p.gateway_order_id,
             p.gateway_payment_id, p.amount, p.currency, p.payment_method, p.payment_status,
             p.transaction_id, p.created_at, p.updated_at,
             bu.name AS buyer_name, fu.name AS farmer_name, fu.farm_name
      FROM payments p
      LEFT JOIN users bu ON p.buyer_id = bu.id
      LEFT JOIN users fu ON p.farmer_id = fu.id
      ORDER BY p.id DESC
      LIMIT 100
    `);

    const [refunds]: any = await pool.query(`
      SELECT r.id, r.payment_id, r.order_id, r.refund_reference, r.refund_amount,
             r.refund_reason, r.refund_status, r.gateway_refund_id, r.blockchain_tx_hash, r.created_at
      FROM refunds r
      ORDER BY r.id DESC
      LIMIT 100
    `);

    const [settlements]: any = await pool.query(`
      SELECT fs.id, fs.order_id, fs.farmer_id, fs.amount, fs.platform_fee, fs.net_payout,
             fs.payout_method, fs.payout_reference, fs.status, fs.blockchain_tx_hash, fs.settled_at, fs.created_at,
             fu.name AS farmer_name, fu.farm_name,
             fpa.bank_name, fpa.account_number_masked, fpa.ifsc_code, fpa.upi_id
      FROM farmer_settlements fs
      LEFT JOIN users fu ON fs.farmer_id = fu.id
      LEFT JOIN farmer_payment_accounts fpa ON fs.bank_account_id = fpa.id
      ORDER BY fs.id DESC
      LIMIT 100
    `);

    const razorpayConfigured = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
    const webhookConfigured = Boolean(process.env.PAYMENT_WEBHOOK_SECRET);

    return NextResponse.json({
      success: true,
      gatewayConfig: {
        razorpayConfigured,
        webhookConfigured,
        mode: razorpayConfigured
          ? String(process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_live_')
            ? 'LIVE'
            : 'TEST_SANDBOX'
          : 'UNCONFIGURED',
      },
      payments: (payments || []).map((p: any) => ({
        ...p,
        amount: Number(p.amount),
      })),
      refunds: (refunds || []).map((r: any) => ({
        ...r,
        refund_amount: Number(r.refund_amount),
      })),
      settlements: (settlements || []).map((s: any) => ({
        ...s,
        amount: Number(s.amount),
        platform_fee: Number(s.platform_fee),
        net_payout: Number(s.net_payout),
      })),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const pool = getDbPool();
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const action = String(body.action || '');

    if (action === 'collect_cod') {
      const cleanOrderId = parsePositiveDbId(body.orderId);
      if (!cleanOrderId) {
        return NextResponse.json({ success: false, error: 'Valid orderId is required.' }, { status: 400 });
      }

      const [pRows]: any = await pool.query(
        'SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1',
        [cleanOrderId]
      );
      const payment = pRows?.[0];
      if (!payment) {
        return NextResponse.json({ success: false, error: 'Payment record not found.' }, { status: 404 });
      }
      if (String(payment.payment_status).toUpperCase() === 'PAID') {
        return NextResponse.json({ success: true, alreadyPaid: true });
      }

      const txRef = payment.transaction_id || `COD-ADMIN-${cleanOrderId}-${Date.now()}`;
      await pool.query(
        "UPDATE payments SET payment_status = 'PAID', transaction_id = ?, updated_at = NOW() WHERE id = ?",
        [txRef, payment.id]
      );
      await pool.query("UPDATE orders SET status = 'delivered' WHERE id = ? AND status != 'cancelled'", [cleanOrderId]);

      await recordOnChainTransaction({
        orderId: cleanOrderId,
        paymentId: payment.id,
        eventType: 'COD_COLLECTED',
        transactionReference: txRef,
        buyerId: payment.buyer_id || 1,
        farmerId: payment.farmer_id || 1,
        amount: Number(payment.amount),
        currency: payment.currency || 'INR',
        paymentMethod: 'COD',
        status: 'PAID',
      }).catch(() => {});

      await syncFarmerSettlementForOrder({
        orderId: cleanOrderId,
        payoutMethod: 'COD',
        status: 'READY_FOR_SETTLEMENT',
        payoutReference: txRef,
      }).catch(() => {});

      await logAdminAudit({
        adminUserId: auth.user.id,
        adminEmail: auth.user.email,
        action: 'ADMIN_RECONCILE_COD',
        targetType: 'order',
        targetId: cleanOrderId,
        details: { paymentId: payment.id, amount: Number(payment.amount), note: body.notes || null },
        ipAddress: auth.adminContext.clientIp,
        userAgent: auth.adminContext.userAgent,
      });

      return NextResponse.json({ success: true, message: 'COD payment reconciled as PAID.' });
    }

    if (action === 'refund') {
      const cleanOrderId = parsePositiveDbId(body.orderId);
      if (!cleanOrderId) {
        return NextResponse.json({ success: false, error: 'Valid orderId is required.' }, { status: 400 });
      }

      const [pRows]: any = await pool.query(
        `SELECT p.*, o.total_amount, o.user_id AS order_user_id
         FROM payments p
         JOIN orders o ON p.order_id = o.id
         WHERE p.order_id = ?
         ORDER BY p.id DESC LIMIT 1`,
        [cleanOrderId]
      );
      const paymentRecord = pRows?.[0];
      if (!paymentRecord) {
        return NextResponse.json({ success: false, error: 'Payment record not found.' }, { status: 404 });
      }

      const refundAmount = Number(body.amount || paymentRecord.total_amount);
      const refundReason = String(body.reason || 'Admin initiated refund').trim();

      const refundRes = await processGatewayRefund({
        orderId: cleanOrderId,
        paymentId: paymentRecord.id,
        amount: refundAmount,
        reason: refundReason,
      });

      const bcRefund = await recordOnChainTransaction({
        orderId: cleanOrderId,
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

      await pool.query(
        `INSERT INTO refunds (payment_id, order_id, refund_reference, refund_amount, refund_reason, refund_status, gateway_refund_id, blockchain_tx_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          paymentRecord.id,
          cleanOrderId,
          refundRes.refundReference,
          refundAmount,
          refundReason,
          refundRes.success ? 'PROCESSED' : 'FAILED',
          refundRes.gatewayRefundId || refundRes.refundReference,
          bcRefund.transactionHash || null,
        ]
      );
      await pool.query("UPDATE payments SET payment_status = 'REFUNDED', updated_at = NOW() WHERE id = ?", [
        paymentRecord.id,
      ]);
      await pool.query("UPDATE orders SET status = 'cancelled' WHERE id = ?", [cleanOrderId]);
      await syncFarmerSettlementForOrder({
        orderId: cleanOrderId,
        payoutMethod: paymentRecord.payment_method || 'UPI',
        status: 'CANCELLED',
        payoutReference: refundRes.refundReference,
      }).catch(() => {});

      await logAdminAudit({
        adminUserId: auth.user.id,
        adminEmail: auth.user.email,
        action: 'ADMIN_ISSUE_REFUND',
        targetType: 'order',
        targetId: cleanOrderId,
        details: { refundAmount, refundReason, refundReference: refundRes.refundReference },
        ipAddress: auth.adminContext.clientIp,
        userAgent: auth.adminContext.userAgent,
      });

      return NextResponse.json({
        success: true,
        refundReference: refundRes.refundReference,
        status: refundRes.success ? 'PROCESSED' : 'FAILED',
      });
    }

    if (action === 'mark_settled') {
      const settlementId = Number(body.settlementId);
      const payoutRef = String(body.payoutReference || `SETTLE-${Date.now()}`).trim();
      if (!Number.isSafeInteger(settlementId) || settlementId <= 0) {
        return NextResponse.json({ success: false, error: 'Valid settlementId is required.' }, { status: 400 });
      }
      await pool.query(
        "UPDATE farmer_settlements SET status = 'SETTLED', payout_reference = ?, settled_at = NOW(), updated_at = NOW() WHERE id = ?",
        [payoutRef, settlementId]
      );
      await logAdminAudit({
        adminUserId: auth.user.id,
        adminEmail: auth.user.email,
        action: 'ADMIN_MARK_SETTLED',
        targetType: 'settlement',
        targetId: settlementId,
        details: { payoutRef },
        ipAddress: auth.adminContext.clientIp,
        userAgent: auth.adminContext.userAgent,
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ success: false, error: 'Unsupported payment action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

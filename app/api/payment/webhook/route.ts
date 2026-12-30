import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getDbPool } from '@/lib/db/mysql';
import { recordOnChainTransaction } from '@/lib/blockchain/ledgerService';
import { syncFarmerSettlementForOrder } from '@/lib/payment/settlementService';

const WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET || process.env.PAYMENT_GATEWAY_SECRET;

export async function POST(req: NextRequest) {
  try {
    if (!WEBHOOK_SECRET) {
      return NextResponse.json(
        { error: 'Webhook secret not configured on server.' },
        { status: 503 }
      );
    }

    const rawBody = await req.text();
    const signature = req.headers.get('x-razorpay-signature') || req.headers.get('x-gateway-signature');

    if (!signature) {
      return NextResponse.json({ error: 'Missing webhook signature header' }, { status: 401 });
    }

    const expectedSignature = crypto
      .createHmac('sha256', WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');

    if (
      signature.length !== expectedSignature.length ||
      !crypto.timingSafeEqual(Buffer.from(signature, 'utf8'), Buffer.from(expectedSignature, 'utf8'))
    ) {
      return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
    }

    const payload = JSON.parse(rawBody);
    const event = payload.event;
    const pool = getDbPool();

    if (event === 'payment.captured' || event === 'order.paid' || event === 'payment.authorized') {
      const paymentEntity = payload.payload?.payment?.entity || payload.data;
      const gatewayOrderId = paymentEntity.order_id || payload.order_id;
      const gatewayPaymentId = paymentEntity.id || payload.payment_id;

      if (gatewayOrderId) {
        const [pRows]: any = await pool.execute(
          `SELECT p.*, o.total_amount, o.user_id as order_user_id
           FROM payments p
           JOIN orders o ON p.order_id = o.id
           WHERE p.gateway_order_id = ?
           ORDER BY p.id DESC LIMIT 1`,
          [gatewayOrderId]
        );

        if (pRows && pRows.length > 0) {
          const paymentRecord = pRows[0];
          const txRef = paymentRecord.transaction_id || `TXN-SAM-2026-${paymentRecord.order_id}-${Date.now().toString().slice(-4)}`;

          await pool.execute(
            `UPDATE payments 
             SET gateway_payment_id = ?, payment_status = 'paid', transaction_id = ?, updated_at = NOW()
             WHERE id = ?`,
            [gatewayPaymentId, txRef, paymentRecord.id]
          );

          await pool.execute(
            `UPDATE orders SET status = 'confirmed' WHERE id = ?`,
            [paymentRecord.order_id]
          );

          await recordOnChainTransaction({
            orderId: paymentRecord.order_id,
            paymentId: paymentRecord.id,
            eventType: 'PAYMENT_CONFIRMED',
            transactionReference: txRef,
            buyerId: paymentRecord.buyer_id || paymentRecord.order_user_id,
            farmerId: paymentRecord.farmer_id || 1,
            amount: Number(paymentRecord.total_amount),
            currency: paymentRecord.currency || 'INR',
            paymentMethod: paymentRecord.payment_method || 'UPI',
            gatewayPaymentId,
            status: 'PAID',
          });

          await syncFarmerSettlementForOrder({
            orderId: paymentRecord.order_id,
            payoutMethod: paymentRecord.payment_method || 'UPI',
            status: 'READY_FOR_SETTLEMENT',
            payoutReference: txRef,
          });
        }
      }
    }

    return NextResponse.json({ status: 'ok', processed: true });
  } catch (err: any) {
    console.error('Error handling payment webhook:', err);
    return NextResponse.json({ error: err.message || 'Webhook processing failed' }, { status: 500 });
  }
}

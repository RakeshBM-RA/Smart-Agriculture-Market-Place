import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { verifyGatewayPayment } from '@/lib/payment/gateway';
import { recordOnChainTransaction } from '@/lib/blockchain/ledgerService';
import { syncFarmerSettlementForOrder } from '@/lib/payment/settlementService';
import { VerifyPaymentParams } from '@/lib/payment/types';
import { getSessionUserId } from '@/lib/auth/getFarmerUser';

export async function POST(req: NextRequest) {
  try {
    const sessionUserId = await getSessionUserId();
    if (!sessionUserId) {
      return NextResponse.json(
        { success: false, error: 'Authentication required to verify payment.' },
        { status: 401 }
      );
    }

    const body: VerifyPaymentParams = await req.json();

    if (!body.orderId || !body.gatewayOrderId) {
      return NextResponse.json(
        { success: false, error: 'Missing mandatory order verification parameters' },
        { status: 400 }
      );
    }

    const pool = getDbPool();

    // Query order and payment record from MySQL
    const [pRows]: any = await pool.execute(
      `SELECT p.*, o.total_amount, o.user_id as order_user_id
       FROM payments p
       JOIN orders o ON p.order_id = o.id
       WHERE p.order_id = ?
       ORDER BY p.id DESC LIMIT 1`,
      [body.orderId]
    );

    if (!pRows || pRows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Payment record not found for this order ID' },
        { status: 404 }
      );
    }

    const paymentRecord = pRows[0];
    if (Number(paymentRecord.order_user_id) !== Number(sessionUserId)) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Not authorized to verify payment for this order.' },
        { status: 403 }
      );
    }

    // If already verified and marked as paid, return existing status (idempotency)
    if (paymentRecord.payment_status === 'paid' && paymentRecord.transaction_id) {
      const [existingBt]: any = await pool.execute(
        'SELECT * FROM blockchain_transactions WHERE order_id = ? LIMIT 1',
        [body.orderId]
      );

      return NextResponse.json({
        success: true,
        orderId: body.orderId,
        paymentId: paymentRecord.id,
        paymentStatus: 'PAID',
        transactionReference: paymentRecord.transaction_id,
        blockchainRecord: existingBt[0] || null,
        message: 'Order payment already verified and recorded',
      });
    }

    // Verify cryptographic signature / gateway receipt
    const verification = await verifyGatewayPayment(body);

    if (!verification.isValid) {
      await pool.execute(
        `UPDATE payments 
         SET payment_status = 'failed', updated_at = NOW() 
         WHERE id = ?`,
        [paymentRecord.id]
      );
      await pool.execute(`UPDATE orders SET status = 'cancelled' WHERE id = ?`, [body.orderId]);

      // Restore deducted stock when online payment fails
      const [items]: any = await pool.execute(
        'SELECT product_id, quantity FROM order_items WHERE order_id = ?',
        [body.orderId]
      );
      for (const it of items) {
        await pool.execute('UPDATE products SET quantity = quantity + ? WHERE id = ?', [
          Number(it.quantity),
          it.product_id,
        ]);
      }

      return NextResponse.json(
        {
          success: false,
          error: verification.errorMessage || 'Payment signature verification failed',
        },
        { status: 400 }
      );
    }

    const targetPaymentStatus = body.paymentMethod === 'COD' ? 'pending' : 'paid';
    const targetOrderStatus = 'confirmed';
    const transactionReference = verification.transactionReference;

    // Update payment record in MySQL
    await pool.execute(
      `UPDATE payments 
       SET gateway_payment_id = ?,
           payment_status = ?,
           transaction_id = ?,
           gateway_response_reference = ?,
           updated_at = NOW()
       WHERE id = ?`,
      [
        body.gatewayPaymentId,
        targetPaymentStatus,
        transactionReference,
        JSON.stringify({
          subMethod: body.subMethod || body.paymentMethod,
          upiVpa: body.upiVpa,
          cardLast4: body.cardLast4,
          bankName: body.bankName,
          walletProvider: body.walletProvider,
          verifiedAt: new Date().toISOString(),
        }),
        paymentRecord.id,
      ]
    );

    // Update orders table
    await pool.execute(
      `UPDATE orders 
       SET status = ? 
       WHERE id = ?`,
      [targetOrderStatus, body.orderId]
    );

    // Record on the immutable blockchain ledger!
    const blockchainRecord = await recordOnChainTransaction({
      orderId: body.orderId,
      paymentId: paymentRecord.id,
      eventType: targetPaymentStatus === 'paid' ? 'PAYMENT_CONFIRMED' : 'COD_ORDER_CREATED',
      transactionReference,
      buyerId: paymentRecord.buyer_id || paymentRecord.order_user_id,
      farmerId: paymentRecord.farmer_id || 1,
      amount: Number(paymentRecord.total_amount),
      currency: paymentRecord.currency || 'INR',
      paymentMethod: body.paymentMethod,
      gatewayPaymentId: body.gatewayPaymentId,
      status: targetPaymentStatus === 'paid' ? 'PAID' : 'PENDING_COD',
    });

    await syncFarmerSettlementForOrder({
      orderId: body.orderId,
      payoutMethod: body.paymentMethod,
      status: targetPaymentStatus === 'paid' ? 'READY_FOR_SETTLEMENT' : 'PENDING_COD_COLLECTION',
      payoutReference: transactionReference,
      blockchainTxHash: blockchainRecord.transactionHash || null,
    });

    return NextResponse.json({
      success: true,
      orderId: body.orderId,
      paymentId: paymentRecord.id,
      paymentStatus: targetPaymentStatus.toUpperCase(),
      transactionReference,
      blockchainRecord: {
        txHash: blockchainRecord.transactionHash,
        recordHash: blockchainRecord.recordHash,
        blockNumber: blockchainRecord.blockNumber,
        isOnChain: blockchainRecord.isOnChain,
        contractAddress: blockchainRecord.contractAddress,
        network: blockchainRecord.blockchainNetwork,
        recordedAt: blockchainRecord.recordedAt,
      },
    });
  } catch (err: any) {
    console.error('Error in /api/payment/verify:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Payment verification failed' },
      { status: 500 }
    );
  }
}

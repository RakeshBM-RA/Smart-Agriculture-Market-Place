import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getDbPool } from '@/lib/db/mysql';
import { createGatewayOrder, generateUpiPaymentUri } from '@/lib/payment/gateway';
import { CreateOrderParams } from '@/lib/payment/types';
import { recordOnChainTransaction } from '@/lib/blockchain/ledgerService';
import { syncFarmerSettlementForOrder } from '@/lib/payment/settlementService';
import { getSessionUserId, parsePositiveDbId } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const pool = getDbPool();
  const conn = await pool.getConnection();
  let txStarted = false;

  try {
    const body: CreateOrderParams = await req.json();

    if (!body.items || body.items.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Shopping cart is empty. Please add harvest produce to checkout.' },
        { status: 400 }
      );
    }

    if (!body.deliveryAddress || !body.deliveryAddress.fullName || !body.deliveryAddress.phone || !body.deliveryAddress.addressLine) {
      return NextResponse.json(
        { success: false, error: 'Please provide a valid recipient name, phone number, and delivery address.' },
        { status: 400 }
      );
    }

    let sessionUser: { id?: number | string; name?: string; email?: string; phone?: string } | null = null;
    try {
      const sessionUserId = await getSessionUserId();
      if (sessionUserId) {
        sessionUser = { id: sessionUserId };
      }
    } catch {
    }

    let dbBuyerId: number | null = null;
    let effectiveName = (sessionUser?.name || body.buyerName || body.deliveryAddress.fullName || '').trim();
    let effectivePhone = (sessionUser?.phone || body.buyerPhone || body.deliveryAddress.phone || '').trim();
    let effectiveEmail = (sessionUser?.email || body.buyerEmail || '').trim().toLowerCase();

    if (sessionUser?.id) {
      const parsedId = parsePositiveDbId(sessionUser.id);
      if (parsedId) {
        const [uRows]: any = await conn.execute(
          'SELECT id, name, email, phone FROM users WHERE id = ? LIMIT 1',
          [parsedId]
        );
        if (uRows && uRows.length > 0) {
          dbBuyerId = Number(uRows[0].id);
          effectiveName = effectiveName || uRows[0].name;
          effectiveEmail = effectiveEmail || uRows[0].email;
          effectivePhone = effectivePhone || uRows[0].phone || '';
        }
      }
    }

    if (!dbBuyerId && effectiveEmail) {
      const [uRows]: any = await conn.execute(
        'SELECT id, name, email, phone FROM users WHERE LOWER(email) = ? LIMIT 1',
        [effectiveEmail]
      );
      if (uRows && uRows.length > 0) {
        dbBuyerId = Number(uRows[0].id);
      }
    }

    if (!dbBuyerId && body.buyerId) {
      const parsedId = parsePositiveDbId(body.buyerId);
      if (parsedId) {
        const [uRows]: any = await conn.execute('SELECT id FROM users WHERE id = ? LIMIT 1', [parsedId]);
        if (uRows && uRows.length > 0) {
          dbBuyerId = Number(uRows[0].id);
        }
      }
    }

    if (!dbBuyerId) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please sign in to your registered buyer account before placing an order.',
          requiresAuth: true,
        },
        { status: 401 }
      );
    }

    // Defensive: ensure resolved DB IDs are finite, positive integers within
    // BIGINT range before inserting into MySQL user_id / buyer_id / farmer_id
    // columns. This guards against ER_DATA_OUT_OF_RANGE if a session carries
    // a corrupted or oversized ID.
    if (
      !Number.isFinite(dbBuyerId) ||
      !Number.isInteger(dbBuyerId) ||
      dbBuyerId <= 0 ||
      dbBuyerId > Number.MAX_SAFE_INTEGER
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Authenticated user ID is invalid. Please sign out and sign in again.',
          requiresAuth: true,
        },
        { status: 401 }
      );
    }

    // 2. Idempotency protection against duplicate order clicks/retries
    const idempotencyKey = body.idempotencyKey ? String(body.idempotencyKey).trim() : null;
    if (idempotencyKey) {
      const [dupOrders]: any = await conn.execute(
        `SELECT o.id, o.total_amount, o.status, o.metadata, p.id AS payment_id, p.transaction_id, p.payment_status, p.payment_method, p.gateway, p.gateway_order_id
         FROM orders o
         LEFT JOIN payments p ON p.order_id = o.id
         WHERE o.idempotency_key = ?
         ORDER BY p.id DESC LIMIT 1`,
        [idempotencyKey]
      );
      if (dupOrders && dupOrders.length > 0) {
        const existing = dupOrders[0];
        const meta = existing.metadata ? (typeof existing.metadata === 'string' ? JSON.parse(existing.metadata) : existing.metadata) : {};
        return NextResponse.json({
          success: true,
          deduplicated: true,
          isCod: String(existing.payment_method || '').toUpperCase() === 'COD',
          orderId: existing.id,
          paymentId: existing.payment_id,
          orderNumber: meta.orderNumber || `SAM-2026-${existing.id}`,
          gatewayOrderId: existing.gateway_order_id || undefined,
          amount: Number(existing.total_amount),
          currency: 'INR',
          paymentMethod: existing.payment_method || body.paymentMethod,
          paymentStatus: String(existing.payment_status || 'PENDING').toUpperCase(),
          orderStatus: String(existing.status || 'CONFIRMED').toUpperCase(),
          transactionReference: existing.transaction_id || undefined,
        });
      }
    }

    // 3. Begin Atomic Transaction with Row-Level Stock Locking
    await conn.beginTransaction();
    txStarted = true;

    let verifiedSubtotal = 0;
    const validatedItems: Array<{
      productId: number;
      productName: string;
      quantity: number;
      unitPrice: number;
      totalPrice: number;
      farmerId: number;
    }> = [];

    let primaryFarmerId = 1;

    for (const item of body.items) {
      const numProductId = typeof item.productId === 'number'
        ? item.productId
        : parseInt(String(item.productId).replace(/\D/g, ''), 10);

      if (!numProductId || isNaN(numProductId)) {
        await conn.rollback();
        return NextResponse.json(
          { success: false, error: `Invalid product reference for "${item.productName}".` },
          { status: 400 }
        );
      }

      const [pRows]: any = await conn.execute(
        'SELECT id, name, price, quantity, farmer_id, is_available FROM products WHERE id = ? FOR UPDATE',
        [numProductId]
      );

      if (!pRows || pRows.length === 0) {
        await conn.rollback();
        return NextResponse.json(
          { success: false, error: `Product "${item.productName}" is no longer available in the marketplace.` },
          { status: 404 }
        );
      }

      const prod = pRows[0];
      const requestedQty = Number(item.quantity);
      if (isNaN(requestedQty) || requestedQty <= 0) {
        await conn.rollback();
        return NextResponse.json(
          { success: false, error: `Invalid quantity requested for "${prod.name}".` },
          { status: 400 }
        );
      }

      if (prod.is_available !== 1 || Number(prod.quantity) <= 0) {
        await conn.rollback();
        return NextResponse.json(
          { success: false, error: `"${prod.name}" is currently out of stock or unavailable.` },
          { status: 409 }
        );
      }

      if (Number(prod.quantity) < requestedQty) {
        await conn.rollback();
        return NextResponse.json(
          {
            success: false,
            error: `Only ${Number(prod.quantity)} units of "${prod.name}" are available in stock (requested ${requestedQty}).`,
          },
          { status: 409 }
        );
      }

      const unitPrice = Number(prod.price);
      const lineTotal = unitPrice * requestedQty;
      verifiedSubtotal += lineTotal;
      primaryFarmerId = Number(prod.farmer_id);

      // Atomically decrement available inventory
      await conn.execute('UPDATE products SET quantity = quantity - ? WHERE id = ?', [
        requestedQty,
        numProductId,
      ]);

      validatedItems.push({
        productId: numProductId,
        productName: prod.name,
        quantity: requestedQty,
        unitPrice,
        totalPrice: lineTotal,
        farmerId: Number(prod.farmer_id),
      });
    }

    const deliveryFee =
      body.deliveryMethodId === 'express'
        ? 80
        : body.deliveryMethodId === 'pickup'
        ? 0
        : verifiedSubtotal > 500
        ? 0
        : 40;

    const discount = Math.max(0, Number(body.discount) || 0);
    const finalCalculatedAmount = Math.max(0, verifiedSubtotal + deliveryFee - discount);
    const orderNumber = `SAM-2026-${crypto.randomInt(100000, 999999)}`;
    const invoiceNumber = `INV-2026-${crypto.randomInt(10000, 99999)}`;
    const isCod = body.paymentMethod === 'COD';
    const isDirectUpi = body.paymentMethod === 'FARMER_DIRECT_UPI';

    // Validate Razorpay gateway BEFORE inserting order/clearing cart if online gateway payment selected
    let preCreatedGatewayOrder: Awaited<ReturnType<typeof createGatewayOrder>> | null = null;
    if (!isCod && !isDirectUpi) {
      preCreatedGatewayOrder = await createGatewayOrder({
        ...body,
        orderNumber,
        totalAmount: finalCalculatedAmount,
      });

      if (!preCreatedGatewayOrder.success) {
        await conn.rollback();
        txStarted = false;
        return NextResponse.json(
          {
            success: false,
            gateway: preCreatedGatewayOrder.gateway,
            configured: preCreatedGatewayOrder.configured,
            error: preCreatedGatewayOrder.error || 'Online payment gateway unavailable.',
          },
          { status: preCreatedGatewayOrder.configured ? 502 : 503 }
        );
      }
    }

    // Look up farmer's verified UPI/QR for FARMER_DIRECT_UPI if applicable
    let farmerPayAccount: any = null;
    if (isDirectUpi) {
      const [fpRows]: any = await conn.execute(
        'SELECT id, account_holder_name, upi_id, qr_code_url, verification_status FROM farmer_payment_accounts WHERE farmer_id = ? ORDER BY is_primary DESC, id DESC LIMIT 1',
        [primaryFarmerId]
      );
      farmerPayAccount = fpRows?.[0] || null;
      if (!farmerPayAccount || (!farmerPayAccount.upi_id && !farmerPayAccount.qr_code_url)) {
        await conn.rollback();
        txStarted = false;
        return NextResponse.json(
          {
            success: false,
            error: 'This farmer has not configured a verified UPI ID or payment QR code yet. Please choose COD or Online Payment.',
          },
          { status: 400 }
        );
      }
    }

    const orderMetadata = JSON.stringify({
      orderNumber,
      invoiceNumber,
      deliveryMethod: body.deliveryMethodId,
      deliveryAddress: body.deliveryAddress,
      buyerName: effectiveName,
      buyerPhone: effectivePhone,
      discount,
      deliveryFee,
      subtotal: verifiedSubtotal,
      paymentMethod: body.paymentMethod,
      courierPartner: 'AgroLogistics Direct',
    });

    const initialOrderStatus = isCod ? 'confirmed' : 'pending';

    // Defensive: validate resolved farmer ID before inserting into
    // payments.farmer_id (BIGINT column).
    if (
      !Number.isFinite(primaryFarmerId) ||
      !Number.isInteger(primaryFarmerId) ||
      primaryFarmerId <= 0 ||
      primaryFarmerId > Number.MAX_SAFE_INTEGER
    ) {
      await conn.rollback();
      return NextResponse.json(
        {
          success: false,
          error: 'Unable to resolve the supplying farmer for this order. Please try again.',
        },
        { status: 400 }
      );
    }

    const [orderInsert]: any = await conn.execute(
      `INSERT INTO orders (user_id, total_amount, status, idempotency_key, metadata)
       VALUES (?, ?, ?, ?, ?)`,
      [dbBuyerId, finalCalculatedAmount, initialOrderStatus, idempotencyKey, orderMetadata]
    );

    const newOrderId = orderInsert.insertId;

    for (const vItem of validatedItems) {
      await conn.execute(
        `INSERT INTO order_items (order_id, product_id, quantity, price)
         VALUES (?, ?, ?, ?)`,
        [newOrderId, vItem.productId, vItem.quantity, vItem.unitPrice]
      );
    }

    // Clear buyer's persisted cart in MySQL
    await conn.execute('DELETE FROM cart WHERE user_id = ?', [dbBuyerId]);

    // Insert deduplicated notifications for buyer and supplying farmers
    await conn.execute(
      `INSERT IGNORE INTO notifications (user_id, category, title, message, link_url, priority, dedup_key)
       VALUES (?, 'Orders', ?, ?, ?, 'HIGH', ?)`,
      [
        dbBuyerId,
        `Order Placed #${orderNumber}`,
        `Your order of ₹${finalCalculatedAmount} (${validatedItems.length} item${validatedItems.length > 1 ? 's' : ''}) has been recorded.`,
        `/buyer/orders/ord-${newOrderId}/track`,
        `order_placed_buyer_${newOrderId}`,
      ]
    );

    const uniqueFarmerIds = [...new Set(validatedItems.map((i) => i.farmerId))];
    for (const fid of uniqueFarmerIds) {
      await conn.execute(
        `INSERT IGNORE INTO notifications (user_id, category, title, message, link_url, priority, dedup_key)
         VALUES (?, 'Orders', ?, ?, ?, 'HIGH', ?)`,
        [
          fid,
          `New Buyer Order #${orderNumber}`,
          `${effectiveName} placed an order worth ₹${finalCalculatedAmount}. Review and prepare dispatch.`,
          `/farmer/orders`,
          `order_placed_farmer_${newOrderId}_${fid}`,
        ]
      );
    }

    if (isCod) {
      const transactionReference = `TXN-COD-SAM-${newOrderId}-${crypto.randomInt(1000, 9999)}`;
      const codGatewayOrderId = `cod_order_${newOrderId}_${Date.now().toString().slice(-6)}`;

      const [paymentInsert]: any = await conn.execute(
        `INSERT INTO payments
          (order_id, buyer_id, farmer_id, gateway, gateway_order_id, gateway_payment_id, amount, currency, payment_method, payment_status, transaction_id, gateway_response_reference)
         VALUES (?, ?, ?, 'cash_on_delivery', ?, 'COD_AWAITING_COLLECTION', ?, 'INR', 'COD', 'pending_cod', ?, ?)`,
        [
          newOrderId,
          dbBuyerId,
          primaryFarmerId,
          codGatewayOrderId,
          finalCalculatedAmount,
          transactionReference,
          JSON.stringify({
            status: 'PENDING_COD',
            deliveryAddress: body.deliveryAddress,
            amountPayableAtDoorstep: finalCalculatedAmount,
            createdAt: new Date().toISOString(),
          }),
        ]
      );

      const paymentId = paymentInsert.insertId;
      await conn.commit();
      txStarted = false;

      const blockchainRecord = await recordOnChainTransaction({
        orderId: newOrderId,
        paymentId,
        eventType: 'COD_ORDER_CREATED',
        transactionReference,
        buyerId: String(dbBuyerId),
        farmerId: String(primaryFarmerId),
        amount: finalCalculatedAmount,
        currency: 'INR',
        paymentMethod: 'COD',
        gatewayPaymentId: 'COD_AWAITING_COLLECTION',
        status: 'PENDING_COD',
      });

      await syncFarmerSettlementForOrder({
        orderId: newOrderId,
        payoutMethod: 'COD_COLLECTION',
        status: 'PENDING_COD_COLLECTION',
        blockchainTxHash: blockchainRecord.transactionHash || null,
      });

      return NextResponse.json({
        success: true,
        isCod: true,
        orderId: newOrderId,
        paymentId,
        orderNumber,
        amount: finalCalculatedAmount,
        currency: 'INR',
        paymentMethod: 'COD',
        paymentStatus: 'PENDING_COD',
        orderStatus: 'CONFIRMED',
        transactionReference,
        blockchainRecord: {
          txHash: blockchainRecord.transactionHash,
          recordHash: blockchainRecord.recordHash,
          blockNumber: blockchainRecord.blockNumber,
          isOnChain: blockchainRecord.isOnChain,
          contractAddress: blockchainRecord.contractAddress,
          network: blockchainRecord.blockchainNetwork,
          confirmationStatus: blockchainRecord.confirmationStatus,
          recordedAt: blockchainRecord.recordedAt,
        },
      });
    }

    if (isDirectUpi) {
      const utrRef = body.utrReference ? String(body.utrReference).trim() : null;
      const directTxRef = `TXN-DUPI-${newOrderId}-${crypto.randomInt(1000, 9999)}`;
      const [paymentInsert]: any = await conn.execute(
        `INSERT INTO payments
          (order_id, buyer_id, farmer_id, gateway, gateway_order_id, gateway_payment_id, amount, currency, payment_method, payment_status, transaction_id, gateway_response_reference)
         VALUES (?, ?, ?, 'farmer_direct_upi', ?, ?, ?, 'INR', 'FARMER_DIRECT_UPI', 'pending_verification', ?, ?)`,
        [
          newOrderId,
          dbBuyerId,
          primaryFarmerId,
          `dupi_order_${newOrderId}`,
          utrRef || 'AWAITING_UTR',
          finalCalculatedAmount,
          directTxRef,
          JSON.stringify({
            farmerUpiId: farmerPayAccount.upi_id || null,
            submittedUtr: utrRef,
            status: 'PENDING_VERIFICATION',
            note: 'Awaiting farmer/reconciliation verification before marking paid.',
          }),
        ]
      );
      const paymentId = paymentInsert.insertId;
      await conn.commit();
      txStarted = false;

      const blockchainRecord = await recordOnChainTransaction({
        orderId: newOrderId,
        paymentId,
        eventType: 'ORDER_CREATED',
        transactionReference: directTxRef,
        buyerId: String(dbBuyerId),
        farmerId: String(primaryFarmerId),
        amount: finalCalculatedAmount,
        currency: 'INR',
        paymentMethod: 'FARMER_DIRECT_UPI',
        gatewayPaymentId: utrRef || directTxRef,
        status: 'PENDING_VERIFICATION',
      });

      await syncFarmerSettlementForOrder({
        orderId: newOrderId,
        payoutMethod: 'FARMER_DIRECT_UPI',
        status: 'PENDING_DELIVERY',
        payoutReference: utrRef,
        blockchainTxHash: blockchainRecord.transactionHash || null,
      });

      const upiUri = farmerPayAccount.upi_id
        ? generateUpiPaymentUri({
            vpa: farmerPayAccount.upi_id,
            payeeName: farmerPayAccount.account_holder_name || 'Farmer',
            amount: finalCalculatedAmount,
            orderNumber,
          })
        : undefined;

      return NextResponse.json({
        success: true,
        isCod: false,
        isDirectUpi: true,
        orderId: newOrderId,
        paymentId,
        orderNumber,
        amount: finalCalculatedAmount,
        currency: 'INR',
        paymentMethod: 'FARMER_DIRECT_UPI',
        paymentStatus: 'PENDING_VERIFICATION',
        gateway: 'farmer_direct_upi',
        upiQrString: upiUri,
        farmerPaymentInfo: {
          upiId: farmerPayAccount.upi_id || null,
          qrCodeUrl: farmerPayAccount.qr_code_url || null,
          accountHolderName: farmerPayAccount.account_holder_name || null,
        },
        transactionReference: directTxRef,
        blockchainRecord: {
          txHash: blockchainRecord.transactionHash,
          recordHash: blockchainRecord.recordHash,
          blockNumber: blockchainRecord.blockNumber,
          isOnChain: blockchainRecord.isOnChain,
          contractAddress: blockchainRecord.contractAddress,
          network: blockchainRecord.blockchainNetwork,
          confirmationStatus: blockchainRecord.confirmationStatus,
          recordedAt: blockchainRecord.recordedAt,
        },
      });
    }

    // Online Payment Flow (pre-validated Razorpay order)
    const gatewayResult = preCreatedGatewayOrder!;

    const [paymentInsert]: any = await conn.execute(
      `INSERT INTO payments
        (order_id, buyer_id, farmer_id, gateway, gateway_order_id, amount, currency, payment_method, payment_status)
       VALUES (?, ?, ?, ?, ?, ?, 'INR', ?, 'pending')`,
      [
        newOrderId,
        dbBuyerId,
        primaryFarmerId,
        gatewayResult.gateway,
        gatewayResult.gatewayOrderId,
        finalCalculatedAmount,
        body.paymentMethod,
      ]
    );

    const paymentId = paymentInsert.insertId;
    await conn.commit();
    txStarted = false;

    await recordOnChainTransaction({
      orderId: newOrderId,
      paymentId,
      eventType: 'PAYMENT_INITIATED',
      transactionReference: `INIT-${gatewayResult.gatewayOrderId}`,
      buyerId: String(dbBuyerId),
      farmerId: String(primaryFarmerId),
      amount: finalCalculatedAmount,
      currency: 'INR',
      paymentMethod: body.paymentMethod,
      gatewayPaymentId: gatewayResult.gatewayOrderId,
      status: 'PAYMENT_INITIATED',
    });

    return NextResponse.json({
      success: true,
      isCod: false,
      orderId: newOrderId,
      paymentId,
      orderNumber,
      gatewayOrderId: gatewayResult.gatewayOrderId,
      amount: finalCalculatedAmount,
      currency: 'INR',
      paymentMethod: body.paymentMethod,
      gateway: gatewayResult.gateway,
      configured: gatewayResult.configured,
      keyId: gatewayResult.keyId,
    });
  } catch (err: any) {
    if (txStarted) {
      await conn.rollback();
    }
    console.error('Server error in /api/payment/create-order:', err);

    // MySQL ER_DATA_OUT_OF_RANGE (code 1264): value too large for user_id column.
    const isOutOfRange =
      err?.code === 'ER_DATA_OUT_OF_RANGE' ||
      /Out of range value for column/i.test(err?.message || '');

    return NextResponse.json(
      {
        success: false,
        error: isOutOfRange
          ? 'User ID exceeds the supported database column range. Please contact support.'
          : err.message || 'Unable to process your order at this time.',
        ...(isOutOfRange ? { code: 'USER_ID_OUT_OF_RANGE' } : {}),
      },
      { status: isOutOfRange ? 400 : 500 }
    );
  } finally {
    conn.release();
  }
}

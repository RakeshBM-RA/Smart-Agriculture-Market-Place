import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { recordOnChainTransaction } from '@/lib/blockchain/ledgerService';
import { syncFarmerSettlementForOrder } from '@/lib/payment/settlementService';
import { getSessionUserId, parsePositiveDbId, requireAuthenticatedFarmer } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

// GET /api/farmer/orders - Strictly scoped to orders containing the authenticated farmer's products
export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const authFarmer = auth.farmer;
    const pool = getDbPool();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');

    let query = `
      SELECT 
        o.id,
        o.user_id,
        o.address_id,
        o.total_amount,
        o.status,
        o.created_at,
        o.metadata,
        u.name AS buyer_name,
        u.email AS buyer_email,
        u.phone AS buyer_phone,
        a.address_line,
        a.city,
        a.district AS addr_district,
        a.state,
        a.pincode,
        pay.payment_method AS db_payment_method,
        pay.payment_status AS db_payment_status
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      LEFT JOIN addresses a ON o.address_id = a.id
      LEFT JOIN payments pay ON pay.id = (
        SELECT p2.id FROM payments p2 WHERE p2.order_id = o.id ORDER BY p2.id DESC LIMIT 1
      )
      WHERE EXISTS (
        SELECT 1 FROM order_items oi
        INNER JOIN products pr ON oi.product_id = pr.id
        WHERE oi.order_id = o.id AND pr.farmer_id = ?
      )
    `;
    const params: any[] = [authFarmer.id];

    if (status && status !== 'ALL') {
      query += ' AND o.status = ?';
      params.push(status.toLowerCase());
    }

    query += ' ORDER BY o.id DESC';

    const [rows]: any = await pool.query(query, params);
    const orderIds = rows.map((r: any) => r.id);
    const itemsMap: Record<number, any[]> = {};

    if (orderIds.length > 0) {
      const placeholders = orderIds.map(() => '?').join(',');
      const [items]: any = await pool.query(
        `SELECT oi.*, p.name AS product_name, p.category AS product_category, p.unit AS product_unit, p.image_url AS product_image, p.farmer_id
         FROM order_items oi
         INNER JOIN products p ON oi.product_id = p.id
         WHERE oi.order_id IN (${placeholders}) AND p.farmer_id = ?`,
        [...orderIds, authFarmer.id]
      );

      for (const item of items) {
        if (!itemsMap[item.order_id]) itemsMap[item.order_id] = [];
        itemsMap[item.order_id].push({
          id: item.id,
          productId: item.product_id,
          productName: item.product_name || 'Agricultural Produce',
          category: item.product_category || 'Vegetables',
          unit: item.product_unit || 'kg',
          quantity: Number(item.quantity),
          price: Number(item.price),
          imageUrl: item.product_image || null,
        });
      }
    }

    const formattedOrders = rows.map((r: any) => {
      let meta: Record<string, any> = {};
      if (r.metadata) {
        try {
          meta = typeof r.metadata === 'string' ? JSON.parse(r.metadata) : r.metadata;
        } catch {
          meta = {};
        }
      }

      const orderItems = itemsMap[r.id] || [];
      const rawPayMethod = String(r.db_payment_method || meta.paymentMethod || 'COD').toUpperCase();
      const rawPayStatus = String(r.db_payment_status || (r.status === 'delivered' ? 'paid' : 'pending')).toUpperCase();

      return {
        id: `ord-${r.id}`,
        dbId: r.id,
        orderNumber: meta.orderNumber || `SAM-2026-${1000 + r.id}`,
        buyerName: meta.buyerName || r.buyer_name || 'Registered Buyer',
        buyerPhone: meta.buyerPhone || r.buyer_phone || '',
        buyerEmail: r.buyer_email || '',
        totalAmount: Number(r.total_amount),
        status: r.status,
        createdAt: r.created_at,
        deliveryAddress: meta.deliveryAddress || {
          addressLine: r.address_line || '',
          city: r.city || '',
          district: r.addr_district || r.city || '',
          state: r.state || '',
          pincode: r.pincode || '',
        },
        paymentMethod: rawPayMethod === 'CASH_ON_DELIVERY' ? 'COD' : rawPayMethod,
        paymentStatus: rawPayStatus,
        items: orderItems,
        trackingSteps: meta.trackingSteps || [
          { title: 'Order Placed', time: r.created_at, completed: true },
          { title: 'Confirmed by Farmer', time: r.created_at, completed: r.status !== 'pending' },
          { title: 'Dispatched from Farm Gate', time: null, completed: r.status === 'shipped' || r.status === 'delivered' },
          { title: 'Delivered', time: null, completed: r.status === 'delivered' },
        ],
        courierPartner: meta.courierPartner || 'AgroLogistics Direct Farm Transit',
      };
    });

    return NextResponse.json({ success: true, count: formattedOrders.length, data: formattedOrders });
  } catch (error: any) {
    console.error('Error fetching farmer orders:', error);
    return NextResponse.json({ success: false, error: error.message || 'Database error' }, { status: 500 });
  }
}

// PATCH /api/farmer/orders
export async function PATCH(req: NextRequest) {
  const pool = getDbPool();
  const conn = await pool.getConnection();
  let txStarted = false;

  try {
    const body = await req.json();
    const rawId = body.id || body.orderId;
    const status = body.status;

    if (!rawId || !status) {
      return NextResponse.json({ success: false, error: 'Order ID and status are required.' }, { status: 400 });
    }

    const cleanId = parsePositiveDbId(rawId);
    if (!cleanId) {
      return NextResponse.json({ success: false, error: 'Invalid order ID.' }, { status: 400 });
    }
    const validStatuses = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];
    let normStatus = String(status).toLowerCase();
    if (normStatus === 'order_confirmed') normStatus = 'confirmed';
    if (normStatus === 'order_placed') normStatus = 'pending';

    if (!validStatuses.includes(normStatus)) {
      return NextResponse.json(
        { success: false, error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` },
        { status: 400 }
      );
    }

    const sessionUserId = await getSessionUserId();
    if (!sessionUserId) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    await conn.beginTransaction();
    txStarted = true;

    const [existing]: any = await conn.query(
      'SELECT id, user_id, status, metadata FROM orders WHERE id = ? FOR UPDATE',
      [cleanId]
    );
    if (!existing || existing.length === 0) {
      await conn.rollback();
      return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 });
    }

    const prevOrder = existing[0];
    const [owns]: any = await conn.query(
      `SELECT 1 FROM order_items oi
       INNER JOIN products p ON oi.product_id = p.id
       WHERE oi.order_id = ? AND p.farmer_id = ? LIMIT 1`,
      [cleanId, sessionUserId]
    );
    const [uRow]: any = await conn.query('SELECT role, email FROM users WHERE id = ? LIMIT 1', [sessionUserId]);
    const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const isAdmin =
      uRow?.[0]?.role === 'admin' ||
      (adminEmail && String(uRow?.[0]?.email || '').toLowerCase() === adminEmail);
    const isBuyerCancellingOwn = normStatus === 'cancelled' && Number(prevOrder.user_id) === sessionUserId;
    if ((!owns || owns.length === 0) && !isAdmin && !isBuyerCancellingOwn) {
      await conn.rollback();
      return NextResponse.json({ success: false, error: 'Not authorized to update this order.' }, { status: 403 });
    }

    let meta: Record<string, any> = {};
    try {
      meta = prevOrder.metadata ? (typeof prevOrder.metadata === 'string' ? JSON.parse(prevOrder.metadata) : prevOrder.metadata) : {};
    } catch {
      meta = {};
    }

    meta.orderStatus = normStatus.toUpperCase();
    const nowIso = new Date().toISOString();

    meta.trackingSteps = [
      { title: 'Order Placed', time: meta.createdAt || nowIso, completed: true },
      { title: 'Confirmed by Farmer', time: normStatus !== 'pending' ? nowIso : null, completed: normStatus !== 'pending' },
      { title: 'Dispatched from Farm Gate', time: normStatus === 'shipped' || normStatus === 'delivered' ? nowIso : null, completed: normStatus === 'shipped' || normStatus === 'delivered' },
      { title: 'Delivered', time: normStatus === 'delivered' ? nowIso : null, completed: normStatus === 'delivered' },
    ];

    // Restore stock if transitioning into 'cancelled' from a non-cancelled state
    if (normStatus === 'cancelled' && String(prevOrder.status).toLowerCase() !== 'cancelled') {
      const [items]: any = await conn.query(
        'SELECT product_id, quantity FROM order_items WHERE order_id = ?',
        [cleanId]
      );
      for (const it of items) {
        await conn.query('UPDATE products SET quantity = quantity + ? WHERE id = ?', [
          Number(it.quantity),
          it.product_id,
        ]);
      }
    }

    await conn.query('UPDATE orders SET status = ?, metadata = ? WHERE id = ?', [
      normStatus,
      JSON.stringify(meta),
      cleanId,
    ]);

    await conn.commit();
    txStarted = false;

    if (normStatus === 'shipped' || normStatus === 'delivered') {
      try {
        const [paymentRows]: any = await pool.query(
          'SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1',
          [cleanId]
        );
        const [orderRows]: any = await pool.query('SELECT * FROM orders WHERE id = ?', [cleanId]);
        const ord = orderRows?.[0];
        const pay = paymentRows?.[0];

        if (normStatus === 'shipped' && pay) {
          await recordOnChainTransaction({
            orderId: Number(cleanId),
            paymentId: pay.id,
            eventType: 'ORDER_DISPATCHED',
            transactionReference: `${pay.transaction_id || `TXN-${cleanId}`}-DISPATCHED`,
            buyerId: ord?.user_id,
            farmerId: pay.farmer_id || 1,
            amount: Number(ord?.total_amount || pay.amount),
            currency: 'INR',
            paymentMethod: pay.payment_method || 'COD',
            status: 'DISPATCHED',
          });
        }

        if (normStatus === 'delivered' && pay) {
          if ((pay.payment_method || '').toUpperCase() === 'COD' && pay.payment_status === 'pending_cod') {
            await pool.query(
              'UPDATE payments SET payment_status = "paid", updated_at = NOW() WHERE id = ?',
              [pay.id]
            );
            const codCollected = await recordOnChainTransaction({
              orderId: Number(cleanId),
              paymentId: pay.id,
              eventType: 'COD_COLLECTED',
              transactionReference: `${pay.transaction_id || `TXN-COD-${cleanId}`}-COLLECTED`,
              buyerId: ord?.user_id,
              farmerId: pay.farmer_id || 1,
              amount: Number(ord?.total_amount || pay.amount),
              currency: 'INR',
              paymentMethod: 'COD',
              gatewayPaymentId: `COD_COLLECTED_${Date.now()}`,
              status: 'PAID',
            });
            await syncFarmerSettlementForOrder({
              orderId: Number(cleanId),
              payoutMethod: 'COD_COLLECTION',
              status: 'SETTLED',
              payoutReference: codCollected.transactionReference,
              blockchainTxHash: codCollected.transactionHash || null,
            });
          } else {
            await recordOnChainTransaction({
              orderId: Number(cleanId),
              paymentId: pay.id,
              eventType: 'ORDER_DELIVERED',
              transactionReference: `${pay.transaction_id || `TXN-${cleanId}`}-DELIVERED`,
              buyerId: ord?.user_id,
              farmerId: pay.farmer_id || 1,
              amount: Number(ord?.total_amount || pay.amount),
              currency: 'INR',
              paymentMethod: pay.payment_method || 'UPI',
              status: pay.payment_status === 'paid' ? 'PAID' : 'DELIVERED',
            });
            if (pay.payment_status === 'paid') {
              await syncFarmerSettlementForOrder({
                orderId: Number(cleanId),
                payoutMethod: pay.payment_method || 'UPI',
                status: 'READY_FOR_SETTLEMENT',
              });
            }
          }
        }
      } catch (postPayErr) {
        console.warn('Could not log order dispatch/delivery audit:', postPayErr);
      }
    }

    return NextResponse.json({ success: true, message: `Order status updated to ${normStatus}.` });
  } catch (error: any) {
    if (txStarted) await conn.rollback();
    console.error('Error updating order:', error);
    return NextResponse.json({ success: false, error: error.message || 'Database error' }, { status: 500 });
  } finally {
    conn.release();
  }
}

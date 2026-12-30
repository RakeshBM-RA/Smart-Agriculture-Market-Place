import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { parsePositiveDbId, requireAdminUser } from '@/lib/auth/getFarmerUser';
import { logAdminAudit } from '@/lib/auth/adminSecurity';
import { recordOnChainTransaction } from '@/lib/blockchain/ledgerService';
import { syncFarmerSettlementForOrder } from '@/lib/payment/settlementService';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const pool = getDbPool();
    const [rows]: any = await pool.query(`
      SELECT
        o.id, o.user_id, o.total_amount, o.status, o.created_at, o.metadata,
        u.name AS buyer_name, u.phone AS buyer_phone,
        p.payment_method, p.payment_status, p.transaction_id
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      LEFT JOIN payments p ON p.id = (
        SELECT p2.id FROM payments p2 WHERE p2.order_id = o.id ORDER BY p2.id DESC LIMIT 1
      )
      ORDER BY o.id DESC
    `);

    const orderIds = rows.map((r: any) => r.id);
    const itemsMap: Record<number, any[]> = {};

    if (orderIds.length > 0) {
      const placeholders = orderIds.map(() => '?').join(',');
      const [items]: any = await pool.query(
        `SELECT oi.*, pr.name AS product_name, pr.unit AS product_unit, pr.image_url AS product_image,
                pr.farmer_id, fu.name AS farmer_name, fu.farm_name
         FROM order_items oi
         LEFT JOIN products pr ON oi.product_id = pr.id
         LEFT JOIN users fu ON pr.farmer_id = fu.id
         WHERE oi.order_id IN (${placeholders})`,
        orderIds
      );
      for (const it of items) {
        if (!itemsMap[it.order_id]) itemsMap[it.order_id] = [];
        const unitPrice = Number(it.price);
        const qty = Number(it.quantity);
        let img = '';
        if (it.product_image) {
          try {
            const parsed = JSON.parse(it.product_image);
            img = Array.isArray(parsed) ? parsed[0] || '' : String(it.product_image);
          } catch {
            img = String(it.product_image);
          }
        }
        itemsMap[it.order_id].push({
          productId: String(it.product_id),
          productName: it.product_name || 'Agricultural Produce',
          productImage: img,
          unit: it.product_unit || 'kg',
          unitPrice,
          quantity: qty,
          totalPrice: unitPrice * qty,
          farmerId: String(it.farmer_id || ''),
          farmerName: it.farm_name || it.farmer_name || 'Registered Farmer',
        });
      }
    }

    const orders = rows.map((r: any) => {
      let meta: Record<string, any> = {};
      try {
        meta = r.metadata ? (typeof r.metadata === 'string' ? JSON.parse(r.metadata) : r.metadata) : {};
      } catch {
        meta = {};
      }
      const dbSt = String(r.status || 'pending').toLowerCase();
      const orderStatus =
        dbSt === 'cancelled'
          ? 'CANCELLED'
          : dbSt === 'delivered'
          ? 'DELIVERED'
          : dbSt === 'shipped'
          ? 'SHIPPED'
          : dbSt === 'confirmed'
          ? meta.orderStatus === 'PACKED'
            ? 'PACKED'
            : 'ORDER_CONFIRMED'
          : 'ORDER_PLACED';

      const paySt = String(r.payment_status || 'PENDING').toUpperCase();
      return {
        id: `ord-${r.id}`,
        dbOrderId: r.id,
        orderNumber: meta.orderNumber || `SAM-2026-${1000 + r.id}`,
        invoiceNumber: meta.invoiceNumber || `INV-2026-${10000 + r.id}`,
        createdAt: r.created_at ? new Date(r.created_at).toISOString() : '',
        buyerId: String(r.user_id),
        buyerName: meta.buyerName || r.buyer_name || 'Registered Buyer',
        buyerPhone: meta.buyerPhone || r.buyer_phone || '',
        deliveryAddress: meta.deliveryAddress || {
          fullName: r.buyer_name || '',
          phone: r.buyer_phone || '',
          addressLine: '',
          villageOrCity: '',
          district: '',
          state: '',
          pincode: '',
        },
        deliveryMethod: {
          id: meta.deliveryMethod || 'standard',
          title: 'AgroLogistics Direct',
          description: '',
          fee: Number(meta.deliveryFee || 0),
          estimateDays: '2-3 Days',
        },
        items: itemsMap[r.id] || [],
        subtotal: Number(meta.subtotal ?? r.total_amount),
        deliveryFee: Number(meta.deliveryFee || 0),
        discount: Number(meta.discount || 0),
        tax: 0,
        totalAmount: Number(r.total_amount),
        paymentMethod: String(r.payment_method || meta.paymentMethod || 'COD').toUpperCase(),
        paymentStatus: paySt,
        orderStatus,
        courierPartner: meta.courierPartner || 'AgroLogistics Direct',
        cancellationReason: meta.cancellationReason || null,
        trackingSteps: [],
      };
    });

    return NextResponse.json({ success: true, orders });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// PATCH /api/admin/orders - Admin override of order status / cancellation with audit + blockchain event
export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const numericId = parsePositiveDbId(body.orderId);
    const nextOrderStatus = String(body.orderStatus || '').toUpperCase();
    const reason = body.reason ? String(body.reason).trim() : null;

    if (!numericId || !nextOrderStatus) {
      return NextResponse.json({ success: false, error: 'Valid orderId and orderStatus are required.' }, { status: 400 });
    }

    const dbStatus =
      nextOrderStatus === 'CANCELLED'
        ? 'cancelled'
        : nextOrderStatus === 'DELIVERED'
        ? 'delivered'
        : nextOrderStatus === 'SHIPPED' || nextOrderStatus === 'OUT_FOR_DELIVERY'
        ? 'shipped'
        : nextOrderStatus === 'ORDER_CONFIRMED' || nextOrderStatus === 'PACKED'
        ? 'confirmed'
        : 'pending';

    const pool = getDbPool();
    const [rows]: any = await pool.query('SELECT id, user_id, total_amount, status, metadata FROM orders WHERE id = ? LIMIT 1', [numericId]);
    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: 'Order not found.' }, { status: 404 });
    }
    const order = rows[0];

    let meta: Record<string, any> = {};
    try {
      meta = order.metadata ? (typeof order.metadata === 'string' ? JSON.parse(order.metadata) : order.metadata) : {};
    } catch {}
    meta.orderStatus = nextOrderStatus;
    if (reason) meta.cancellationReason = reason;

    await pool.query('UPDATE orders SET status = ?, metadata = ? WHERE id = ?', [
      dbStatus,
      JSON.stringify(meta),
      numericId,
    ]);

    const [payRows]: any = await pool.query('SELECT id, buyer_id, farmer_id, payment_method, payment_status, transaction_id FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1', [numericId]);
    const p = payRows?.[0];
    if (nextOrderStatus === 'DELIVERED' || nextOrderStatus === 'SHIPPED') {
      if (p) {
        await recordOnChainTransaction({
          orderId: numericId,
          paymentId: p.id,
          eventType: nextOrderStatus === 'DELIVERED' ? 'ORDER_DELIVERED' : 'ORDER_DISPATCHED',
          transactionReference: p.transaction_id || `ORD-${numericId}-${nextOrderStatus}`,
          buyerId: p.buyer_id || order.user_id,
          farmerId: p.farmer_id || 1,
          amount: Number(order.total_amount),
          currency: 'INR',
          paymentMethod: p.payment_method || 'COD',
          status: nextOrderStatus,
        }).catch(() => {});
      }
    }
    const payMethod = String(p?.payment_method || meta.paymentMethod || 'COD').toUpperCase();
    const isPaid = String(p?.payment_status || '').toUpperCase() === 'PAID';
    await syncFarmerSettlementForOrder({
      orderId: numericId,
      payoutMethod: payMethod,
      status:
        nextOrderStatus === 'CANCELLED'
          ? 'CANCELLED'
          : nextOrderStatus === 'DELIVERED'
          ? isPaid
            ? 'READY_FOR_SETTLEMENT'
            : 'PENDING_COD_COLLECTION'
          : 'PENDING_DELIVERY',
    }).catch(() => {});

    await logAdminAudit({
      adminUserId: auth.user.id,
      adminEmail: auth.user.email,
      action: 'ADMIN_UPDATE_ORDER_STATUS',
      targetType: 'order',
      targetId: numericId,
      details: { previousStatus: order.status, nextOrderStatus, dbStatus, reason },
      ipAddress: auth.adminContext.clientIp,
      userAgent: auth.adminContext.userAgent,
    });

    return NextResponse.json({ success: true, orderId: `ord-${numericId}`, orderStatus: nextOrderStatus });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

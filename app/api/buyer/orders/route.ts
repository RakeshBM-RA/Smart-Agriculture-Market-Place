import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { getSessionUserId } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

function mapDbOrderStatusToUi(dbStatus: string, metaStatus?: string): string {
  const s = String(dbStatus || '').toLowerCase();
  if (s === 'cancelled') return 'CANCELLED';
  if (s === 'delivered') return 'DELIVERED';
  if (s === 'shipped') return 'SHIPPED';
  if (s === 'confirmed') {
    if (metaStatus === 'PACKED') return 'PACKED';
    return 'ORDER_CONFIRMED';
  }
  return 'ORDER_PLACED';
}

function mapDbPaymentStatusToUi(dbPayStatus: string | null): 'PENDING' | 'PENDING_COD' | 'PENDING_VERIFICATION' | 'PAID' | 'FAILED' | 'REFUNDED' {
  const s = String(dbPayStatus || '').toLowerCase();
  if (s === 'paid') return 'PAID';
  if (s === 'pending_cod') return 'PENDING_COD';
  if (s === 'pending_verification') return 'PENDING_VERIFICATION';
  if (s === 'failed') return 'FAILED';
  if (s === 'refunded') return 'REFUNDED';
  return 'PENDING';
}

// GET /api/buyer/orders - STRICTLY scoped to authenticated buyer
export async function GET(req: NextRequest) {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ success: true, authenticated: false, orders: [] });
    }

    const { searchParams } = new URL(req.url);
    const statusFilter = searchParams.get('status');

    const pool = getDbPool();
    let sql = `
      SELECT
        o.id, o.user_id, o.address_id, o.total_amount, o.status, o.created_at, o.metadata,
        u.name AS buyer_name, u.phone AS buyer_phone, u.email AS buyer_email,
        a.address_line, a.city, a.district AS addr_district, a.state, a.pincode,
        p.payment_method AS db_payment_method, p.payment_status AS db_payment_status, p.transaction_id AS payment_tx_ref,
        bt.transaction_hash AS blockchain_tx_hash, bt.record_hash AS blockchain_record_hash, bt.block_number
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      LEFT JOIN addresses a ON o.address_id = a.id
      LEFT JOIN payments p ON p.id = (
        SELECT p2.id FROM payments p2 WHERE p2.order_id = o.id ORDER BY p2.id DESC LIMIT 1
      )
      LEFT JOIN blockchain_transactions bt ON bt.id = (
        SELECT bt2.id FROM blockchain_transactions bt2 WHERE bt2.order_id = o.id ORDER BY bt2.id DESC LIMIT 1
      )
      WHERE o.user_id = ?
    `;
    const params: any[] = [userId];

    if (statusFilter && statusFilter !== 'ALL') {
      sql += ' AND o.status = ?';
      params.push(statusFilter.toLowerCase());
    }

    sql += ' ORDER BY o.id DESC';

    const [rows]: any = await pool.query(sql, params);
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
      for (const item of items) {
        if (!itemsMap[item.order_id]) itemsMap[item.order_id] = [];
        const unitPrice = Number(item.price);
        const qty = Number(item.quantity);
        itemsMap[item.order_id].push({
          productId: String(item.product_id),
          productName: item.product_name || 'Agricultural Produce',
          productImage: item.product_image || '',
          unit: item.product_unit || 'kg',
          unitPrice,
          quantity: qty,
          totalPrice: unitPrice * qty,
          farmerId: String(item.farmer_id || ''),
          farmerName: item.farm_name || item.farmer_name || 'Registered Farmer',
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

      const subtotal = Number(meta.subtotal ?? r.total_amount);
      const deliveryFee = Number(meta.deliveryFee ?? 0);
      const discount = Number(meta.discount ?? 0);
      const orderItems = itemsMap[r.id] || [];
      const orderStatus = mapDbOrderStatusToUi(r.status, meta.orderStatus);
      const rawPayMethod = String(r.db_payment_method || meta.paymentMethod || 'COD').toUpperCase();
      const paymentMethod = rawPayMethod === 'CASH_ON_DELIVERY' ? 'COD' : rawPayMethod;

      const addr = meta.deliveryAddress || {
        fullName: meta.buyerName || r.buyer_name || '',
        phone: meta.buyerPhone || r.buyer_phone || '',
        addressLine: r.address_line || '',
        villageOrCity: r.city || '',
        district: r.addr_district || r.city || '',
        state: r.state || '',
        pincode: r.pincode || '',
      };

      return {
        id: `ord-${r.id}`,
        dbId: r.id,
        orderNumber: meta.orderNumber || `SAM-2026-${1000 + r.id}`,
        invoiceNumber: meta.invoiceNumber || `INV-2026-${10000 + r.id}`,
        createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
        buyerId: String(r.user_id),
        buyerName: meta.buyerName || r.buyer_name || '',
        buyerPhone: meta.buyerPhone || r.buyer_phone || '',
        deliveryAddress: addr,
        deliveryMethod: meta.deliveryMethod && typeof meta.deliveryMethod === 'object'
          ? meta.deliveryMethod
          : {
              id: meta.deliveryMethod || 'standard',
              title:
                meta.deliveryMethod === 'express'
                  ? 'Express Next-Day Delivery'
                  : meta.deliveryMethod === 'pickup'
                  ? 'Direct Farm Gate Pickup'
                  : 'Standard AgriExpress Delivery',
              description: 'Direct farm dispatch',
              fee: deliveryFee,
              estimateDays: meta.deliveryMethod === 'express' ? 'Next Day' : '2-3 Business Days',
            },
        items: orderItems,
        subtotal,
        deliveryFee,
        discount,
        tax: 0,
        totalAmount: Number(r.total_amount),
        paymentMethod,
        paymentStatus: mapDbPaymentStatusToUi(r.db_payment_status),
        orderStatus,
        courierPartner: meta.courierPartner || 'AgroLogistics Direct',
        transactionReference: r.payment_tx_ref || undefined,
        blockchainTxHash: r.blockchain_tx_hash || undefined,
        blockchainRecordHash: r.blockchain_record_hash || undefined,
        blockNumber: r.block_number ? Number(r.block_number) : undefined,
        trackingSteps: Array.isArray(meta.trackingSteps)
          ? meta.trackingSteps
          : [
              {
                title: 'Order Placed',
                description: 'Order recorded in database',
                timestamp: r.created_at ? new Date(r.created_at).toISOString() : '',
                isCompleted: true,
                isCurrent: orderStatus === 'ORDER_PLACED',
              },
              {
                title: 'Order Confirmed',
                description: 'Farmer acknowledged order',
                timestamp: '',
                isCompleted: orderStatus !== 'ORDER_PLACED' && orderStatus !== 'CANCELLED',
                isCurrent: orderStatus === 'ORDER_CONFIRMED',
              },
              {
                title: 'Shipped',
                description: 'Dispatched from farm gate',
                timestamp: '',
                isCompleted: orderStatus === 'SHIPPED' || orderStatus === 'DELIVERED',
                isCurrent: orderStatus === 'SHIPPED',
              },
              {
                title: 'Delivered',
                description: 'Delivered to buyer',
                timestamp: '',
                isCompleted: orderStatus === 'DELIVERED',
                isCurrent: orderStatus === 'DELIVERED',
              },
            ],
      };
    });

    return NextResponse.json({ success: true, authenticated: true, orders });
  } catch (err: any) {
    console.error('Error fetching buyer orders:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

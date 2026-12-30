import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireSessionUser } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit')) || 40));

    const user = auth.user;
    const role = String(user.role || '').toLowerCase();
    const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const isAdmin = role === 'admin' || (adminEmail && String(user.email || '').toLowerCase() === adminEmail);

    const pool = getDbPool();

    let sql = `
      SELECT 
        bt.id as blockchain_id,
        bt.order_id,
        bt.payment_id,
        bt.event_type,
        bt.transaction_reference,
        bt.transaction_hash,
        bt.record_hash,
        bt.blockchain_network,
        bt.contract_address,
        bt.block_number,
        bt.is_onchain,
        bt.confirmation_status,
        bt.recorded_at,
        bt.metadata as bt_metadata,
        p.amount,
        p.currency,
        p.payment_method,
        p.payment_status,
        p.gateway,
        p.buyer_id,
        p.farmer_id,
        o.status as order_status,
        o.metadata as order_metadata,
        fs.status as settlement_status,
        (SELECT GROUP_CONCAT(CONCAT(pr.name, ' (', oi.quantity, ' ', pr.unit, ')') SEPARATOR ', ')
         FROM order_items oi
         INNER JOIN products pr ON oi.product_id = pr.id
         WHERE oi.order_id = bt.order_id) as product_summary,
        u_farmer.name as farmer_name,
        u_buyer.name as buyer_name
      FROM blockchain_transactions bt
      LEFT JOIN payments p ON bt.payment_id = p.id
      LEFT JOIN orders o ON bt.order_id = o.id
      LEFT JOIN farmer_settlements fs ON fs.order_id = bt.order_id AND fs.farmer_id = p.farmer_id
      LEFT JOIN users u_farmer ON p.farmer_id = u_farmer.id
      LEFT JOIN users u_buyer ON p.buyer_id = u_buyer.id
      WHERE 1=1
    `;

    const params: any[] = [];

    if (!isAdmin) {
      if (role === 'farmer') {
        sql += ' AND p.farmer_id = ?';
        params.push(Number(user.id));
      } else {
        sql += ' AND (p.buyer_id = ? OR o.user_id = ?)';
        params.push(Number(user.id), Number(user.id));
      }
    }

    if (status && status !== 'ALL') {
      sql += ' AND (bt.confirmation_status = ? OR p.payment_status = ?)';
      params.push(status, status.toLowerCase());
    }

    sql += ' ORDER BY bt.id DESC LIMIT ?';
    params.push(limit);

    const [rows]: any = await pool.execute(sql, params);

    return NextResponse.json({
      success: true,
      count: rows.length,
      transactions: rows.map((r: any) => {
        const orderMeta = typeof r.order_metadata === 'string' ? JSON.parse(r.order_metadata || '{}') : (r.order_metadata || {});
        const isOnChain = Boolean(r.is_onchain === 1 && r.transaction_hash && Number(r.block_number) > 0);
        return {
          ...r,
          is_onchain: isOnChain ? 1 : 0,
          block_number: Number(r.block_number || 0),
          amount: Number(r.amount || 0),
          order_number: orderMeta.orderNumber || `SAM-2026-${1000 + Number(r.order_id)}`,
          buyer_reference: `BUYER-REF-${r.buyer_id || 'ANON'}`,
          farmer_reference: `FARMER-REF-${r.farmer_id || 'POOL'}`,
          block_explorer_url: isOnChain ? `https://amoy.polygonscan.com/tx/${r.transaction_hash}` : null,
          order_metadata: orderMeta,
        };
      }),
    });
  } catch (err: any) {
    console.error('Error fetching blockchain transactions:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to fetch blockchain records' },
      { status: 500 }
    );
  }
}

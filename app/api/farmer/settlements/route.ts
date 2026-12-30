import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireAuthenticatedFarmer } from '@/lib/auth/getFarmerUser';
import { recordOnChainTransaction } from '@/lib/blockchain/ledgerService';

export const runtime = 'nodejs';

// GET /api/farmer/settlements
export async function GET() {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const farmer = auth.farmer;
    const isAdmin = String(farmer.role || '').toLowerCase() === 'admin';

    const pool = getDbPool();
    const whereSql = isAdmin ? '' : 'WHERE fs.farmer_id = ?';
    const params = isAdmin ? [] : [farmer.id];

    const [rows]: any = await pool.query(
      `SELECT
         fs.*,
         o.status AS order_status,
         o.created_at AS order_date,
         o.metadata AS order_metadata,
         pay.payment_method,
         pay.payment_status,
         pay.transaction_id,
         fpa.bank_name,
         fpa.account_number_masked,
         fpa.upi_id
       FROM farmer_settlements fs
       INNER JOIN orders o ON fs.order_id = o.id
       LEFT JOIN payments pay ON pay.id = (
         SELECT p2.id FROM payments p2 WHERE p2.order_id = fs.order_id ORDER BY p2.id DESC LIMIT 1
       )
       LEFT JOIN farmer_payment_accounts fpa ON fs.bank_account_id = fpa.id
       ${whereSql}
       ORDER BY fs.id DESC`,
      params
    );

    const settlements = rows.map((r: any) => {
      let meta: Record<string, any> = {};
      try {
        meta = r.order_metadata
          ? typeof r.order_metadata === 'string'
            ? JSON.parse(r.order_metadata)
            : r.order_metadata
          : {};
      } catch {
        meta = {};
      }
      return {
        id: r.id,
        orderId: `ord-${r.order_id}`,
        dbOrderId: r.order_id,
        orderNumber: meta.orderNumber || `SAM-2026-${1000 + Number(r.order_id)}`,
        amount: Number(r.amount || 0),
        platformFee: Number(r.platform_fee || 0),
        netPayout: Number(r.net_payout || 0),
        payoutMethod: r.payout_method || r.payment_method || 'COD',
        payoutReference: r.payout_reference || r.transaction_id || null,
        status: r.status || 'PENDING_DELIVERY',
        paymentStatus: String(r.payment_status || 'pending').toUpperCase(),
        orderStatus: String(r.order_status || 'pending').toUpperCase(),
        bankAccountMasked: r.account_number_masked || null,
        bankName: r.bank_name || null,
        upiId: r.upi_id || null,
        blockchainTxHash: r.blockchain_tx_hash || null,
        settledAt: r.settled_at ? new Date(r.settled_at).toISOString() : null,
        createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
      };
    });

    const completedSettlementsTotal = settlements
      .filter((s: any) => s.status === 'SETTLED')
      .reduce((acc: number, s: any) => acc + s.netPayout, 0);

    const pendingCodCollectionsTotal = settlements
      .filter((s: any) => s.status === 'PENDING_COD_COLLECTION')
      .reduce((acc: number, s: any) => acc + s.netPayout, 0);

    const farmerPayablePendingTotal = settlements
      .filter((s: any) => s.status === 'READY_FOR_SETTLEMENT' || s.status === 'PENDING_DELIVERY')
      .reduce((acc: number, s: any) => acc + s.netPayout, 0);

    return NextResponse.json({
      success: true,
      summary: {
        completedSettlementsTotal,
        pendingCodCollectionsTotal,
        farmerPayablePendingTotal,
        platformCommissionPct: 0,
      },
      settlements,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to fetch settlements' },
      { status: 500 }
    );
  }
}

// PATCH /api/farmer/settlements - Reconcile direct UPI UTR or mark ready settlement as settled
export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const farmer = auth.farmer;
    const isAdmin = String(farmer.role || '').toLowerCase() === 'admin';

    const body = await req.json();
    const settlementId = Number(body.settlementId);
    const action = String(body.action || '').toUpperCase();
    const payoutReference = body.payoutReference ? String(body.payoutReference).trim() : null;

    if (!settlementId || !['CONFIRM_DIRECT_UPI', 'MARK_SETTLED'].includes(action)) {
      return NextResponse.json({ success: false, error: 'Invalid settlementId or action.' }, { status: 400 });
    }

    const pool = getDbPool();
    const [rows]: any = await pool.query('SELECT * FROM farmer_settlements WHERE id = ? LIMIT 1', [settlementId]);
    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: 'Settlement record not found.' }, { status: 404 });
    }
    const row = rows[0];
    if (!isAdmin && Number(row.farmer_id) !== Number(farmer.id)) {
      return NextResponse.json({ success: false, error: 'Forbidden.' }, { status: 403 });
    }

    if (action === 'CONFIRM_DIRECT_UPI') {
      await pool.query(
        "UPDATE payments SET payment_status = 'paid', updated_at = NOW() WHERE order_id = ? AND payment_method = 'FARMER_DIRECT_UPI'",
        [row.order_id]
      );
      await pool.query("UPDATE orders SET status = 'confirmed' WHERE id = ? AND status = 'pending'", [row.order_id]);
    }

    const bc = await recordOnChainTransaction({
      orderId: row.order_id,
      paymentId: row.id,
      eventType: 'SETTLEMENT_COMPLETED',
      transactionReference: `SETTLE-${row.order_id}-${row.farmer_id}`,
      farmerId: row.farmer_id,
      amount: Number(row.net_payout),
      currency: 'INR',
      paymentMethod: row.payout_method || 'BANK_TRANSFER',
      status: 'SETTLED',
    });

    await pool.query(
      `UPDATE farmer_settlements
       SET status = 'SETTLED',
           payout_reference = COALESCE(?, payout_reference),
           blockchain_tx_hash = COALESCE(NULLIF(?, ''), blockchain_tx_hash),
           settled_at = NOW(),
           updated_at = NOW()
       WHERE id = ?`,
      [payoutReference, bc.transactionHash || '', settlementId]
    );

    return NextResponse.json({
      success: true,
      message: 'Settlement reconciled and recorded.',
      blockchainRecord: bc,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Settlement update failed' }, { status: 500 });
  }
}

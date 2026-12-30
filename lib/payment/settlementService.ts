import { getDbPool } from '@/lib/db/mysql';

/**
 * Computes and upserts zero-middleman-commission direct settlement rows per farmer for an order.
 * Platform commission is 0% (₹0); farmer net payout equals exact line subtotal of their items.
 */
export async function syncFarmerSettlementForOrder(params: {
  orderId: number;
  payoutMethod: string;
  status: 'PENDING_COD_COLLECTION' | 'PENDING_DELIVERY' | 'READY_FOR_SETTLEMENT' | 'SETTLED' | 'CANCELLED';
  payoutReference?: string | null;
  blockchainTxHash?: string | null;
}) {
  const pool = getDbPool();
  const [itemRows]: any = await pool.query(
    `SELECT pr.farmer_id, SUM(oi.quantity * oi.price) AS farmer_subtotal
     FROM order_items oi
     INNER JOIN products pr ON oi.product_id = pr.id
     WHERE oi.order_id = ?
     GROUP BY pr.farmer_id`,
    [params.orderId]
  );

  for (const row of itemRows) {
    const farmerId = Number(row.farmer_id);
    const amount = Number(row.farmer_subtotal || 0);
    const platformFee = 0; // Zero middleman commission policy
    const netPayout = Math.max(0, amount - platformFee);

    const [accRows]: any = await pool.query(
      'SELECT id FROM farmer_payment_accounts WHERE farmer_id = ? ORDER BY is_primary DESC, id DESC LIMIT 1',
      [farmerId]
    );
    const bankAccountId = accRows?.[0]?.id || null;

    const [existing]: any = await pool.query(
      'SELECT id FROM farmer_settlements WHERE order_id = ? AND farmer_id = ? LIMIT 1',
      [params.orderId, farmerId]
    );

    if (existing && existing.length > 0) {
      await pool.query(
        `UPDATE farmer_settlements
         SET bank_account_id = COALESCE(?, bank_account_id),
             payout_method = ?,
             payout_reference = COALESCE(?, payout_reference),
             status = ?,
             blockchain_tx_hash = COALESCE(?, blockchain_tx_hash),
             settled_at = IF(? = 'SETTLED', NOW(), settled_at),
             updated_at = NOW()
         WHERE id = ?`,
        [
          bankAccountId,
          params.payoutMethod,
          params.payoutReference || null,
          params.status,
          params.blockchainTxHash || null,
          params.status,
          existing[0].id,
        ]
      );
    } else {
      await pool.query(
        `INSERT INTO farmer_settlements
          (order_id, farmer_id, bank_account_id, amount, platform_fee, net_payout, payout_method, payout_reference, status, blockchain_tx_hash, settled_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, IF(? = 'SETTLED', NOW(), NULL))`,
        [
          params.orderId,
          farmerId,
          bankAccountId,
          amount,
          platformFee,
          netPayout,
          params.payoutMethod,
          params.payoutReference || null,
          params.status,
          params.blockchainTxHash || null,
          params.status,
        ]
      );
    }
  }
}

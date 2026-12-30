import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireAdminUser } from '@/lib/auth/getFarmerUser';
import { verifyOnChainRecord } from '@/lib/blockchain/ledgerService';
import { logAdminAudit } from '@/lib/auth/adminSecurity';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const pool = getDbPool();

    const [rows]: any = await pool.query(`
      SELECT bt.*, p.payment_method, p.payment_status
      FROM blockchain_transactions bt
      LEFT JOIN payments p ON bt.payment_id = p.id
      ORDER BY bt.id DESC
      LIMIT 100
    `);

    const onChainSignerConfigured = Boolean(process.env.BLOCKCHAIN_SIGNER_PRIVATE_KEY);
    const rpcUrl = process.env.POLYGON_AMOY_RPC_URL || 'https://rpc-amoy.polygon.technology/';
    const contractAddress = process.env.NEXT_PUBLIC_AGRISMART_CONTRACT_ADDRESS || null;

    let rpcReachable = false;
    let latestBlock: number | null = null;
    if (req.nextUrl.searchParams.get('probeRpc') === '1') {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const r = await fetch(rpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (r.ok) {
          const j = await r.json();
          if (j?.result) {
            rpcReachable = true;
            latestBlock = parseInt(j.result, 16);
          }
        }
      } catch {}
    }

    const transactions = (rows || []).map((t: any) => ({
      ...t,
      amount: t.amount != null ? Number(t.amount) : null,
      isOnChain: t.is_onchain === 1,
    }));

    return NextResponse.json({
      success: true,
      config: {
        network: 'Polygon Amoy Testnet',
        rpcUrl,
        contractAddress,
        onChainSignerConfigured,
        rpcReachable,
        latestBlock,
      },
      stats: {
        totalRecords: transactions.length,
        onChainConfirmed: transactions.filter((t: any) => t.isOnChain).length,
        offChainAnchored: transactions.filter((t: any) => !t.isOnChain).length,
      },
      transactions,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const body = await req.json();
    const recordId = Number(body.id);
    if (!recordId) {
      return NextResponse.json({ success: false, error: 'Blockchain record id is required.' }, { status: 400 });
    }

    const pool = getDbPool();
    const [rows]: any = await pool.query('SELECT * FROM blockchain_transactions WHERE id = ? LIMIT 1', [recordId]);
    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: 'Transaction record not found.' }, { status: 404 });
    }
    const row = rows[0];
    const hashMatches = row.record_hash ? /^[a-f0-9]{64}|0x[a-f0-9]{64}$/i.test(String(row.record_hash)) : false;
    const refOrHash = String(row.transaction_hash || row.transaction_reference || row.order_id);

    let integrity: any = { isVerified: hashMatches, method: 'sha256_or_keccak_format' };
    integrity = await verifyOnChainRecord(refOrHash).catch(() => ({ isVerified: hashMatches }));

    await logAdminAudit({
      adminUserId: auth.user.id,
      adminEmail: auth.user.email,
      action: 'ADMIN_VERIFY_BLOCKCHAIN_RECORD',
      targetType: 'blockchain_transaction',
      targetId: recordId,
      details: { hashMatches, isOnChain: row.is_onchain === 1 },
      ipAddress: auth.adminContext.clientIp,
      userAgent: auth.adminContext.userAgent,
    });

    return NextResponse.json({
      success: true,
      id: recordId,
      hashFormatValid: hashMatches,
      isOnChain: row.is_onchain === 1,
      integrity,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

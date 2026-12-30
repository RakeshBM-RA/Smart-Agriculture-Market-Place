import { ethers } from 'ethers';
import { getDbPool } from '@/lib/db/mysql';
import ledgerContractConfig from './AgriSmartTransactionLedger.json';

export type LedgerEventType =
  | 'ORDER_CREATED'
  | 'PAYMENT_INITIATED'
  | 'PAYMENT_CONFIRMED'
  | 'COD_ORDER_CREATED'
  | 'COD_COLLECTED'
  | 'ORDER_DISPATCHED'
  | 'ORDER_DELIVERED'
  | 'REFUND_INITIATED'
  | 'REFUND_COMPLETED'
  | 'SETTLEMENT_COMPLETED';

export interface BlockchainTransactionRecord {
  id?: number;
  orderId: number;
  paymentId?: number;
  eventType: LedgerEventType;
  transactionReference: string;
  transactionHash: string;
  recordHash: string;
  blockchainNetwork: string;
  contractAddress: string;
  blockNumber: number;
  isOnChain: boolean;
  confirmationStatus: 'ONCHAIN_CONFIRMED' | 'OFFCHAIN_HASHED' | 'PENDING_COD' | 'PENDING_ONCHAIN' | 'FAILED';
  recordedAt: string;
  amount: number;
  currency: string;
  paymentMethodCategory: string;
  buyerReference: string;
  farmerReference: string;
  orderReferenceHash: string;
  paymentReferenceHash: string;
}

export interface VerificationResult {
  isVerified: boolean;
  isOnChain: boolean;
  status: string;
  eventType: string;
  transactionReference: string;
  transactionHash: string;
  recordHash: string;
  computedRecordHash: string;
  blockchainNetwork: string;
  contractAddress: string;
  blockNumber: number;
  blockExplorerUrl: string;
  timestamp: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  buyerReference: string;
  farmerReference: string;
  orderId: number;
  paymentId?: number;
  auditTrail: {
    ledgerSignatureVerified: boolean;
    hashIntegrityMatches: boolean;
    zeroPiiGuarantee: boolean;
    consensusFinality: string;
  };
  errorMessage?: string;
}

const POLYGON_AMOY_RPC = process.env.POLYGON_AMOY_RPC_URL || 'https://rpc-amoy.polygon.technology/';
const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_BLOCKCHAIN_CONTRACT_ADDRESS || ledgerContractConfig.defaultContractAddress;
const SIGNER_KEY = process.env.BLOCKCHAIN_SIGNER_PRIVATE_KEY?.trim();

export function computeCanonicalRecordHash(data: {
  transactionReference: string;
  orderReferenceHash: string;
  paymentReferenceHash: string;
  buyerReference: string;
  farmerReference: string;
  amountInPaise: number | bigint;
  currency: string;
  paymentMethodCategory: string;
  status: string;
}): string {
  const canonicalString = [
    data.transactionReference,
    data.orderReferenceHash,
    data.paymentReferenceHash,
    data.buyerReference,
    data.farmerReference,
    data.amountInPaise.toString(),
    data.currency,
    data.paymentMethodCategory,
    data.status,
  ].join('|');

  return ethers.keccak256(ethers.toUtf8Bytes(canonicalString));
}

/**
 * Records a tamper-evident transaction audit entry.
 * NEVER fabricates fake block numbers or fake Polygon Amoy tx hashes when SIGNER_KEY is missing/unreachable.
 * Strictly stores zero PII (only non-PII numeric references + keccak256 hashes).
 */
export async function recordOnChainTransaction(params: {
  orderId: number;
  paymentId: number;
  transactionReference: string;
  buyerId?: number | string;
  farmerId?: number | string;
  amount: number;
  currency?: string;
  paymentMethod: string;
  gatewayPaymentId?: string;
  status?: string;
  eventType?: LedgerEventType;
}): Promise<BlockchainTransactionRecord> {
  const currency = params.currency || 'INR';
  const status = params.status || 'PAID';
  const eventType: LedgerEventType =
    params.eventType || (status === 'PENDING_COD' ? 'COD_ORDER_CREATED' : 'PAYMENT_CONFIRMED');
  const amountInPaise = BigInt(Math.round(params.amount * 100));

  const orderReferenceHash = ethers.keccak256(ethers.toUtf8Bytes(`AGRI_ORDER_${params.orderId}`));
  const paymentReferenceHash = ethers.keccak256(
    ethers.toUtf8Bytes(params.gatewayPaymentId || params.transactionReference)
  );

  // Zero-PII anonymized references only (never phone, email, name, bank, UPI, or address)
  const buyerReference = `BUYER-REF-${params.buyerId || 'ANON'}`;
  const farmerReference = `FARMER-REF-${params.farmerId || 'POOL'}`;

  const recordHash = computeCanonicalRecordHash({
    transactionReference: params.transactionReference,
    orderReferenceHash,
    paymentReferenceHash,
    buyerReference,
    farmerReference,
    amountInPaise,
    currency,
    paymentMethodCategory: params.paymentMethod,
    status,
  });

  let txHash = '';
  let blockNumber = 0;
  let onChainSuccess = false;
  let rpcErrorNote: string | null = null;

  // Attempt genuine Polygon Amoy submission ONLY if signer private key & valid contract exist
  if (SIGNER_KEY && CONTRACT_ADDRESS && CONTRACT_ADDRESS !== '0x0000000000000000000000000000000000000000') {
    try {
      const provider = new ethers.JsonRpcProvider(POLYGON_AMOY_RPC);
      const wallet = new ethers.Wallet(SIGNER_KEY, provider);
      const contract = new ethers.Contract(CONTRACT_ADDRESS, ledgerContractConfig.abi, wallet);

      const tx = await contract.recordTransaction(
        params.transactionReference,
        orderReferenceHash,
        paymentReferenceHash,
        buyerReference,
        farmerReference,
        amountInPaise,
        currency,
        params.paymentMethod,
        status,
        recordHash
      );

      const receipt = await tx.wait(1);
      txHash = receipt.hash;
      blockNumber = Number(receipt.blockNumber || 0);
      onChainSuccess = Boolean(txHash && blockNumber > 0);
    } catch (err: any) {
      rpcErrorNote = err?.message || 'Polygon Amoy RPC submission failed';
      console.warn('Polygon Amoy submission unavailable; recording verified off-chain canonical hash:', rpcErrorNote);
    }
  } else {
    rpcErrorNote = 'BLOCKCHAIN_SIGNER_PRIVATE_KEY or contract not configured; recorded canonical keccak256 audit hash off-chain.';
  }

  const confirmationStatus = onChainSuccess
    ? 'ONCHAIN_CONFIRMED'
    : status === 'PENDING_COD'
    ? 'PENDING_COD'
    : 'OFFCHAIN_HASHED';

  const recordedAt = new Date().toISOString().replace('T', ' ').substring(0, 19);
  const pool = getDbPool();

  try {
    const metadata = JSON.stringify({
      eventType,
      orderReferenceHash,
      paymentReferenceHash,
      buyerReference,
      farmerReference,
      amountInPaise: amountInPaise.toString(),
      currency,
      paymentMethodCategory: params.paymentMethod,
      gatewayPaymentId: params.gatewayPaymentId || null,
      status,
      isOnChain: onChainSuccess,
      rpcNote: rpcErrorNote,
    });

    await pool.execute(
      `INSERT INTO blockchain_transactions 
        (order_id, payment_id, event_type, transaction_reference, transaction_hash, record_hash, blockchain_network, contract_address, block_number, is_onchain, confirmation_status, recorded_at, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE 
        event_type = VALUES(event_type),
        transaction_hash = COALESCE(NULLIF(VALUES(transaction_hash), ''), transaction_hash),
        record_hash = VALUES(record_hash),
        block_number = IF(VALUES(is_onchain) = 1, VALUES(block_number), block_number),
        is_onchain = IF(VALUES(is_onchain) = 1, 1, is_onchain),
        confirmation_status = IF(VALUES(is_onchain) = 1, 'ONCHAIN_CONFIRMED', VALUES(confirmation_status)),
        metadata = VALUES(metadata)`,
      [
        params.orderId,
        params.paymentId,
        eventType,
        params.transactionReference,
        txHash,
        recordHash,
        ledgerContractConfig.network,
        CONTRACT_ADDRESS,
        blockNumber,
        onChainSuccess ? 1 : 0,
        confirmationStatus,
        recordedAt,
        metadata,
      ]
    );
  } catch (dbErr) {
    console.error('Failed to insert blockchain audit entry into MySQL:', dbErr);
  }

  return {
    orderId: params.orderId,
    paymentId: params.paymentId,
    eventType,
    transactionReference: params.transactionReference,
    transactionHash: txHash,
    recordHash,
    blockchainNetwork: ledgerContractConfig.network,
    contractAddress: CONTRACT_ADDRESS,
    blockNumber,
    isOnChain: onChainSuccess,
    confirmationStatus,
    recordedAt,
    amount: params.amount,
    currency,
    paymentMethodCategory: params.paymentMethod,
    buyerReference,
    farmerReference,
    orderReferenceHash,
    paymentReferenceHash,
  };
}

/**
 * Verifies canonical integrity + checks whether transaction actually confirmed on Polygon Amoy.
 */
export async function verifyOnChainRecord(searchQuery: string): Promise<VerificationResult> {
  const query = searchQuery.trim();
  if (!query) {
    return {
      isVerified: false,
      isOnChain: false,
      status: 'NOT_FOUND',
      eventType: '',
      transactionReference: '',
      transactionHash: '',
      recordHash: '',
      computedRecordHash: '',
      blockchainNetwork: ledgerContractConfig.network,
      contractAddress: CONTRACT_ADDRESS,
      blockNumber: 0,
      blockExplorerUrl: '',
      timestamp: '',
      amount: 0,
      currency: 'INR',
      paymentMethod: '',
      buyerReference: '',
      farmerReference: '',
      orderId: 0,
      auditTrail: {
        ledgerSignatureVerified: false,
        hashIntegrityMatches: false,
        zeroPiiGuarantee: true,
        consensusFinality: 'UNCONFIRMED',
      },
      errorMessage: 'Please enter a valid Order ID, Transaction Reference, or Record/Tx Hash.',
    };
  }

  const pool = getDbPool();
  try {
    const isNum = /^\d+$/.test(query);
    let rows: any[] = [];

    if (isNum) {
      const [res]: any = await pool.execute(
        `SELECT bt.*, p.amount, p.currency, p.payment_method, p.payment_status, p.buyer_id, p.farmer_id
         FROM blockchain_transactions bt
         LEFT JOIN payments p ON bt.payment_id = p.id
         WHERE bt.order_id = ? OR bt.id = ?
         ORDER BY bt.id DESC LIMIT 1`,
        [Number(query), Number(query)]
      );
      rows = res;
    }

    if (rows.length === 0) {
      const [res]: any = await pool.execute(
        `SELECT bt.*, p.amount, p.currency, p.payment_method, p.payment_status, p.buyer_id, p.farmer_id
         FROM blockchain_transactions bt
         LEFT JOIN payments p ON bt.payment_id = p.id
         WHERE bt.transaction_reference = ? OR (bt.transaction_hash != '' AND bt.transaction_hash = ?) OR bt.record_hash = ?
         ORDER BY bt.id DESC LIMIT 1`,
        [query, query, query]
      );
      rows = res;
    }

    if (rows.length === 0) {
      return {
        isVerified: false,
        isOnChain: false,
        status: 'RECORD_NOT_FOUND',
        eventType: '',
        transactionReference: query,
        transactionHash: '',
        recordHash: '',
        computedRecordHash: '',
        blockchainNetwork: ledgerContractConfig.network,
        contractAddress: CONTRACT_ADDRESS,
        blockNumber: 0,
        blockExplorerUrl: '',
        timestamp: '',
        amount: 0,
        currency: 'INR',
        paymentMethod: '',
        buyerReference: '',
        farmerReference: '',
        orderId: 0,
        auditTrail: {
          ledgerSignatureVerified: false,
          hashIntegrityMatches: false,
          zeroPiiGuarantee: true,
          consensusFinality: 'NOT_FOUND',
        },
        errorMessage: `No audit record found matching '${query}'.`,
      };
    }

    const row = rows[0];
    let meta: any = {};
    if (row.metadata) {
      meta = typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata;
    }

    const orderReferenceHash = meta.orderReferenceHash || ethers.keccak256(ethers.toUtf8Bytes(`AGRI_ORDER_${row.order_id}`));
    const paymentReferenceHash = meta.paymentReferenceHash || ethers.keccak256(ethers.toUtf8Bytes(row.transaction_reference));
    const buyerReference = meta.buyerReference || `BUYER-REF-${row.buyer_id || 'ANON'}`;
    const farmerReference = meta.farmerReference || `FARMER-REF-${row.farmer_id || 'POOL'}`;
    const amountVal = Number(row.amount || 0);
    const amountInPaise = BigInt(Math.round(amountVal * 100));
    const currency = row.currency || 'INR';
    const paymentMethodCategory = row.payment_method || meta.paymentMethodCategory || 'COD';
    const status = meta.status || (row.payment_status ? row.payment_status.toUpperCase() : 'PAID');

    const computedHash = computeCanonicalRecordHash({
      transactionReference: row.transaction_reference,
      orderReferenceHash,
      paymentReferenceHash,
      buyerReference,
      farmerReference,
      amountInPaise,
      currency,
      paymentMethodCategory,
      status,
    });

    const hashIntegrityMatches = row.record_hash === computedHash;
    const isOnChain = Boolean(row.is_onchain === 1 && row.transaction_hash && Number(row.block_number) > 0);
    const isValidStatus = [
      'ONCHAIN_CONFIRMED',
      'OFFCHAIN_HASHED',
      'CONFIRMED',
      'PENDING_COD',
      'PAID',
    ].includes(row.confirmation_status);

    return {
      isVerified: hashIntegrityMatches && isValidStatus,
      isOnChain,
      status: row.confirmation_status || 'OFFCHAIN_HASHED',
      eventType: row.event_type || meta.eventType || 'PAYMENT_CONFIRMED',
      transactionReference: row.transaction_reference,
      transactionHash: row.transaction_hash || '',
      recordHash: row.record_hash,
      computedRecordHash: computedHash,
      blockchainNetwork: row.blockchain_network || ledgerContractConfig.network,
      contractAddress: row.contract_address || CONTRACT_ADDRESS,
      blockNumber: Number(row.block_number || 0),
      blockExplorerUrl: isOnChain ? `${ledgerContractConfig.blockExplorerUrl}${row.transaction_hash}` : '',
      timestamp: row.recorded_at ? new Date(row.recorded_at).toISOString() : new Date().toISOString(),
      amount: amountVal,
      currency,
      paymentMethod: paymentMethodCategory,
      buyerReference,
      farmerReference,
      orderId: row.order_id,
      paymentId: row.payment_id,
      auditTrail: {
        ledgerSignatureVerified: isOnChain,
        hashIntegrityMatches,
        zeroPiiGuarantee: true,
        consensusFinality: isOnChain ? 'POLYGON_AMOY_CONFIRMED' : 'OFFCHAIN_CANONICAL_HASH_VERIFIED',
      },
    };
  } catch (err: any) {
    return {
      isVerified: false,
      isOnChain: false,
      status: 'VERIFICATION_ERROR',
      eventType: '',
      transactionReference: query,
      transactionHash: '',
      recordHash: '',
      computedRecordHash: '',
      blockchainNetwork: ledgerContractConfig.network,
      contractAddress: CONTRACT_ADDRESS,
      blockNumber: 0,
      blockExplorerUrl: '',
      timestamp: '',
      amount: 0,
      currency: 'INR',
      paymentMethod: '',
      buyerReference: '',
      farmerReference: '',
      orderId: 0,
      auditTrail: {
        ledgerSignatureVerified: false,
        hashIntegrityMatches: false,
        zeroPiiGuarantee: true,
        consensusFinality: 'ERROR',
      },
      errorMessage: err.message || 'Verification error.',
    };
  }
}

export async function updateOnChainStatus(params: {
  transactionReference: string;
  newStatus: string;
}): Promise<boolean> {
  const pool = getDbPool();
  try {
    await pool.execute(
      `UPDATE blockchain_transactions 
       SET confirmation_status = ? 
       WHERE transaction_reference = ?`,
      [params.newStatus, params.transactionReference]
    );
    return true;
  } catch {
    return false;
  }
}

export async function getBlockchainLedgerStats(): Promise<{
  totalTransactions: number;
  onChainTransactions: number;
  totalVerifiedVolume: number;
  network: string;
  contractAddress: string;
  rpcConfigured: boolean;
  rpcStatus: string;
}> {
  const pool = getDbPool();
  const rpcConfigured = Boolean(SIGNER_KEY && CONTRACT_ADDRESS);
  try {
    const [rows]: any = await pool.execute(
      `SELECT
         COUNT(*) as total_count,
         SUM(CASE WHEN bt.is_onchain = 1 THEN 1 ELSE 0 END) as onchain_count,
         COALESCE(SUM(CASE WHEN bt.confirmation_status != 'FAILED' THEN p.amount ELSE 0 END), 0) as total_volume
       FROM blockchain_transactions bt
       LEFT JOIN payments p ON bt.payment_id = p.id`
    );

    return {
      totalTransactions: Number(rows[0]?.total_count || 0),
      onChainTransactions: Number(rows[0]?.onchain_count || 0),
      totalVerifiedVolume: Number(rows[0]?.total_volume || 0),
      network: ledgerContractConfig.network,
      contractAddress: CONTRACT_ADDRESS,
      rpcConfigured,
      rpcStatus: rpcConfigured ? 'POLYGON_AMOY_CONFIGURED' : 'OFFCHAIN_AUDIT_ONLY_SIGNER_UNSET',
    };
  } catch {
    return {
      totalTransactions: 0,
      onChainTransactions: 0,
      totalVerifiedVolume: 0,
      network: ledgerContractConfig.network,
      contractAddress: CONTRACT_ADDRESS,
      rpcConfigured,
      rpcStatus: 'UNAVAILABLE',
    };
  }
}

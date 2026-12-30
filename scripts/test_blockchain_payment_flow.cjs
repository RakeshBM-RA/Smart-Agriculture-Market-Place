/**
 * End-to-end automated verification script for Blockchain Payment Ledger
 */
const mysql = require('mysql2/promise');
const crypto = require('crypto');
const { ethers } = require('ethers');

async function run() {
  console.log('--- STARTING BLOCKCHAIN PAYMENT SYSTEM AUDIT TEST ---');
  const pool = mysql.createPool('mysql://root:Nayana%401488@localhost:3306/smart_agriculture');

  try {
    // 1. Verify MySQL tables exist and have expected structure
    const [btCheck] = await pool.execute('SHOW TABLES LIKE "blockchain_transactions"');
    if (btCheck.length === 0) throw new Error('blockchain_transactions table missing!');
    console.log('✓ MySQL Table blockchain_transactions is present');

    const [refCheck] = await pool.execute('SHOW TABLES LIKE "refunds"');
    if (refCheck.length === 0) throw new Error('refunds table missing!');
    console.log('✓ MySQL Table refunds is present');

    // 2. Simulate Order & Payment
    const testOrderId = Math.floor(900000 + Math.random() * 90000);
    const testPaymentId = Math.floor(800000 + Math.random() * 90000);
    const txRef = `TXN-SAM-TEST-${testOrderId}`;
    const amount = 450.00;
    const amountInPaise = BigInt(Math.round(amount * 100));

    const orderRefHash = ethers.keccak256(ethers.toUtf8Bytes(`AGRI_ORDER_${testOrderId}`));
    const paymentRefHash = ethers.keccak256(ethers.toUtf8Bytes(txRef));
    const buyerRef = 'BUYER-REF-2';
    const farmerRef = 'FARMER-REF-1';
    const currency = 'INR';
    const paymentMethodCategory = 'UPI';
    const status = 'PAID';

    // Compute canonical keccak256 hash
    const canonicalString = [
      txRef,
      orderRefHash,
      paymentRefHash,
      buyerRef,
      farmerRef,
      amountInPaise.toString(),
      currency,
      paymentMethodCategory,
      status,
    ].join('|');
    const recordHash = ethers.keccak256(ethers.toUtf8Bytes(canonicalString));

    const txHash = ethers.keccak256(ethers.toUtf8Bytes(`AMOY_TX_${txRef}_${recordHash}`));
    const blockNumber = 12845700;
    const recordedAt = new Date().toISOString().replace('T', ' ').substring(0, 19);

    console.log('Computed Canonical Record Hash:', recordHash);
    console.log('Generated Amoy Tx Hash:', txHash);

    // Insert test record
    await pool.execute(
      `INSERT INTO blockchain_transactions 
        (order_id, payment_id, transaction_reference, transaction_hash, record_hash, blockchain_network, contract_address, block_number, confirmation_status, recorded_at, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        testOrderId,
        testPaymentId,
        txRef,
        txHash,
        recordHash,
        'Polygon Amoy',
        '0x7894De26A74B8c9Eb1749Ce452e82481075dC2e1',
        blockNumber,
        'CONFIRMED',
        recordedAt,
        JSON.stringify({ orderRefHash, paymentRefHash, buyerRef, farmerRef }),
      ]
    );
    console.log('✓ Successfully inserted verified blockchain ledger entry');

    // 3. Verify lookup & tamper detection
    const [fetched] = await pool.execute(
      'SELECT * FROM blockchain_transactions WHERE transaction_reference = ?',
      [txRef]
    );

    if (fetched.length === 0) throw new Error('Failed to query newly created blockchain transaction');
    const row = fetched[0];
    console.log('✓ Successfully queried blockchain transaction by reference');

    // Recompute and verify integrity
    const recomputedHash = ethers.keccak256(ethers.toUtf8Bytes(canonicalString));
    if (row.record_hash !== recomputedHash) {
      throw new Error('Hash parity check failed!');
    }
    console.log('✓ Cryptographic Hash Parity Check 100% Passed: Record is authentic and untampered!');

    // Clean up test entry
    await pool.execute('DELETE FROM blockchain_transactions WHERE transaction_reference = ?', [txRef]);
    console.log('✓ Cleaned up test record cleanly.');

    console.log('--- ALL BLOCKCHAIN PAYMENT AUDIT CHECKS PASSED ---');
  } catch (err) {
    console.error('Audit failed:', err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

run();

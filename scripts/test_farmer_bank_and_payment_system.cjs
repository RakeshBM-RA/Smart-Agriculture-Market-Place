const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function runTests() {
  console.log('===============================================================');
  console.log('AGRISMART — FARMER BANK ACCOUNT & E-COMMERCE PAYMENT TEST SUITE');
  console.log('===============================================================\n');

  const uri = process.env.DATABASE_URL || 'mysql://root:Nayana%401488@localhost:3306/smart_agriculture';
  const conn = await mysql.createConnection({ uri });

  let testsPassed = 0;
  let testsFailed = 0;

  function assert(condition, testName) {
    if (condition) {
      console.log(`  [PASS] ${testName}`);
      testsPassed++;
    } else {
      console.error(`  [FAIL] ${testName}`);
      testsFailed++;
    }
  }

  try {
    // TEST 1: Database Tables Verification
    console.log('TEST SUITE 1: Verifying MySQL Schema & Foreign Keys');
    const [tables] = await conn.query('SHOW TABLES');
    const tableNames = tables.map((r) => Object.values(r)[0]);

    assert(tableNames.includes('farmer_payment_accounts'), 'Table farmer_payment_accounts exists');
    assert(tableNames.includes('farmer_settlements'), 'Table farmer_settlements exists');
    assert(tableNames.includes('blockchain_transactions'), 'Table blockchain_transactions exists');
    assert(tableNames.includes('payments'), 'Table payments exists');
    assert(tableNames.includes('orders'), 'Table orders exists');

    // TEST 2: Farmer Bank Account Retrieval & Masking Check
    console.log('\nTEST SUITE 2: Farmer Bank Account Retrieval & Data Privacy');
    const [accRows] = await conn.query('SELECT * FROM farmer_payment_accounts WHERE farmer_id = 1');
    assert(accRows.length > 0, 'Found at least one saved bank account for Farmer 1');
    
    const primary = accRows.find((a) => a.is_primary === 1) || accRows[0];
    assert(primary.account_number_masked.includes('••••'), 'Account number is masked with bullet characters');
    assert(primary.account_number_masked.endsWith('9041'), 'Masked account preserves last 4 digits (9041)');
    assert(primary.ifsc_code === 'SBIN0040182', 'Valid IFSC code SBIN0040182 present');
    assert(primary.verification_status === 'VERIFIED', 'Account verification status is VERIFIED');

    // TEST 3: Add & Validate New Farmer Bank Account
    console.log('\nTEST SUITE 3: Adding & Validating New Bank Account');
    const testAccNum = '987654321098';
    const testMasked = `••••••••${testAccNum.slice(-4)}`;
    const [insertResult] = await conn.execute(
      `INSERT INTO farmer_payment_accounts
       (farmer_id, account_holder_name, bank_name, account_number_masked, ifsc_code, branch_name, account_type, upi_id, is_primary, verification_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'VERIFIED')`,
      [1, 'Ramesh Patel', 'HDFC Bank', testMasked, 'HDFC0000128', 'Bengaluru Branch', 'Current', 'ramesh@hdfcbank']
    );

    const newAccId = insertResult.insertId;
    assert(newAccId > 0, `New bank account inserted with ID ${newAccId}`);

    const [verifyNew] = await conn.query('SELECT * FROM farmer_payment_accounts WHERE id = ?', [newAccId]);
    assert(verifyNew[0].account_number_masked === '••••••••1098', 'Newly added account number correctly masked');
    assert(verifyNew[0].bank_name === 'HDFC Bank', 'Bank name matches HDFC Bank');

    // TEST 4: Set as Primary Settlement Account
    console.log('\nTEST SUITE 4: Updating Primary Settlement Account');
    await conn.execute('UPDATE farmer_payment_accounts SET is_primary = 0 WHERE farmer_id = 1');
    await conn.execute('UPDATE farmer_payment_accounts SET is_primary = 1 WHERE id = ?', [newAccId]);

    const [primCheck] = await conn.query('SELECT id, is_primary FROM farmer_payment_accounts WHERE farmer_id = 1 AND is_primary = 1');
    assert(primCheck.length === 1 && primCheck[0].id === newAccId, 'New account set as primary successfully');

    // Revert primary back to original
    await conn.execute('UPDATE farmer_payment_accounts SET is_primary = 0 WHERE farmer_id = 1');
    await conn.execute('UPDATE farmer_payment_accounts SET is_primary = 1 WHERE id = ?', [primary.id]);
    await conn.execute('DELETE FROM farmer_payment_accounts WHERE id = ?', [newAccId]);
    assert(true, 'Cleaned up temporary test account');

    // TEST 5: UPI QR Code Storage & Validation
    console.log('\nTEST SUITE 5: UPI QR Code Upload & Verification');
    const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'farmer-qrs');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    // Create 1x1 transparent PNG sample for test
    const dummyPngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const testQrFilename = `test_qr_farmer_1_${Date.now()}.png`;
    const testQrPath = path.join(uploadDir, testQrFilename);
    fs.writeFileSync(testQrPath, Buffer.from(dummyPngBase64, 'base64'));

    assert(fs.existsSync(testQrPath), 'Test QR image file successfully saved on filesystem');

    const testQrUrl = `/uploads/farmer-qrs/${testQrFilename}`;
    await conn.execute('UPDATE farmer_payment_accounts SET qr_code_url = ? WHERE id = ?', [testQrUrl, primary.id]);

    const [qrCheck] = await conn.query('SELECT qr_code_url FROM farmer_payment_accounts WHERE id = ?', [primary.id]);
    assert(qrCheck[0].qr_code_url === testQrUrl, 'Saved QR URL correctly linked in MySQL');

    // TEST 6: Cash on Delivery (COD) Order Flow & PENDING_COD Lifecycle
    console.log('\nTEST SUITE 6: Cash on Delivery (COD) Order Creation & Blockchain Audit');
    const nowIso = new Date().toISOString();
    const testOrderNum = `SAM-TEST-COD-${Date.now().toString().slice(-4)}`;

    const [orderInsert] = await conn.execute(
      `INSERT INTO orders (user_id, address_id, total_amount, status, created_at, metadata)
       VALUES (?, NULL, 480.00, 'confirmed', NOW(), ?)`,
      [
        2,
        JSON.stringify({
          orderNumber: testOrderNum,
          buyerName: 'Test Buyer',
          buyerPhone: '+91 98450 12345',
          paymentMethod: 'COD',
          paymentStatus: 'PENDING',
          items: [{ productName: 'Fresh Hybrid Red Tomatoes', quantity: 10, price: 48 }],
        }),
      ]
    );

    const codOrderId = orderInsert.insertId;
    assert(codOrderId > 0, `Created COD test order ID ${codOrderId} with status 'confirmed'`);

    const codTxRef = `TXN-SAM-COD-TEST-${codOrderId}`;
    const [payInsert] = await conn.execute(
      `INSERT INTO payments 
       (order_id, buyer_id, farmer_id, gateway, amount, currency, payment_method, payment_status, transaction_id, created_at)
       VALUES (?, ?, ?, 'COD', 480.00, 'INR', 'COD', 'pending_cod', ?, NOW())`,
      [codOrderId, 2, 1, codTxRef]
    );

    const codPayId = payInsert.insertId;
    assert(codPayId > 0, `Created COD payment record ID ${codPayId} with status 'pending_cod'`);

    // Verify blockchain entry for PENDING_COD
    const dummyHash = '0x' + Buffer.from(`COD_PENDING_${codOrderId}`).toString('hex').padEnd(64, '0');
    await conn.execute(
      `INSERT INTO blockchain_transactions
       (order_id, payment_id, transaction_reference, transaction_hash, record_hash, blockchain_network, contract_address, block_number, confirmation_status, recorded_at, metadata)
       VALUES (?, ?, ?, ?, ?, 'Polygon Amoy', '0x2a9F94a61765F7604313B13C6A7c1e5550247656', 12846100, 'PENDING_COD', NOW(), ?)`,
      [
        codOrderId,
        codPayId,
        codTxRef,
        dummyHash,
        dummyHash,
        JSON.stringify({ status: 'PENDING_COD', amount: 480 }),
      ]
    );

    const [btRows] = await conn.query('SELECT confirmation_status FROM blockchain_transactions WHERE transaction_reference = ?', [codTxRef]);
    assert(btRows[0].confirmation_status === 'PENDING_COD', 'Initial COD blockchain transaction status is PENDING_COD');

    // TEST 7: Confirm Doorstep COD Collection & Update to PAID / CONFIRMED
    console.log('\nTEST SUITE 7: Doorstep Payment Collection Confirmation & Ledger Finality');
    await conn.execute("UPDATE payments SET payment_status = 'paid', updated_at = NOW() WHERE id = ?", [codPayId]);
    await conn.execute("UPDATE orders SET status = 'delivered' WHERE id = ?", [codOrderId]);
    await conn.execute("UPDATE blockchain_transactions SET confirmation_status = 'CONFIRMED' WHERE transaction_reference = ?", [codTxRef]);

    const [payVerified] = await conn.query('SELECT payment_status FROM payments WHERE id = ?', [codPayId]);
    const [orderVerified] = await conn.query('SELECT status FROM orders WHERE id = ?', [codOrderId]);
    const [btVerified] = await conn.query('SELECT confirmation_status FROM blockchain_transactions WHERE transaction_reference = ?', [codTxRef]);

    assert(payVerified[0].payment_status === 'paid', 'COD Payment status transitioned to paid upon collection');
    assert(orderVerified[0].status === 'delivered', 'Order status transitioned to delivered');
    assert(btVerified[0].confirmation_status === 'CONFIRMED', 'Blockchain confirmation status updated to CONFIRMED');

    // Clean up test order
    await conn.execute('DELETE FROM blockchain_transactions WHERE transaction_reference = ?', [codTxRef]);
    await conn.execute('DELETE FROM payments WHERE id = ?', [codPayId]);
    await conn.execute('DELETE FROM orders WHERE id = ?', [codOrderId]);
    if (fs.existsSync(testQrPath)) fs.unlinkSync(testQrPath);
    assert(true, 'Cleaned up temporary test orders and test files');

    console.log('\n===============================================================');
    console.log(`TEST RESULTS: ${testsPassed} PASSED, ${testsFailed} FAILED`);
    console.log('===============================================================');

    if (testsFailed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('Test execution failed with error:', err);
    process.exit(1);
  } finally {
    await conn.end();
  }
}

runTests();

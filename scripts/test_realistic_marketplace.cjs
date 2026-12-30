const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { spawn } = require('child_process');

const BASE_URL = 'http://127.0.0.1:3099';

function extractCookie(setCookieHeaders) {
  if (!setCookieHeaders) return '';
  const arr = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  return arr.map((c) => c.split(';')[0]).join('; ');
}

async function main() {
  const rootDir = path.join(__dirname, '..');
  const envText = fs.readFileSync(path.join(rootDir, '.env'), 'utf8');
  const match = envText.match(/DATABASE_URL=(.+)/);
  const dbUrl = match[1].trim().replace(/^['"]|['"]$/g, '');

  const conn = await mysql.createConnection(dbUrl);

  console.log('1. Verifying existing genuine MySQL records are 100% preserved...');
  const [[{ userCount }]] = await conn.query('SELECT COUNT(*) as userCount FROM users');
  const [[{ prodCount }]] = await conn.query('SELECT COUNT(*) as prodCount FROM products');
  const [[{ ordCount }]] = await conn.query('SELECT COUNT(*) as ordCount FROM orders');
  const [[{ payCount }]] = await conn.query('SELECT COUNT(*) as payCount FROM payments');
  const [[{ btxCount }]] = await conn.query('SELECT COUNT(*) as btxCount FROM blockchain_transactions');
  assert(userCount >= 9, `Expected >= 9 users, got ${userCount}`);
  assert(prodCount >= 12, `Expected >= 12 products, got ${prodCount}`);
  assert(ordCount >= 6, `Expected >= 6 orders, got ${ordCount}`);
  assert(payCount >= 6, `Expected >= 6 payments, got ${payCount}`);
  assert(btxCount >= 4, `Expected >= 4 blockchain_transactions, got ${btxCount}`);
  console.log(`   Preserved: ${userCount} users, ${prodCount} products, ${ordCount} orders, ${payCount} payments, ${btxCount} blockchain txns`);

  console.log('2. Starting Next.js test server on port 3099...');
  const server = spawn('npx.cmd', ['next', 'start', '-p', '3099', '-H', '127.0.0.1'], {
    cwd: rootDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
  });

  // Wait until server responds
  let ready = false;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE_URL}/api/farmer/products`);
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  assert(ready, 'Next.js server did not become ready on port 3099');

  let testBuyerId = null;
  let testFarmerId = null;
  let testProductId = null;
  let testOrderId = null;

  try {
    // 3. Test Products API has ZERO fake metadata and ZERO duplicates
    console.log('3. Testing GET /api/farmer/products...');
    const prodRes = await fetch(`${BASE_URL}/api/farmer/products`);
    const prodJson = await prodRes.json();
    assert(prodJson.success && Array.isArray(prodJson.data), 'Products API failed');
    const seenIds = new Set();
    for (const p of prodJson.data) {
      assert(!seenIds.has(p.id), `Duplicate product ID returned: ${p.id}`);
      seenIds.add(p.id);
      assert(p.freshnessScore === null, `Fake freshnessScore leaked on product ${p.id}`);
      assert(p.farmerName !== 'Ramesh Patel', `Fake farmerName leaked on product ${p.id}`);
      assert(
        p.harvestDate === null || /^\d{4}-\d{2}-\d{2}$/.test(p.harvestDate),
        `Invalid non-date harvestDate leaked: ${p.harvestDate}`
      );
    }
    console.log(`   Verified ${prodJson.data.length} unique DB products with zero fake metadata.`);

    // 4. Test Verified Farmers API excludes Demo Farmer from verifiedOnly=true
    console.log('4. Testing GET /api/farmers?verifiedOnly=true...');
    const farmRes = await fetch(`${BASE_URL}/api/farmers?verifiedOnly=true`);
    const farmJson = await farmRes.json();
    assert(farmJson.success, 'Farmers API failed');
    const demoInVerified = farmJson.data.find((f) => f.name === 'Demo Farmer');
    assert(!demoInVerified, 'Demo Farmer must NOT appear in verifiedOnly=true farmers');
    console.log(`   Verified farmers count: ${farmJson.data.length} (Demo Farmer safely excluded).`);

    // 5. Register a real Farmer, verify profile, list a product, test duplicate protection
    console.log('5. Testing Farmer registration, verification, and product CRUD...');
    const rand = Date.now();
    const fRegRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Verified Farmer',
        email: `farmer.${rand}@example.com`,
        phone: `99${String(rand).slice(-8)}`,
        password: 'password123',
        role: 'FARMER',
        farmName: 'Kaveri Natural Farm',
        state: 'Karnataka',
        district: 'Mandya',
        villageOrCity: 'Maddur',
        pincode: '571428',
      }),
    });
    const fRegJson = await fRegRes.json();
    assert(fRegRes.status === 201 && fRegJson.success, 'Farmer register failed: ' + JSON.stringify(fRegJson));
    testFarmerId = Number(fRegJson.user.id);
    const farmerCookie = extractCookie(fRegRes.headers.getSetCookie?.() || fRegRes.headers.get('set-cookie'));

    // Verify farmer profile
    const verifyProfRes = await fetch(`${BASE_URL}/api/auth/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: farmerCookie },
      body: JSON.stringify({
        farmName: 'Kaveri Natural Farm',
        district: 'Mandya',
        state: 'Karnataka',
        submitFarmerVerification: true,
      }),
    });
    const verifyProfJson = await verifyProfRes.json();
    assert(verifyProfJson.success && verifyProfJson.user.isVerified === true, 'Farmer verification failed');

    // Confirm verified farmer now appears in /api/farmers?verifiedOnly=true
    const farmResAfter = await fetch(`${BASE_URL}/api/farmers?verifiedOnly=true`);
    const farmJsonAfter = await farmResAfter.json();
    assert(
      farmJsonAfter.data.some((f) => Number(f.id) === testFarmerId),
      'Verified farmer did not appear in /api/farmers?verifiedOnly=true'
    );

    // Create a product with genuine harvest date
    const addProdRes = await fetch(`${BASE_URL}/api/farmer/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: farmerCookie },
      body: JSON.stringify({
        name: 'Mandya Organic Jaggery',
        category: 'Organic Products',
        price: 75,
        quantity: 10,
        unit: 'kg',
        harvestedAt: '2026-12-01',
        qualityGrade: 'A+',
        isOrganic: true,
      }),
    });
    const addProdJson = await addProdRes.json();
    assert(addProdRes.status === 201 && addProdJson.success, 'Add product failed');
    testProductId = Number(addProdJson.productId);

    // Duplicate submission protection within 60s
    const dupProdRes = await fetch(`${BASE_URL}/api/farmer/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: farmerCookie },
      body: JSON.stringify({
        name: 'Mandya Organic Jaggery',
        category: 'Organic Products',
        price: 75,
        quantity: 10,
        unit: 'kg',
      }),
    });
    const dupProdJson = await dupProdRes.json();
    assert(dupProdJson.deduplicated === true && Number(dupProdJson.productId) === testProductId, 'Product deduplication failed');
    console.log('   Verified farmer + real product CRUD + deduplication passed.');

    // 6. Register Buyer, test Buyer isolation, stock validation, oversell guard & idempotency
    console.log('6. Testing Buyer registration, order isolation, oversell guard, and stock update...');
    const bRegRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Authenticated Buyer',
        email: `buyer.${rand}@example.com`,
        phone: `98${String(rand).slice(-8)}`,
        password: 'password123',
        role: 'BUYER',
        state: 'Karnataka',
        district: 'Bengaluru Urban',
        villageOrCity: 'Bengaluru',
        pincode: '560001',
      }),
    });
    const bRegJson = await bRegRes.json();
    assert(bRegRes.status === 201 && bRegJson.success, 'Buyer register failed');
    testBuyerId = Number(bRegJson.user.id);
    const buyerCookie = extractCookie(bRegRes.headers.getSetCookie?.() || bRegRes.headers.get('set-cookie'));

    // Buyer must see 0 orders initially (never other buyers' orders!)
    const initOrdRes = await fetch(`${BASE_URL}/api/buyer/orders`, {
      headers: { Cookie: buyerCookie },
    });
    const initOrdJson = await initOrdRes.json();
    assert(initOrdJson.authenticated && initOrdJson.orders.length === 0, 'Buyer saw orders that do not belong to them!');

    // Oversell attempt (request 50 when only 10 in stock) -> must fail with 409!
    const oversellRes = await fetch(`${BASE_URL}/api/payment/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyerCookie },
      body: JSON.stringify({
        buyerName: 'Test Authenticated Buyer',
        buyerPhone: '9800000000',
        items: [{ productId: testProductId, productName: 'Mandya Organic Jaggery', quantity: 50, price: 75 }],
        subtotal: 3750,
        deliveryFee: 0,
        discount: 0,
        totalAmount: 3750,
        paymentMethod: 'COD',
        deliveryAddress: {
          fullName: 'Test Authenticated Buyer',
          phone: '9800000000',
          addressLine: '100 Main Rd',
          villageOrCity: 'Bengaluru',
          district: 'Bengaluru Urban',
          state: 'Karnataka',
          pincode: '560001',
        },
        deliveryMethodId: 'standard',
      }),
    });
    assert(oversellRes.status === 409, `Expected 409 on oversell, got ${oversellRes.status}`);

    // Valid order with idempotencyKey
    const idemKey = `test-idem-${rand}`;
    const orderPayload = {
      buyerName: 'Test Authenticated Buyer',
      buyerPhone: '9800000000',
      idempotencyKey: idemKey,
      items: [{ productId: testProductId, productName: 'Mandya Organic Jaggery', quantity: 4, price: 75 }],
      subtotal: 300,
      deliveryFee: 40,
      discount: 0,
      totalAmount: 340,
      paymentMethod: 'COD',
      deliveryAddress: {
        fullName: 'Test Authenticated Buyer',
        phone: '9800000000',
        addressLine: '100 Main Rd',
        villageOrCity: 'Bengaluru',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
        pincode: '560001',
      },
      deliveryMethodId: 'standard',
    };
    const codRes = await fetch(`${BASE_URL}/api/payment/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyerCookie },
      body: JSON.stringify(orderPayload),
    });
    const codJson = await codRes.json();
    assert(codRes.ok && codJson.success && codJson.isCod, 'Valid COD order failed: ' + JSON.stringify(codJson));
    testOrderId = Number(codJson.orderId);

    // Retry with same idempotencyKey -> must deduplicate!
    const codDupRes = await fetch(`${BASE_URL}/api/payment/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyerCookie },
      body: JSON.stringify(orderPayload),
    });
    const codDupJson = await codDupRes.json();
    assert(codDupJson.deduplicated === true && Number(codDupJson.orderId) === testOrderId, 'Idempotency deduplication failed');

    // Verify stock decreased from 10 -> 6 in MySQL!
    const [[{ quantity: remainingQty }]] = await conn.query('SELECT quantity FROM products WHERE id = ?', [testProductId]);
    assert(Number(remainingQty) === 6, `Expected remaining stock 6, got ${remainingQty}`);

    // Buyer orders API must return ONLY this 1 order
    const buyerOrdsRes = await fetch(`${BASE_URL}/api/buyer/orders`, {
      headers: { Cookie: buyerCookie },
    });
    const buyerOrdsJson = await buyerOrdsRes.json();
    assert(buyerOrdsJson.orders.length === 1 && buyerOrdsJson.orders[0].dbId === testOrderId, 'Buyer order history mismatch');

    // Farmer orders API must return ONLY orders for this farmer's product
    const farmerOrdsRes = await fetch(`${BASE_URL}/api/farmer/orders`, {
      headers: { Cookie: farmerCookie },
    });
    const farmerOrdsJson = await farmerOrdsRes.json();
    assert(farmerOrdsJson.data.length === 1 && farmerOrdsJson.data[0].dbId === testOrderId, 'Farmer order scoping mismatch');

    // Mark product unavailable and verify checkout rejects purchase
    await fetch(`${BASE_URL}/api/farmer/products`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: farmerCookie },
      body: JSON.stringify({ id: testProductId, isAvailable: false }),
    });
    const unavailRes = await fetch(`${BASE_URL}/api/payment/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyerCookie },
      body: JSON.stringify({ ...orderPayload, idempotencyKey: `${idemKey}-unavail` }),
    });
    assert(unavailRes.status === 409, `Expected 409 for unavailable product, got ${unavailRes.status}`);

    console.log('   All Buyer/Farmer isolation, oversell, stock deduction, idempotency & availability checks PASSED!');
  } finally {
    // Cleanup ONLY the temporary test rows we created in this test run
    if (testOrderId) {
      await conn.query('DELETE FROM blockchain_transactions WHERE order_id = ?', [testOrderId]);
      await conn.query('DELETE FROM payments WHERE order_id = ?', [testOrderId]);
      await conn.query('DELETE FROM order_items WHERE order_id = ?', [testOrderId]);
      await conn.query('DELETE FROM orders WHERE id = ?', [testOrderId]);
    }
    if (testProductId) {
      await conn.query('DELETE FROM products WHERE id = ?', [testProductId]);
    }
    if (testBuyerId) {
      await conn.query('DELETE FROM notifications WHERE user_id = ?', [testBuyerId]);
      await conn.query('DELETE FROM addresses WHERE user_id = ?', [testBuyerId]);
      await conn.query('DELETE FROM users WHERE id = ?', [testBuyerId]);
    }
    if (testFarmerId) {
      await conn.query('DELETE FROM notifications WHERE user_id = ?', [testFarmerId]);
      await conn.query('DELETE FROM addresses WHERE user_id = ?', [testFarmerId]);
      await conn.query('DELETE FROM users WHERE id = ?', [testFarmerId]);
    }
    await conn.end();
    try {
      spawn('taskkill', ['/pid', String(server.pid), '/f', '/t']);
    } catch {}
  }

  console.log('\nALL REALISTIC MARKETPLACE END-TO-END TESTS PASSED!');
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});

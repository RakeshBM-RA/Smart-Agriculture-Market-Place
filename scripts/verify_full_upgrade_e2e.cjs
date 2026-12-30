const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { spawn } = require('child_process');
const mysql = require('mysql2/promise');

const BASE_URL = 'http://127.0.0.1:3098';

function extractCookie(res) {
  const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  for (const c of setCookies) {
    if (c.startsWith('sam_session=')) {
      return c.split(';')[0];
    }
  }
  const raw = res.headers.get('set-cookie') || '';
  const m = raw.match(/sam_session=[^;]+/);
  return m ? m[0] : '';
}

async function main() {
  const rootDir = path.join(__dirname, '..');
  const envMatch = fs.readFileSync(path.join(rootDir, '.env'), 'utf8').match(/^DATABASE_URL=(.+)$/m);
  const dbUrl = envMatch[1].trim().replace(/^['"]|['"]$/g, '');
  const conn = await mysql.createConnection(dbUrl);

  const server = spawn('npx.cmd', ['next', 'start', '-p', '3098', '-H', '127.0.0.1'], {
    cwd: rootDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
  });

  let ready = false;
  for (let i = 0; i < 45; i++) {
    try {
      const r = await fetch(`${BASE_URL}/api/farmer/products`);
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  assert(ready, 'Next.js server did not become ready on port 3098');

  const rand = Date.now();
  const farmerEmail = `verify.farmer.${rand}@example.com`;
  const farmerPhone = `93${String(rand).slice(-8)}`;
  const buyerEmail = `verify.buyer.${rand}@example.com`;
  const buyerPhone = `92${String(rand).slice(-8)}`;

  const createdUserIds = [];
  let createdProductId = null;
  let createdOrderId = null;
  let uploadedImageUrl = null;

  try {
    console.log('1. Checking unauthenticated endpoint guards (401)...');
    for (const p of ['/api/admin/overview', '/api/admin/users', '/api/farmer/products?mine=true', '/api/farmer/buyers', '/api/farmer/settlements']) {
      const r = await fetch(`${BASE_URL}${p}`);
      assert(r.status === 401, `Expected 401 on unauthenticated ${p}, got ${r.status}`);
    }

    console.log('2. Checking expanded commodities catalog (90+ Indian items)...');
    const cRes = await fetch(`${BASE_URL}/api/market/commodities?includePrices=false`);
    const cJson = await cRes.json();
    assert(cRes.ok && cJson.count >= 90, `Expected >= 90 commodities, got ${cJson.count}`);
    const namesLower = new Set(cJson.commodities.map((c) => c.name.toLowerCase()));
    for (const reqCrop of ['tomato', 'ladies finger', 'tender coconut', 'avocado', 'foxtail millet', 'horse gram', 'arecanut', 'cashew nuts']) {
      assert(namesLower.has(reqCrop), `Missing commodity: ${reqCrop}`);
    }

    console.log('3. Checking real AGMARKNET / data.gov.in market sync & Mangaluru location resolution...');
    const mRes = await fetch(`${BASE_URL}/api/market/mandi?location=${encodeURIComponent('Mangaluru, Karnataka')}&sync=true`);
    const mJson = await mRes.json();
    assert(mRes.ok && mJson.success && mJson.data.length > 0, 'Mandi API did not return real records');
    assert(mJson.locationContext.district === 'Dakshina Kannada', 'Expected Mangaluru -> Dakshina Kannada resolution');
    const sampleM = mJson.data[0];
    assert(
      Math.abs(sampleM.modalPriceKg - Number((sampleM.modalPriceQuintal / 100).toFixed(2))) < 0.02,
      'Quintal-to-kg conversion mismatch'
    );

    console.log('4. Checking Indian IFSC live directory lookup...');
    const ifscRes = await fetch(`${BASE_URL}/api/bank/ifsc?code=SBIN0040182`);
    const ifscJson = await ifscRes.json();
    assert(ifscRes.ok && ifscJson.found && ifscJson.bank === 'State Bank of India', 'IFSC lookup failed: ' + JSON.stringify(ifscJson));

    console.log('5. Registering Farmer, uploading PNG, publishing & editing product...');
    const fReg = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Verify Real Farmer',
        role: 'FARMER',
        farmName: 'coastal Greens',
        email: farmerEmail,
        phone: farmerPhone,
        password: 'Password@123',
        state: 'Karnataka',
        district: 'Dakshina Kannada',
        villageOrCity: 'Mangaluru',
        pincode: '575001',
      }),
    });
    const fRegJson = await fReg.json();
    assert(fReg.status === 201 && fRegJson.success, 'Farmer reg failed');
    createdUserIds.push(Number(fRegJson.user.id));
    const farmerCookie = extractCookie(fReg);
    assert(farmerCookie, 'Missing farmer session cookie');

    // Language persistence check
    const langRes = await fetch(`${BASE_URL}/api/auth/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: farmerCookie },
      body: JSON.stringify({ preferredLanguage: 'kn' }),
    });
    const langJson = await langRes.json();
    assert(langRes.ok && langJson.user.preferredLanguage === 'kn', 'Preferred language did not persist');

    // Upload genuine 1x1 PNG binary
    const pngBytes = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex'
    );
    const fd = new FormData();
    fd.append('files', new Blob([pngBytes], { type: 'image/png' }), 'tomato.png');
    const upRes = await fetch(`${BASE_URL}/api/upload`, {
      method: 'POST',
      headers: { Cookie: farmerCookie },
      body: fd,
    });
    const upJson = await upRes.json();
    assert(upRes.ok && upJson.success && upJson.urls[0].startsWith('/uploads/products/'), 'Image upload failed: ' + JSON.stringify(upJson));
    uploadedImageUrl = upJson.urls[0];

    // Publish product + test duplicate guard
    const prodPayload = {
      name: 'Tomato',
      category: 'Vegetables',
      price: 42,
      quantity: 25,
      unit: 'kg',
      description: 'Fresh Mangaluru farm harvest',
      imageUrl: uploadedImageUrl,
      images: [uploadedImageUrl],
      qualityGrade: 'A+',
      isOrganic: true,
      harvestedAt: '2026-12-06',
    };
    const pCreate1 = await fetch(`${BASE_URL}/api/farmer/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: farmerCookie },
      body: JSON.stringify(prodPayload),
    });
    const pJson1 = await pCreate1.json();
    assert(pCreate1.status === 201 && pJson1.success, 'Product create failed');
    createdProductId = Number(pJson1.productId);

    const pCreateDup = await fetch(`${BASE_URL}/api/farmer/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: farmerCookie },
      body: JSON.stringify(prodPayload),
    });
    const pJsonDup = await pCreateDup.json();
    assert(pCreateDup.status === 200 && pJsonDup.deduplicated === true, 'Duplicate submission guard failed');

    // My Products scoping check
    const mineRes = await fetch(`${BASE_URL}/api/farmer/products?mine=true&includeUnavailable=true`, {
      headers: { Cookie: farmerCookie },
    });
    const mineJson = await mineRes.json();
    assert(mineRes.ok && mineJson.data.length === 1 && Number(mineJson.data[0].id) === createdProductId, 'Mine scoping failed');

    console.log('6. Adding encrypted bank settlement account for farmer...');
    const bankRes = await fetch(`${BASE_URL}/api/farmer/payment-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: farmerCookie },
      body: JSON.stringify({
        accountHolderName: 'Verify Real Farmer',
        bankName: 'State Bank of India',
        accountNumber: '123456789012',
        confirmAccountNumber: '123456789012',
        ifscCode: 'SBIN0040182',
        branchName: 'KAMAGERI',
        accountType: 'Savings',
        upiId: 'farmerverify@oksbi',
        isPrimary: true,
      }),
    });
    const bankJson = await bankRes.json();
    assert(bankRes.ok && bankJson.success && bankJson.account.verificationStatus === 'VERIFIED', 'Bank save failed');
    const [[encCheck]] = await conn.query('SELECT account_number_masked, account_number_encrypted FROM farmer_payment_accounts WHERE id = ?', [bankJson.accountId]);
    assert(encCheck.account_number_masked.endsWith('9012') && encCheck.account_number_encrypted && encCheck.account_number_encrypted.includes('.'), 'Bank encryption check failed');

    console.log('7. Registering Buyer, cart -> COD checkout -> delivery reconciliation -> settlement & buyer list...');
    const bReg = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Verify Real Buyer',
        role: 'BUYER',
        email: buyerEmail,
        phone: buyerPhone,
        password: 'Password@123',
        state: 'Karnataka',
        district: 'Dakshina Kannada',
        villageOrCity: 'Mangaluru',
        pincode: '575001',
      }),
    });
    const bRegJson = await bReg.json();
    assert(bReg.status === 201 && bRegJson.success, 'Buyer reg failed');
    createdUserIds.push(Number(bRegJson.user.id));
    const buyerCookie = extractCookie(bReg);
    assert(buyerCookie, 'Missing buyer session cookie');

    // Buyer adds to cart
    const cartAdd = await fetch(`${BASE_URL}/api/buyer/cart`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyerCookie },
      body: JSON.stringify({ productId: createdProductId, quantity: 3 }),
    });
    assert(cartAdd.ok, 'Add to cart failed');

    // Buyer places COD order
    const ordCreate = await fetch(`${BASE_URL}/api/payment/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: buyerCookie },
      body: JSON.stringify({
        buyerId: bRegJson.user.id,
        buyerName: 'Verify Real Buyer',
        buyerPhone,
        buyerEmail,
        idempotencyKey: `idem-${rand}`,
        items: [{ productId: createdProductId, productName: 'Tomato', quantity: 3, price: 42 }],
        subtotal: 126,
        deliveryFee: 40,
        discount: 0,
        totalAmount: 166,
        paymentMethod: 'COD',
        deliveryMethodId: 'standard',
        deliveryAddress: {
          fullName: 'Verify Real Buyer',
          phone: buyerPhone,
          addressLine: 'MG Road',
          villageOrCity: 'Mangaluru',
          district: 'Dakshina Kannada',
          state: 'Karnataka',
          pincode: '575001',
        },
      }),
    });
    const ordJson = await ordCreate.json();
    assert(ordCreate.ok && ordJson.isCod && ordJson.paymentStatus === 'PENDING_COD', 'COD order failed: ' + JSON.stringify(ordJson));
    createdOrderId = Number(ordJson.orderId);
    assert(ordJson.blockchainRecord.isOnChain === false && !ordJson.blockchainRecord.txHash, 'Expected honest off-chain audit record when signer key unset');

    // Verify Farmer marks order delivered -> COD transitions to PAID & Settlement transitions to SETTLED
    const deliverRes = await fetch(`${BASE_URL}/api/farmer/orders`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: farmerCookie },
      body: JSON.stringify({ orderId: createdOrderId, status: 'delivered' }),
    });
    assert(deliverRes.ok, 'Farmer delivery update failed');

    const [setRows] = await conn.query('SELECT status, net_payout FROM farmer_settlements WHERE order_id = ?', [createdOrderId]);
    assert(setRows.length === 1 && setRows[0].status === 'SETTLED' && Number(setRows[0].net_payout) === 126, 'Settlement reconciliation failed');

    const buyersRes = await fetch(`${BASE_URL}/api/farmer/buyers`, { headers: { Cookie: farmerCookie } });
    const buyersJson = await buyersRes.json();
    assert(buyersRes.ok && buyersJson.buyers.length === 1 && buyersJson.buyers[0].totalOrders === 1, 'Farmer registered buyers list failed');

    console.log('\nALL 7 FULL-STACK UPGRADE VERIFICATION SUITES PASSED!');
  } finally {
    // Cleanup ONLY synthetic test entities created during this test
    if (createdOrderId) {
      await conn.query('DELETE FROM farmer_settlements WHERE order_id = ?', [createdOrderId]);
      await conn.query('DELETE FROM blockchain_transactions WHERE order_id = ?', [createdOrderId]);
      await conn.query('DELETE FROM refunds WHERE order_id = ?', [createdOrderId]);
      await conn.query('DELETE FROM payments WHERE order_id = ?', [createdOrderId]);
      await conn.query('DELETE FROM order_items WHERE order_id = ?', [createdOrderId]);
      await conn.query('DELETE FROM orders WHERE id = ?', [createdOrderId]);
    }
    if (createdProductId) {
      await conn.query('DELETE FROM cart WHERE product_id = ?', [createdProductId]);
      await conn.query('DELETE FROM products WHERE id = ?', [createdProductId]);
    }
    if (createdUserIds.length > 0) {
      const ph = createdUserIds.map(() => '?').join(',');
      await conn.query(`DELETE FROM farmer_payment_accounts WHERE farmer_id IN (${ph})`, createdUserIds);
      await conn.query(`DELETE FROM notifications WHERE user_id IN (${ph})`, createdUserIds);
      await conn.query(`DELETE FROM addresses WHERE user_id IN (${ph})`, createdUserIds);
      await conn.query(`DELETE FROM users WHERE id IN (${ph})`, createdUserIds);
    }
    if (uploadedImageUrl) {
      const p = path.join(rootDir, 'public', uploadedImageUrl.replace(/^\//, ''));
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    await conn.end();
    try {
      spawn('taskkill', ['/pid', String(server.pid), '/f', '/t']);
    } catch {}
  }
}

main().catch((err) => {
  console.error('FULL VERIFICATION FAILED:', err);
  process.exit(1);
});

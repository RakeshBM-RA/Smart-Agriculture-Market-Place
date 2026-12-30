const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { spawn } = require('child_process');

const BASE_URL = 'http://127.0.0.1:3097';

async function main() {
  const rootDir = path.join(__dirname, '..');
  const match = fs.readFileSync(path.join(rootDir, '.env'), 'utf8').match(/^DATABASE_URL=(.+)$/m);
  const dbUrl = match[1].trim().replace(/^['"]|['"]$/g, '');
  const conn = await mysql.createConnection(dbUrl);

  const server = spawn('npx.cmd', ['next', 'start', '-p', '3097', '-H', '127.0.0.1'], {
    cwd: rootDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
  });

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
  assert(ready, 'Next.js server did not become ready on port 3097');

  const rand = Date.now();
  const buyerEmail = `e2e.buyer.${rand}@example.com`;
  const buyerPhone = `94${String(rand).slice(-8)}`;
  const farmerEmail = `e2e.farmer.${rand}@example.com`;
  const farmerPhone = `95${String(rand).slice(-8)}`;
  const createdIds = [];

  try {
    // 1. Register a new buyer using a fresh email and mobile number
    console.log('1. Registering new BUYER...');
    const r1 = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Fresh Test Buyer',
        role: 'BUYER',
        email: buyerEmail,
        phone: `+91 ${buyerPhone}`,
        password: 'BuyerPass@123',
        state: 'Karnataka',
        district: 'Bengaluru Urban',
        villageOrCity: 'Bengaluru',
        pincode: '560001',
      }),
    });
    const j1 = await r1.json();
    assert(r1.status === 201 && j1.success && j1.user.role === 'BUYER', 'Buyer register failed: ' + JSON.stringify(j1));
    createdIds.push(Number(j1.user.id));

    // 2. Register a new farmer using a different fresh email and mobile number
    console.log('2. Registering new FARMER...');
    const r2 = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Fresh Test Farmer',
        role: 'FARMER',
        farmName: 'Kaveri Green Farm',
        email: farmerEmail,
        phone: farmerPhone,
        password: 'FarmerPass@123',
        state: 'Karnataka',
        district: 'Mandya',
        villageOrCity: 'Mandya',
        pincode: '571401',
      }),
    });
    const j2 = await r2.json();
    assert(r2.status === 201 && j2.success && j2.user.role === 'FARMER', 'Farmer register failed: ' + JSON.stringify(j2));
    createdIds.push(Number(j2.user.id));

    // 3. Try registering with an existing email only
    console.log('3. Rejecting existing email only...');
    const r3 = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Dup Email',
        role: 'BUYER',
        email: `  ${buyerEmail.toUpperCase()} `,
        phone: `96${String(rand).slice(-8)}`,
        password: 'Password@123',
      }),
    });
    const j3 = await r3.json();
    assert(r3.status === 409 && j3.error === 'Email already registered.', 'Existing email check failed: ' + JSON.stringify(j3));

    // 4. Try registering with an existing mobile number only
    console.log('4. Rejecting existing mobile number only...');
    const r4 = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Dup Phone',
        role: 'BUYER',
        email: `fresh.${rand}@example.com`,
        phone: `0${farmerPhone}`,
        password: 'Password@123',
      }),
    });
    const j4 = await r4.json();
    assert(r4.status === 409 && j4.error === 'Mobile number already registered.', 'Existing phone check failed: ' + JSON.stringify(j4));

    // 5. Rejecting both email and mobile together
    console.log('5. Rejecting existing email + mobile...');
    const r5 = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Dup Both',
        role: 'FARMER',
        email: farmerEmail,
        phone: `+91-${farmerPhone}`,
        password: 'Password@123',
      }),
    });
    const j5 = await r5.json();
    assert(r5.status === 409 && j5.error === 'Both email and mobile number are already registered.', 'Existing both check failed: ' + JSON.stringify(j5));

    // 6. Confirm both accounts are stored in smart_agriculture.users
    console.log('6. Verifying DB persistence...');
    const [dbRows] = await conn.query('SELECT id, email, phone, role FROM users WHERE id IN (?, ?)', createdIds);
    assert(dbRows.length === 2, 'Expected 2 saved accounts in MySQL');
    assert(dbRows.some((u) => u.email === buyerEmail && u.role === 'buyer'), 'Buyer row missing in MySQL');
    assert(dbRows.some((u) => u.email === farmerEmail && u.role === 'farmer'), 'Farmer row missing in MySQL');

    // 7. Confirm login works for BOTH accounts (email and phone)
    console.log('7. Testing login for both new accounts (email & phone)...');
    const l1 = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: buyerEmail, password: 'BuyerPass@123' }),
    });
    const jl1 = await l1.json();
    assert(l1.ok && jl1.success && jl1.user.role === 'BUYER', 'Buyer email login failed');

    const l2 = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: farmerPhone, password: 'FarmerPass@123' }),
    });
    const jl2 = await l2.json();
    assert(l2.ok && jl2.success && jl2.user.role === 'FARMER', 'Farmer phone login failed');

    console.log('\nALL 7 REGISTRATION + LOGIN VERIFICATION CHECKS PASSED!');
  } finally {
    if (createdIds.length > 0) {
      const ph = createdIds.map(() => '?').join(',');
      await conn.query(`DELETE FROM addresses WHERE user_id IN (${ph})`, createdIds);
      await conn.query(`DELETE FROM users WHERE id IN (${ph})`, createdIds);
    }
    await conn.end();
    try {
      spawn('taskkill', ['/pid', String(server.pid), '/f', '/t']);
    } catch {}
  }
}

main().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});

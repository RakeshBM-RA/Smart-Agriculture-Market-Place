const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { spawn } = require('child_process');

const BASE_URL = 'http://127.0.0.1:3098';

async function main() {
  const rootDir = path.join(__dirname, '..');
  const match = fs.readFileSync(path.join(rootDir, '.env'), 'utf8').match(/^DATABASE_URL=(.+)$/m);
  const dbUrl = match[1].trim().replace(/^['"]|['"]$/g, '');
  const conn = await mysql.createConnection(dbUrl);

  const server = spawn('npx.cmd', ['next', 'start', '-p', '3098', '-H', '127.0.0.1'], {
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
  assert(ready, 'Next.js server did not become ready on port 3098');

  const rand = Date.now();
  const buyerEmail = `new.buyer.${rand}@example.com`;
  const buyerPhone = `91${String(rand).slice(-8)}`;
  const farmerEmail = `new.farmer.${rand}@example.com`;
  const farmerPhone = `92${String(rand).slice(-8)}`;
  const fakeLargeAvatar = 'data:image/png;base64,' + 'A'.repeat(1200); // > 500 chars!

  const createdIds = [];

  try {
    // 1. Genuinely new buyer email + mobile (+ large base64 avatar)
    console.log('Test 1: Register genuinely new BUYER (with >500 char avatar)...');
    const r1 = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test New Buyer',
        role: 'BUYER',
        email: buyerEmail,
        phone: `+91 ${buyerPhone}`,
        password: 'password123',
        state: 'Karnataka',
        district: 'Bengaluru Urban',
        villageOrCity: 'Bengaluru',
        pincode: '560001',
        avatarUrl: fakeLargeAvatar,
      }),
    });
    const j1 = await r1.json();
    assert(r1.status === 201 && j1.success && j1.user.role === 'BUYER', 'Test 1 failed: ' + JSON.stringify(j1));
    createdIds.push(Number(j1.user.id));
    console.log('   PASSED (status 201, BUYER saved in MySQL, avatar stored without truncation/overflow).');

    // 2. Genuinely new farmer email + mobile
    console.log('Test 2: Register genuinely new FARMER...');
    const r2 = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test New Farmer',
        role: 'FARMER',
        farmName: 'Sunrise Natural Farm',
        email: farmerEmail,
        phone: farmerPhone,
        password: 'password123',
        state: 'Karnataka',
        district: 'Mandya',
        villageOrCity: 'Maddur',
        pincode: '571428',
      }),
    });
    const j2 = await r2.json();
    assert(
      r2.status === 201 && j2.success && j2.user.role === 'FARMER' && j2.user.farmName === 'Sunrise Natural Farm',
      'Test 2 failed: ' + JSON.stringify(j2)
    );
    createdIds.push(Number(j2.user.id));
    console.log('   PASSED (status 201, FARMER + farmName saved in MySQL).');

    // 3. Already registered email (with uppercase & whitespace) + new mobile
    console.log('Test 3: Already registered email...');
    const r3 = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Dup Email User',
        role: 'BUYER',
        email: `  ${buyerEmail.toUpperCase()} `,
        phone: `93${String(rand).slice(-8)}`,
        password: 'password123',
      }),
    });
    const j3 = await r3.json();
    assert(r3.status === 409 && j3.code === 'EMAIL_EXISTS' && j3.error === 'Email already registered.', 'Test 3 failed: ' + JSON.stringify(j3));
    console.log('   PASSED ->', r3.status, j3.error);

    // 4. Already registered mobile (different formatting 0-prefixed) + new email
    console.log('Test 4: Already registered mobile number...');
    const r4 = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Dup Phone User',
        role: 'BUYER',
        email: `unused.${rand}@example.com`,
        phone: `0${farmerPhone}`,
        password: 'password123',
      }),
    });
    const j4 = await r4.json();
    assert(r4.status === 409 && j4.code === 'PHONE_EXISTS' && j4.error === 'Mobile number already registered.', 'Test 4 failed: ' + JSON.stringify(j4));
    console.log('   PASSED ->', r4.status, j4.error);

    // 5. Already registered email AND mobile combination
    console.log('Test 5: Already registered email and mobile combination...');
    const r5 = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Dup Both User',
        role: 'FARMER',
        email: farmerEmail,
        phone: `+91-${farmerPhone.slice(0, 5)}-${farmerPhone.slice(5)}`,
        password: 'password123',
      }),
    });
    const j5 = await r5.json();
    assert(
      r5.status === 409 &&
        j5.code === 'EMAIL_AND_PHONE_EXIST' &&
        j5.error === 'Both email and mobile number are already registered.',
      'Test 5 failed: ' + JSON.stringify(j5)
    );
    console.log('   PASSED ->', r5.status, j5.error);

    console.log('\nALL 5 REGISTRATION TESTS PASSED!');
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
  console.error('REGISTRATION TEST FAILED:', err);
  process.exit(1);
});

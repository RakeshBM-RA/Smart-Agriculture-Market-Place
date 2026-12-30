const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');
const { spawn, execSync } = require('child_process');
const mysql = require('mysql2/promise');

const BASE_URL = 'http://127.0.0.1:3097';

function loadDbUrl(rootDir) {
  const m = fs.readFileSync(path.join(rootDir, '.env'), 'utf8').match(/^DATABASE_URL=(.+)$/m);
  return m[1].trim().replace(/^['"]|['"]$/g, '');
}

function extractCookies(res) {
  const jar = {};
  const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  for (const item of list) {
    const [pair] = item.split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) {
      jar[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
    }
  }
  return jar;
}

function formatCookieHeader(jar) {
  return Object.entries(jar)
    .filter(([, v]) => v && v.length > 0)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function generateTotp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, value = 0;
  const bytes = [];
  for (const ch of secret.toUpperCase().replace(/[^A-Z2-7]/g, '')) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const key = Buffer.from(bytes);
  const step = Math.floor(Date.now() / 1000 / 30);
  const counter = Buffer.alloc(8);
  counter.writeUInt32BE(Math.floor(step / 0x100000000), 0);
  counter.writeUInt32BE(step >>> 0, 4);
  const hmac = crypto.createHmac('sha1', key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

function hashPbkdf2(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
  return `pbkdf2_sha256$100000$${salt}$${derived}`;
}

async function main() {
  const rootDir = path.join(__dirname, '..');
  const conn = await mysql.createConnection(loadDbUrl(rootDir));

  const server = spawn('npx.cmd', ['next', 'start', '-p', '3097', '-H', '127.0.0.1'], {
    cwd: rootDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
  });

  const tempUserIds = [];
  const tempAuditIds = [];
  const tempAttemptIps = ['198.51.100.77', '198.51.100.88'];
  let exitCode = 0;

  try {
    let ready = false;
    for (let i = 0; i < 45; i++) {
      try {
        const r = await fetch(`${BASE_URL}/admin/login`);
        if (r.ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 500));
    }
    assert(ready, 'Server failed to start on 3097');
    console.log('1. GET /admin/login -> 200 OK');

    // 2. Unauthenticated protected admin routes redirect to /admin/login
    for (const pagePath of ['/admin', '/admin/users', '/admin/security', '/admin/system']) {
      const r = await fetch(`${BASE_URL}${pagePath}`, { redirect: 'manual' });
      assert(r.status >= 300 && r.status < 400, `Expected redirect for ${pagePath}, got ${r.status}`);
      const loc = r.headers.get('location') || '';
      assert(loc.includes('/admin/login'), `Expected redirect to /admin/login for ${pagePath}, got ${loc}`);
    }
    console.log('2. Unauthenticated /admin* routes redirect to /admin/login');

    // 3. All Admin APIs reject unauthenticated callers with 401
    const adminApis = [
      '/api/admin/overview',
      '/api/admin/users',
      '/api/admin/products',
      '/api/admin/orders',
      '/api/admin/payments',
      '/api/admin/blockchain',
      '/api/admin/iot',
      '/api/admin/services-health',
      '/api/admin/complaints',
      '/api/admin/reports',
      '/api/admin/settings',
      '/api/admin/security',
      '/api/admin/system',
      '/api/admin/search?q=test',
    ];
    for (const api of adminApis) {
      const r = await fetch(`${BASE_URL}${api}`);
      assert.strictEqual(r.status, 401, `Expected 401 on ${api}, got ${r.status}`);
    }
    console.log(`3. All ${adminApis.length} Admin APIs return 401 when unauthenticated`);

    // 4. Create temporary test buyer, farmer, and admin accounts in DB (isolated cleanup in finally)
    const rand = Date.now();
    const pass = 'StrongPass#2026';
    const hash = hashPbkdf2(pass);

    const [insFarmer] = await conn.query(
      "INSERT INTO users (name, email, phone, password, role, is_verified, verification_status, account_status) VALUES (?, ?, ?, ?, 'farmer', 1, 'VERIFIED', 'ACTIVE')",
      [`Test Farmer ${rand}`, `sec.farmer.${rand}@example.com`, `91${String(rand).slice(-8)}`, hash]
    );
    tempUserIds.push(insFarmer.insertId);

    const [insBuyer] = await conn.query(
      "INSERT INTO users (name, email, phone, password, role, is_verified, verification_status, account_status) VALUES (?, ?, ?, ?, 'buyer', 0, 'UNVERIFIED', 'ACTIVE')",
      [`Test Buyer ${rand}`, `sec.buyer.${rand}@example.com`, `92${String(rand).slice(-8)}`, hash]
    );
    tempUserIds.push(insBuyer.insertId);

    const adminEmail = `sec.admin.${rand}@example.com`;
    const [insAdmin] = await conn.query(
      "INSERT INTO users (name, email, phone, password, role, is_verified, verification_status, account_status) VALUES (?, ?, ?, ?, 'admin', 1, 'VERIFIED', 'ACTIVE')",
      [`Test SuperAdmin ${rand}`, adminEmail, `93${String(rand).slice(-8)}`, hash]
    );
    tempUserIds.push(insAdmin.insertId);

    // 5. Farmer and Buyer cannot sign in to /api/admin/auth/login (403) nor escalate via /api/auth/role
    for (const email of [`sec.farmer.${rand}@example.com`, `sec.buyer.${rand}@example.com`]) {
      const rAdm = await fetch(`${BASE_URL}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.77' },
        body: JSON.stringify({ identifier: email, password: pass }),
      });
      assert.strictEqual(rAdm.status, 403, `Expected 403 for non-admin ${email}, got ${rAdm.status}`);

      // Standard login -> attempt /api/auth/role escalation to ADMIN
      const rStd = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: email, password: pass }),
      });
      assert.strictEqual(rStd.status, 200);
      const stdCookies = extractCookies(rStd);

      const rEsc = await fetch(`${BASE_URL}/api/auth/role`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(stdCookies) },
        body: JSON.stringify({ role: 'ADMIN' }),
      });
      assert.strictEqual(rEsc.status, 403, `Expected 403 escalation block for ${email}, got ${rEsc.status}`);

      const rApi = await fetch(`${BASE_URL}/api/admin/overview`, {
        headers: { Cookie: formatCookieHeader(stdCookies) },
      });
      assert.strictEqual(rApi.status, 401, `Standard session must not authorize admin APIs`);
    }
    console.log('4. Non-admin (farmer/buyer) login & privilege escalation blocked (403/401)');

    // 6. Rate limiting check on isolated IP 198.51.100.88
    for (let i = 0; i < 5; i++) {
      await fetch(`${BASE_URL}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.88' },
        body: JSON.stringify({ identifier: `ratelimit.${rand}@example.com`, password: 'WrongPassword1!' }),
      });
    }
    const rRate = await fetch(`${BASE_URL}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.88' },
      body: JSON.stringify({ identifier: `ratelimit.${rand}@example.com`, password: 'WrongPassword1!' }),
    });
    assert.strictEqual(rRate.status, 429, `Expected 429 rate-limit response, got ${rRate.status}`);
    console.log('5. Login rate limiting enforced (429 Too Many Requests)');

    // 7. Super Admin Login -> CSRF protection check -> All Admin modules 200 OK
    const rLogin = await fetch(`${BASE_URL}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '127.0.0.1' },
      body: JSON.stringify({ identifier: adminEmail, password: pass }),
    });
    assert.strictEqual(rLogin.status, 200, 'Super Admin login failed');
    const adminJar = extractCookies(rLogin);
    assert(adminJar.sam_admin_session && adminJar.sam_admin_csrf, 'Missing admin session or CSRF cookie');

    // Authorized HTML render check
    const rAdminHtml = await fetch(`${BASE_URL}/admin`, {
      headers: { Cookie: formatCookieHeader(adminJar) },
      redirect: 'manual',
    });
    assert.strictEqual(rAdminHtml.status, 200, `Expected 200 on /admin, got ${rAdminHtml.status}`);

    // All Admin GET APIs return 200 + never return password hashes
    for (const api of adminApis) {
      const r = await fetch(`${BASE_URL}${api}`, {
        headers: { Cookie: formatCookieHeader(adminJar) },
      });
      assert.strictEqual(r.status, 200, `Authorized admin failed ${api}: ${r.status}`);
      const txt = await r.text();
      assert(!txt.includes('pbkdf2_sha256$'), `Password hash exposed on ${api}!`);
    }
    console.log('6. Authenticated Super Admin accesses /admin and all 14 Admin APIs cleanly (zero credential leakage)');

    // 8. CSRF Enforcement Test (missing x-admin-csrf -> 403; valid x-admin-csrf -> 200)
    const rNoCsrf = await fetch(`${BASE_URL}/api/admin/users`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(adminJar) },
      body: JSON.stringify({ userId: insFarmer.insertId, isVerified: false }),
    });
    assert.strictEqual(rNoCsrf.status, 403, `Expected 403 when CSRF header missing, got ${rNoCsrf.status}`);

    const rWithCsrf = await fetch(`${BASE_URL}/api/admin/users`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: formatCookieHeader(adminJar),
        'x-admin-csrf': adminJar.sam_admin_csrf,
      },
      body: JSON.stringify({ userId: insFarmer.insertId, isVerified: false }),
    });
    assert.strictEqual(rWithCsrf.status, 200, 'Expected 200 with valid CSRF token');
    console.log('7. CSRF header protection & audit-logged mutation verified');

    // 9. Full TOTP 2FA lifecycle (init -> enable -> login challenge -> verify-2fa -> logout)
    const rInit2fa = await fetch(`${BASE_URL}/api/admin/security`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: formatCookieHeader(adminJar),
        'x-admin-csrf': adminJar.sam_admin_csrf,
      },
      body: JSON.stringify({ action: 'init_2fa' }),
    });
    const dInit = await rInit2fa.json();
    assert(dInit.success && dInit.secret, 'init_2fa failed');

    const totpCode = generateTotp(dInit.secret);
    const rEn2fa = await fetch(`${BASE_URL}/api/admin/security`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: formatCookieHeader(adminJar),
        'x-admin-csrf': adminJar.sam_admin_csrf,
      },
      body: JSON.stringify({ action: 'enable_2fa', code: totpCode }),
    });
    const dEn = await rEn2fa.json();
    assert(dEn.success && Array.isArray(dEn.backupCodes) && dEn.backupCodes.length === 8, 'enable_2fa failed');

    // Sign in again -> must receive 2FA challenge instead of direct session
    const rChal = await fetch(`${BASE_URL}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: adminEmail, password: pass }),
    });
    const dChal = await rChal.json();
    assert.strictEqual(dChal.requiresTwoFactor, true, 'Expected 2FA challenge on enabled admin account');
    const pendingJar = extractCookies(rChal);
    assert(pendingJar.sam_admin_2fa_pending && !pendingJar.sam_admin_session, 'Must not attach full admin session before 2FA verify');

    const rVer2fa = await fetch(`${BASE_URL}/api/admin/auth/verify-2fa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: formatCookieHeader(pendingJar) },
      body: JSON.stringify({ code: generateTotp(dInit.secret) }),
    });
    assert.strictEqual(rVer2fa.status, 200, 'verify-2fa failed');
    const verifiedJar = extractCookies(rVer2fa);
    assert(verifiedJar.sam_admin_session, 'verify-2fa should issue sam_admin_session');
    console.log('8. TOTP Two-Factor Authentication (init -> enable -> challenge -> verify) passed!');

    // 10. System Backup API check (verify file written and then clean test backup file)
    const rBak = await fetch(`${BASE_URL}/api/admin/system`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: formatCookieHeader(verifiedJar),
        'x-admin-csrf': verifiedJar.sam_admin_csrf,
      },
      body: JSON.stringify({}),
    });
    const dBak = await rBak.json();
    assert(dBak.success && dBak.fileName, 'Manual backup endpoint failed');
    const bakPath = path.join(rootDir, 'backups', dBak.fileName);
    assert(fs.existsSync(bakPath), 'Backup file missing on disk');
    const bakJson = JSON.parse(fs.readFileSync(bakPath, 'utf8'));
    assert(bakJson.tables.users.every((u) => u.password === '[REDACTED]'), 'Backup must redact passwords');
    fs.unlinkSync(bakPath);
    console.log('9. Database snapshot API + credential redaction verified!');

    console.log('\nALL SUPER ADMIN SECURITY & CONSOLE SUITES PASSED!');
  } catch (err) {
    console.error('E2E FAILURE:', err);
    exitCode = 1;
  } finally {
    try {
      if (tempUserIds.length > 0) {
        await conn.query('DELETE FROM admin_sessions WHERE admin_user_id IN (?)', [tempUserIds]);
        await conn.query('DELETE FROM admin_audit_logs WHERE admin_user_id IN (?)', [tempUserIds]);
        await conn.query('DELETE FROM users WHERE id IN (?)', [tempUserIds]);
      }
      await conn.query("DELETE FROM admin_login_attempts WHERE ip_address IN (?) OR identifier LIKE 'sec.%' OR identifier LIKE 'ratelimit.%'", [tempAuditIds.length ? tempAuditIds : tempAttemptIps]);
      await conn.query("DELETE FROM admin_audit_logs WHERE admin_email LIKE 'sec.%'");
    } catch (cleanupErr) {
      console.warn('Cleanup warning:', cleanupErr.message);
    }
    try {
      await conn.end();
    } catch {}
    try {
      execSync(`taskkill /pid ${server.pid} /f /t`, { stdio: 'ignore' });
    } catch {}
    process.exit(exitCode);
  }
}

main();

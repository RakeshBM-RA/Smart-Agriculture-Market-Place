const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

function inspectEnv(filePath) {
  if (!fs.existsSync(filePath)) return { exists: false };
  const text = fs.readFileSync(filePath, 'utf8');
  const keys = [];
  let dbTarget = null;
  let sessionSecretLen = 0;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    keys.push(k);
    if (k === 'DATABASE_URL') {
      try {
        const u = new URL(v);
        dbTarget = { host: u.hostname, port: u.port || '3306', database: u.pathname.replace(/^\//, ''), user: u.username };
      } catch {
        dbTarget = 'invalid-url';
      }
    }
    if (k === 'SESSION_SECRET') {
      sessionSecretLen = v.length;
    }
  }
  return { exists: true, keys, dbTarget, sessionSecretLen };
}

async function main() {
  const rootDir = path.join(__dirname, '..');
  console.log('=== 1. ENV & PRISMA INSPECTION (REDACTED) ===');
  console.log('.env:', inspectEnv(path.join(rootDir, '.env')));
  console.log('.env.local:', inspectEnv(path.join(rootDir, '.env.local')));
  const prismaCfg = fs.readFileSync(path.join(rootDir, 'prisma.config.ts'), 'utf8');
  console.log('prisma.config.ts schema:', prismaCfg.match(/schema:\s*"([^"]+)"/)?.[1]);

  // Resolve effective DATABASE_URL the same way Next.js loads .env.local then .env
  let effectiveDbUrl = null;
  for (const f of ['.env.local', '.env']) {
    const p = path.join(rootDir, f);
    if (!fs.existsSync(p)) continue;
    const m = fs.readFileSync(p, 'utf8').match(/^DATABASE_URL=(.+)$/m);
    if (m) {
      effectiveDbUrl = m[1].trim().replace(/^['"]|['"]$/g, '');
      break;
    }
  }

  console.log('\n=== 2. MYSQL CONNECTION & USERS TABLE ===');
  const conn = await mysql.createConnection(effectiveDbUrl);
  const [[connInfo]] = await conn.query('SELECT DATABASE() as db, @@hostname as host, @@port as port');
  console.log('Connected MySQL target:', connInfo);

  const [cols] = await conn.query('DESCRIBE users');
  console.log('users columns:');
  cols.forEach(c => console.log(`  ${c.Field}: ${c.Type} ${c.Null === 'NO' ? 'NOT NULL' : 'NULL'} ${c.Key || ''}`));

  const [idx] = await conn.query('SHOW INDEX FROM users');
  console.log('users indexes:');
  idx.forEach(i => console.log(`  ${i.Key_name} -> ${i.Column_name} (unique=${i.Non_unique === 0})`));

  const [users] = await conn.query(
    'SELECT id, name, email, phone, role, verification_status, is_verified, created_at FROM users ORDER BY id ASC'
  );
  console.log(`\nExisting users in MySQL (${users.length}):`);
  console.table(users);

  // Check duplicate phones / emails / normalized emails
  const emailCounts = {};
  const phoneCounts = {};
  for (const u of users) {
    const ne = String(u.email || '').trim().toLowerCase();
    emailCounts[ne] = (emailCounts[ne] || 0) + 1;
    const np = String(u.phone || '').replace(/\D/g, '').slice(-10);
    if (np.length === 10) {
      phoneCounts[np] = (phoneCounts[np] || []);
      phoneCounts[np].push({ id: u.id, email: u.email, rawPhone: u.phone });
    }
  }
  console.log('Duplicate normalized 10-digit phones in users:', Object.entries(phoneCounts).filter(([, list]) => list.length > 1));

  await conn.end();
}

main().catch(err => {
  console.error('DIAGNOSTIC ERROR:', err);
  process.exit(1);
});

const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

async function main() {
  const rootDir = path.join(__dirname, '..');
  const match = fs.readFileSync(path.join(rootDir, '.env'), 'utf8').match(/^DATABASE_URL=(.+)$/m);
  const dbUrl = match[1].trim().replace(/^['"]|['"]$/g, '');
  const conn = await mysql.createConnection(dbUrl);

  // Upgrade users.avatar_url to LONGTEXT so uploaded base64 data URLs never trigger ER_DATA_TOO_LONG
  await conn.query('ALTER TABLE users MODIFY COLUMN avatar_url LONGTEXT NULL');
  console.log('Upgraded users.avatar_url to LONGTEXT NULL');

  // Add non-unique index on users.phone for fast duplicate-phone lookup if not present
  const [idxRows] = await conn.query("SHOW INDEX FROM users WHERE Key_name = 'idx_users_phone'");
  if (idxRows.length === 0) {
    await conn.query('ALTER TABLE users ADD INDEX idx_users_phone (phone)');
    console.log('Added idx_users_phone index on users.phone');
  }

  await conn.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

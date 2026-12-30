const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

async function main() {
  const envPath = path.join(__dirname, '../.env');
  const envText = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
  const match = envText.match(/DATABASE_URL=(.+)/);
  const dbUrl = match[1].trim().replace(/^['"]|['"]$/g, '');
  const conn = await mysql.createConnection(dbUrl);
  for (const tbl of ['users', 'products', 'orders', 'payments', 'blockchain_transactions', 'farmer_payment_accounts', 'addresses', 'cart']) {
    const [rows] = await conn.query('SELECT * FROM ' + tbl);
    console.log('\n=== ' + tbl + ' (' + rows.length + ') ===');
    console.log(JSON.stringify(rows, null, 2));
  }
  await conn.end();
}
main().catch(console.error);

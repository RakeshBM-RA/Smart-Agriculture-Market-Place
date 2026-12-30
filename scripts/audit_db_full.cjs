const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

async function main() {
  const envPath = path.join(__dirname, '../.env');
  const envLocalPath = path.join(__dirname, '../.env.local');
  const envText = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : (fs.existsSync(envLocalPath) ? fs.readFileSync(envLocalPath, 'utf8') : '');
  const match = envText.match(/DATABASE_URL=(.+)/);
  const dbUrl = match ? match[1].trim().replace(/^['"]|['"]$/g, '') : 'mysql://root:Nayana%401488@localhost:3306/smart_agriculture';

  const conn = await mysql.createConnection(dbUrl);
  const [tables] = await conn.query('SHOW TABLES');
  console.log('=== TABLES IN DATABASE ===');
  for (const row of tables) {
    const tbl = Object.values(row)[0];
    const [cols] = await conn.query(`DESCRIBE \`${tbl}\``);
    const [cnt] = await conn.query(`SELECT COUNT(*) as c FROM \`${tbl}\``);
    console.log(`\nTABLE: ${tbl} (rows: ${cnt[0].c})`);
    for (const c of cols) {
      console.log(`  - ${c.Field}: ${c.Type} ${c.Null === 'NO' ? 'NOT NULL' : 'NULL'} ${c.Key || ''} ${c.Default !== null ? 'DEFAULT ' + c.Default : ''} ${c.Extra || ''}`);
    }
    const [indexes] = await conn.query(`SHOW INDEX FROM \`${tbl}\``);
    const idxNames = [...new Set(indexes.map(i => `${i.Key_name}(${i.Non_unique === 0 ? 'UNIQUE' : 'INDEX'})`))];
    console.log(`  Indexes: ${idxNames.join(', ')}`);
  }

  console.log('\n=== SAMPLE / FULL DATA AUDIT ===');
  const [users] = await conn.query('SELECT id, name, email, phone, role, farm_name, state, district, village_or_city, is_verified, verification_status, profile_photo, created_at FROM users').catch(async () => {
    const [u] = await conn.query('SELECT * FROM users');
    return [u];
  });
  console.log('\nUSERS (' + users.length + '):');
  console.table(users);

  const [products] = await conn.query('SELECT id, farmer_id, name, category, price, quantity, unit, image_url, created_at FROM products');
  console.log('\nPRODUCTS (' + products.length + '):');
  console.table(products);

  const [orders] = await conn.query('SELECT id, user_id, address_id, total_amount, status, created_at FROM orders');
  console.log('\nORDERS (' + orders.length + '):');
  console.table(orders);

  const [orderItems] = await conn.query('SELECT * FROM order_items');
  console.log('\nORDER ITEMS (' + orderItems.length + '):');
  console.table(orderItems);

  const [payments] = await conn.query('SELECT id, order_id, user_id, farmer_id, transaction_id, payment_method, payment_status, amount, created_at FROM payments').catch(() => [[]]);
  console.log('\nPAYMENTS (' + payments.length + '):');
  console.table(payments);

  const [btx] = await conn.query('SELECT id, order_id, payment_id, transaction_reference, buyer_id, farmer_id, amount, payment_method, status, created_at FROM blockchain_transactions').catch(() => [[]]);
  console.log('\nBLOCKCHAIN TRANSACTIONS (' + btx.length + '):');
  console.table(btx);

  await conn.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

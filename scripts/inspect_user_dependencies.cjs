const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

async function main() {
  const rootDir = path.join(__dirname, '..');
  const match = fs.readFileSync(path.join(rootDir, '.env'), 'utf8').match(/^DATABASE_URL=(.+)$/m);
  const dbUrl = match[1].trim().replace(/^['"]|['"]$/g, '');
  const conn = await mysql.createConnection(dbUrl);

  const [dbs] = await conn.query('SHOW DATABASES');
  console.log('MySQL Databases on server:', dbs.map(d => Object.values(d)[0]));

  // Foreign keys referencing users
  const [fks] = await conn.query(
    `SELECT k.TABLE_NAME, k.COLUMN_NAME, k.CONSTRAINT_NAME, r.DELETE_RULE
     FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
     JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r USING (CONSTRAINT_SCHEMA, CONSTRAINT_NAME)
     WHERE k.TABLE_SCHEMA = DATABASE() AND k.REFERENCED_TABLE_NAME = 'users'`
  );
  console.log('\nForeign keys referencing users:');
  console.table(fks);

  // Per-user dependency breakdown
  const [users] = await conn.query('SELECT id, name, email, phone, role, verification_status, created_at FROM users ORDER BY id ASC');
  const report = [];
  for (const u of users) {
    const [[{ prodCnt }]] = await conn.query('SELECT COUNT(*) as prodCnt FROM products WHERE farmer_id = ?', [u.id]);
    const [[{ ordCnt }]] = await conn.query('SELECT COUNT(*) as ordCnt FROM orders WHERE user_id = ?', [u.id]);
    const [[{ payBuyerCnt }]] = await conn.query('SELECT COUNT(*) as payBuyerCnt FROM payments WHERE buyer_id = ?', [u.id]);
    const [[{ payFarmerCnt }]] = await conn.query('SELECT COUNT(*) as payFarmerCnt FROM payments WHERE farmer_id = ?', [u.id]);
    const [[{ addrCnt }]] = await conn.query('SELECT COUNT(*) as addrCnt FROM addresses WHERE user_id = ?', [u.id]);
    const [[{ cartCnt }]] = await conn.query('SELECT COUNT(*) as cartCnt FROM cart WHERE user_id = ?', [u.id]);
    const [[{ fpaCnt }]] = await conn.query('SELECT COUNT(*) as fpaCnt FROM farmer_payment_accounts WHERE farmer_id = ?', [u.id]);
    report.push({
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      status: u.verification_status,
      products: prodCnt,
      orders: ordCnt,
      payments: payBuyerCnt + payFarmerCnt,
      addresses: addrCnt,
      cart: cartCnt,
      bankAccounts: fpaCnt,
    });
  }
  console.log('\nUser dependency breakdown:');
  console.table(report);

  await conn.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

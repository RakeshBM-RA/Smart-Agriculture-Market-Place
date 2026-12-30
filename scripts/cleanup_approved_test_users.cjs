const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

async function main() {
  const rootDir = path.join(__dirname, '..');
  const match = fs.readFileSync(path.join(rootDir, '.env'), 'utf8').match(/^DATABASE_URL=(.+)$/m);
  const dbUrl = match[1].trim().replace(/^['"]|['"]$/g, '');
  const conn = await mysql.createConnection(dbUrl);

  // 1. Create pre-deletion backup
  const backupDir = path.join(rootDir, 'backups');
  if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
  const backupData = { backedUpAt: new Date().toISOString(), database: 'smart_agriculture', tables: {} };
  const [tables] = await conn.query('SHOW TABLES');
  for (const row of tables) {
    const tbl = Object.values(row)[0];
    if (tbl === 'sensor_readings') {
      const [[{ count }]] = await conn.query(`SELECT COUNT(*) as count FROM \`${tbl}\``);
      backupData.tables[tbl] = { rowCount: count };
      continue;
    }
    const [rows] = await conn.query(`SELECT * FROM \`${tbl}\``);
    backupData.tables[tbl] = rows;
  }
  const backupFile = path.join(backupDir, `backup_before_user_cleanup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(backupFile, JSON.stringify(backupData, null, 2), 'utf8');
  console.log('Pre-cleanup backup saved to:', backupFile);

  const TARGET_USER_IDS = [2, 3, 5, 6, 7, 8, 9];
  const ph = TARGET_USER_IDS.map(() => '?').join(',');

  await conn.beginTransaction();
  try {
    // Find orders owned by these test buyer accounts
    const [ordRows] = await conn.query(`SELECT id FROM orders WHERE user_id IN (${ph})`, TARGET_USER_IDS);
    const orderIds = ordRows.map((o) => o.id);

    if (orderIds.length > 0) {
      const oph = orderIds.map(() => '?').join(',');
      const [delBt] = await conn.query(`DELETE FROM blockchain_transactions WHERE order_id IN (${oph})`, orderIds);
      const [delRef] = await conn.query(`DELETE FROM refunds WHERE order_id IN (${oph})`, orderIds);
      const [delPay] = await conn.query(`DELETE FROM payments WHERE order_id IN (${oph})`, orderIds);
      const [delOi] = await conn.query(`DELETE FROM order_items WHERE order_id IN (${oph})`, orderIds);
      const [delOrd] = await conn.query(`DELETE FROM orders WHERE id IN (${oph})`, orderIds);
      console.log(`Removed test orders (${delOrd.affectedRows}), order_items (${delOi.affectedRows}), payments (${delPay.affectedRows}), refunds (${delRef.affectedRows}), blockchain_tx (${delBt.affectedRows}) belonging to IDs ${TARGET_USER_IDS.join(',')}`);
    }

    const [delCart] = await conn.query(`DELETE FROM cart WHERE user_id IN (${ph})`, TARGET_USER_IDS);
    const [delAddr] = await conn.query(`DELETE FROM addresses WHERE user_id IN (${ph})`, TARGET_USER_IDS);
    const [delWish] = await conn.query(`DELETE FROM wishlist WHERE user_id IN (${ph})`, TARGET_USER_IDS);
    const [delNotif] = await conn.query(`DELETE FROM notifications WHERE user_id IN (${ph})`, TARGET_USER_IDS);
    const [delRev] = await conn.query(`DELETE FROM product_reviews WHERE buyer_id IN (${ph})`, TARGET_USER_IDS);
    const [delUsers] = await conn.query(`DELETE FROM users WHERE id IN (${ph})`, TARGET_USER_IDS);
    console.log(`Removed cart (${delCart.affectedRows}), addresses (${delAddr.affectedRows}), wishlist (${delWish.affectedRows}), notifications (${delNotif.affectedRows}), reviews (${delRev.affectedRows}), users (${delUsers.affectedRows})`);

    // Clear duplicate phone on admin account ID 4 as explicitly confirmed
    const [updAdmin] = await conn.query(
      "UPDATE users SET phone = NULL WHERE id = 4 AND email = 'adminsmartagriculture@gmail.com'"
    );
    console.log(`Cleared duplicate phone on admin account ID 4 (rows updated: ${updAdmin.affectedRows})`);

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  }

  // Verify remaining users and preserved products/telemetry
  const [remUsers] = await conn.query('SELECT id, name, email, phone, role, verification_status FROM users ORDER BY id ASC');
  const [[{ prodCnt }]] = await conn.query('SELECT COUNT(*) as prodCnt FROM products');
  const [[{ sensorCnt }]] = await conn.query('SELECT COUNT(*) as sensorCnt FROM sensor_readings');
  console.log('\nRemaining users in smart_agriculture.users:');
  console.table(remUsers);
  console.log(`Preserved products: ${prodCnt}, sensor_readings: ${sensorCnt}`);

  await conn.end();
}

main().catch((err) => {
  console.error('Cleanup failed:', err);
  process.exit(1);
});

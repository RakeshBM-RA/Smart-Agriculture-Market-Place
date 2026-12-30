import mysql from 'mysql2/promise';

const pool = mysql.createPool({uri:'mysql://root:Nayana%401488@localhost:3306/smart_agriculture'});
const conn = await pool.getConnection();

// Clean up e2e test orders/payments for user 19 and other e2e users
const [e2eUsers] = await conn.query('SELECT id FROM users WHERE name LIKE "E2E Test Buyer %"');
const ids = e2eUsers.map(u => u.id);
console.log('Cleaning up e2e users:', ids);

if (ids.length > 0) {
  const placeholders = ids.map(() => '?').join(',');
  await conn.query(`DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE user_id IN (${placeholders}))`, ids);
  await conn.query(`DELETE FROM payments WHERE order_id IN (SELECT id FROM orders WHERE user_id IN (${placeholders}))`, ids);
  await conn.query(`DELETE FROM blockchain_transactions WHERE order_id IN (SELECT id FROM orders WHERE user_id IN (${placeholders}))`, ids);
  await conn.query(`DELETE FROM farmer_settlements WHERE order_id IN (SELECT id FROM orders WHERE user_id IN (${placeholders}))`, ids);
  await conn.query(`DELETE FROM orders WHERE user_id IN (${placeholders})`, ids);
  await conn.query(`DELETE FROM cart WHERE user_id IN (${placeholders})`, ids);
  await conn.query(`DELETE FROM addresses WHERE user_id IN (${placeholders})`, ids);
  await conn.query(`DELETE FROM users WHERE id IN (${placeholders})`, ids);
  console.log('Cleaned up', ids.length, 'e2e users');
}

// Verify final user state
const [users] = await conn.query('SELECT id, name, email, role FROM users ORDER BY id');
console.log('\nFinal users:', JSON.stringify(users, null, 2));

conn.release();
pool.end();

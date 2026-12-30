const mysql = require('mysql2/promise');
require('dotenv').config();

async function checkDuplicates() {
  const uri = process.env.DATABASE_URL || 'mysql://root:Nayana%401488@localhost:3306/smart_agriculture';
  const conn = await mysql.createConnection({ uri });

  console.log('--- CHECKING MYSQL DATABASE FOR DUPLICATES ---');

  // 1. Users duplicates
  const [dupUsers] = await conn.query(`
    SELECT email, COUNT(*) as count 
    FROM users 
    GROUP BY email 
    HAVING count > 1
  `);
  console.log('Duplicate user emails:', dupUsers);

  const [dupPhones] = await conn.query(`
    SELECT phone, COUNT(*) as count 
    FROM users 
    WHERE phone IS NOT NULL AND phone != '' AND phone != '0000000000'
    GROUP BY phone 
    HAVING count > 1
  `);
  console.log('Duplicate user phones:', dupPhones);

  // 2. Products duplicates
  const [dupProducts] = await conn.query(`
    SELECT name, farmer_id, COUNT(*) as count 
    FROM products 
    GROUP BY name, farmer_id 
    HAVING count > 1
  `);
  console.log('Duplicate products (same name and farmer):', dupProducts);

  // 3. Orders duplicates
  const [dupOrders] = await conn.query(`
    SELECT user_id, total_amount, created_at, COUNT(*) as count 
    FROM orders 
    GROUP BY user_id, total_amount, created_at 
    HAVING count > 1
  `);
  console.log('Duplicate orders:', dupOrders);

  // 4. Payments duplicates
  const [dupPayments] = await conn.query(`
    SELECT order_id, COUNT(*) as count 
    FROM payments 
    GROUP BY order_id 
    HAVING count > 1
  `);
  console.log('Duplicate payments for same order:', dupPayments);

  // 5. Blockchain transactions duplicates
  const [dupBT] = await conn.query(`
    SELECT transaction_reference, COUNT(*) as count 
    FROM blockchain_transactions 
    GROUP BY transaction_reference 
    HAVING count > 1
  `);
  console.log('Duplicate blockchain transactions:', dupBT);

  // 6. Total rows summary
  const [tables] = await conn.query('SHOW TABLES');
  for (const t of tables.map(r => Object.values(r)[0])) {
    const [[{ count }]] = await conn.query(`SELECT COUNT(*) as count FROM ${t}`);
    console.log(`Table ${t}: ${count} rows`);
  }

  await conn.end();
}

checkDuplicates().catch(console.error);

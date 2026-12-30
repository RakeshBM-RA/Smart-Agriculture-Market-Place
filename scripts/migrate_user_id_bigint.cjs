const mysql = require('mysql2/promise');

async function migrate() {
  console.log('--- STARTING SAFE USER_ID BIGINT SCHEMA MIGRATION ---');
  const pool = mysql.createPool({
    uri: process.env.DATABASE_URL || 'mysql://root:Nayana%401488@localhost:3306/smart_agriculture',
    waitForConnections: true,
    connectionLimit: 5,
  });

  const conn = await pool.getConnection();

  try {
    console.log('1. Dropping existing foreign key constraints on users table...');
    await conn.query('ALTER TABLE addresses DROP FOREIGN KEY addresses_ibfk_1;');
    await conn.query('ALTER TABLE cart DROP FOREIGN KEY cart_ibfk_1;');
    await conn.query('ALTER TABLE orders DROP FOREIGN KEY orders_ibfk_1;');
    await conn.query('ALTER TABLE products DROP FOREIGN KEY products_ibfk_1;');

    console.log('2. Altering users.id to BIGINT AUTO_INCREMENT...');
    await conn.query('ALTER TABLE users MODIFY COLUMN id BIGINT NOT NULL AUTO_INCREMENT;');

    console.log('3. Altering referencing columns to BIGINT...');
    await conn.query('ALTER TABLE addresses MODIFY COLUMN user_id BIGINT NOT NULL;');
    await conn.query('ALTER TABLE cart MODIFY COLUMN user_id BIGINT NOT NULL;');
    await conn.query('ALTER TABLE orders MODIFY COLUMN user_id BIGINT NOT NULL;');
    await conn.query('ALTER TABLE products MODIFY COLUMN farmer_id BIGINT NOT NULL;');
    await conn.query('ALTER TABLE payments MODIFY COLUMN buyer_id BIGINT NULL;');
    await conn.query('ALTER TABLE payments MODIFY COLUMN farmer_id BIGINT NULL;');
    await conn.query('ALTER TABLE harvest_reminders MODIFY COLUMN user_id BIGINT NOT NULL DEFAULT 1;');

    console.log('4. Re-creating foreign key constraints with BIGINT compatibility...');
    await conn.query('ALTER TABLE addresses ADD CONSTRAINT addresses_ibfk_1 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE NO ACTION ON UPDATE NO ACTION;');
    await conn.query('ALTER TABLE cart ADD CONSTRAINT cart_ibfk_1 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE NO ACTION ON UPDATE NO ACTION;');
    await conn.query('ALTER TABLE orders ADD CONSTRAINT orders_ibfk_1 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE NO ACTION ON UPDATE NO ACTION;');
    await conn.query('ALTER TABLE products ADD CONSTRAINT products_ibfk_1 FOREIGN KEY (farmer_id) REFERENCES users (id) ON DELETE NO ACTION ON UPDATE NO ACTION;');

    console.log('5. Verifying foreign key constraints integrity...');
    const [fks] = await conn.query(`
      SELECT TABLE_NAME, COLUMN_NAME, CONSTRAINT_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME 
      FROM information_schema.KEY_COLUMN_USAGE 
      WHERE TABLE_SCHEMA = 'smart_agriculture' AND REFERENCED_TABLE_NAME = 'users'
    `);
    console.log('Verified Foreign Keys referencing users:');
    fks.forEach(f => console.log(`  - ${f.TABLE_NAME}.${f.COLUMN_NAME} -> ${f.REFERENCED_TABLE_NAME}.${f.REFERENCED_COLUMN_NAME} (${f.CONSTRAINT_NAME})`));

    console.log('6. Verifying column types...');
    const [orderCols] = await conn.query('SHOW COLUMNS FROM orders WHERE Field = "user_id";');
    console.log('orders.user_id type:', orderCols[0].Type);
    const [userCols] = await conn.query('SHOW COLUMNS FROM users WHERE Field = "id";');
    console.log('users.id type:', userCols[0].Type);

    console.log('7. Verifying existing data count...');
    const [users] = await conn.query('SELECT COUNT(*) as count FROM users;');
    console.log(`Total users preserved: ${users[0].count}`);

    const [orders] = await conn.query('SELECT COUNT(*) as count FROM orders;');
    console.log(`Total orders preserved: ${orders[0].count}`);

    console.log('--- SCHEMA MIGRATION COMPLETED SUCCESSFULLY ---');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  } finally {
    conn.release();
    await pool.end();
  }
}

migrate();

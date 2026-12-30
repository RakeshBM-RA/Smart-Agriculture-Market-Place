const mysql = require('mysql2/promise');

async function check() {
  const pool = mysql.createPool('mysql://root:Nayana%401488@localhost:3306/smart_agriculture');
  try {
    const [userCols] = await pool.execute('SHOW COLUMNS FROM users');
    console.log('USERS COLUMNS:', userCols.map(c => ({ Field: c.Field, Type: c.Type, Null: c.Null, Key: c.Key, Extra: c.Extra })));

    const [orderCols] = await pool.execute('SHOW COLUMNS FROM orders');
    console.log('ORDERS COLUMNS:', orderCols.map(c => ({ Field: c.Field, Type: c.Type, Null: c.Null, Key: c.Key, Extra: c.Extra })));

    const [payCols] = await pool.execute('SHOW COLUMNS FROM payments');
    console.log('PAYMENTS COLUMNS:', payCols.map(c => ({ Field: c.Field, Type: c.Type, Null: c.Null, Key: c.Key, Extra: c.Extra })));

    const [btCols] = await pool.execute('SHOW COLUMNS FROM blockchain_transactions');
    console.log('BLOCKCHAIN TRANSACTIONS COLUMNS:', btCols.map(c => ({ Field: c.Field, Type: c.Type, Null: c.Null, Key: c.Key, Extra: c.Extra })));

    const [fks] = await pool.execute(`
      SELECT TABLE_NAME, COLUMN_NAME, CONSTRAINT_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME 
      FROM information_schema.KEY_COLUMN_USAGE 
      WHERE TABLE_SCHEMA = 'smart_agriculture' AND REFERENCED_TABLE_NAME IS NOT NULL
    `);
    console.log('FOREIGN KEYS:', fks);

    const [users] = await pool.execute('SELECT id, name, email, role FROM users');
    console.log('EXISTING USERS:', users);

  } catch (err) {
    console.error('Error diagnosing:', err);
  } finally {
    await pool.end();
  }
}

check();

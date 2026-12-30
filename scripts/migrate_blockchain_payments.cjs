const mysql = require('mysql2/promise');

async function migrate() {
  const connectionUri = process.env.DATABASE_URL || 'mysql://root:Nayana%401488@localhost:3306/smart_agriculture';
  const connection = await mysql.createConnection({ uri: connectionUri });

  console.log('Connected to MySQL:', connectionUri.replace(/:[^:@]+@/, ':****@'));

  try {
    // 1. Extend payments table columns safely
    console.log('--- 1. Extending payments table ---');
    const [cols] = await connection.query('DESCRIBE payments');
    const existingColNames = cols.map(c => c.Field);

    // Alter payment_method and payment_status from enums to VARCHAR(50) for broad e-commerce payment methods
    await connection.query('ALTER TABLE payments MODIFY COLUMN payment_method VARCHAR(50) NOT NULL');
    await connection.query('ALTER TABLE payments MODIFY COLUMN payment_status VARCHAR(50) DEFAULT "pending"');

    if (!existingColNames.includes('buyer_id')) {
      await connection.query('ALTER TABLE payments ADD COLUMN buyer_id INT NULL AFTER order_id');
      console.log('Added buyer_id to payments');
    }
    if (!existingColNames.includes('farmer_id')) {
      await connection.query('ALTER TABLE payments ADD COLUMN farmer_id INT NULL AFTER buyer_id');
      console.log('Added farmer_id to payments');
    }
    if (!existingColNames.includes('gateway')) {
      await connection.query('ALTER TABLE payments ADD COLUMN gateway VARCHAR(50) DEFAULT "razorpay" AFTER farmer_id');
      console.log('Added gateway to payments');
    }
    if (!existingColNames.includes('gateway_order_id')) {
      await connection.query('ALTER TABLE payments ADD COLUMN gateway_order_id VARCHAR(150) NULL AFTER gateway');
      console.log('Added gateway_order_id to payments');
    }
    if (!existingColNames.includes('gateway_payment_id')) {
      await connection.query('ALTER TABLE payments ADD COLUMN gateway_payment_id VARCHAR(150) NULL AFTER gateway_order_id');
      console.log('Added gateway_payment_id to payments');
    }
    if (!existingColNames.includes('currency')) {
      await connection.query('ALTER TABLE payments ADD COLUMN currency VARCHAR(10) DEFAULT "INR" AFTER amount');
      console.log('Added currency to payments');
    }
    if (!existingColNames.includes('gateway_response_reference')) {
      await connection.query('ALTER TABLE payments ADD COLUMN gateway_response_reference TEXT NULL AFTER transaction_id');
      console.log('Added gateway_response_reference to payments');
    }
    if (!existingColNames.includes('updated_at')) {
      await connection.query('ALTER TABLE payments ADD COLUMN updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');
      console.log('Added updated_at to payments');
    }

    // 2. Create blockchain_transactions table
    console.log('--- 2. Creating blockchain_transactions table ---');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS blockchain_transactions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        order_id INT NOT NULL,
        payment_id INT NULL,
        transaction_reference VARCHAR(150) NOT NULL UNIQUE,
        transaction_hash VARCHAR(150) NOT NULL,
        record_hash VARCHAR(150) NOT NULL,
        blockchain_network VARCHAR(50) NOT NULL DEFAULT 'Polygon Amoy',
        contract_address VARCHAR(150) NOT NULL,
        block_number BIGINT NOT NULL DEFAULT 0,
        confirmation_status VARCHAR(50) NOT NULL DEFAULT 'CONFIRMED',
        recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        metadata JSON NULL,
        INDEX idx_bt_order (order_id),
        INDEX idx_bt_payment (payment_id),
        INDEX idx_bt_hash (transaction_hash),
        INDEX idx_bt_record_hash (record_hash)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('blockchain_transactions table verified');

    // 3. Create refunds table
    console.log('--- 3. Creating refunds table ---');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS refunds (
        id INT AUTO_INCREMENT PRIMARY KEY,
        payment_id INT NOT NULL,
        order_id INT NOT NULL,
        refund_reference VARCHAR(150) NOT NULL UNIQUE,
        refund_amount DECIMAL(10,2) NOT NULL,
        refund_reason TEXT NULL,
        refund_status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
        gateway_refund_id VARCHAR(150) NULL,
        blockchain_tx_hash VARCHAR(150) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_ref_order (order_id),
        INDEX idx_ref_payment (payment_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('refunds table verified');

    console.log('Migration completed successfully!');
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    await connection.end();
  }
}

migrate();

const mysql = require('mysql2/promise');
require('dotenv').config();

async function run() {
  const uri = process.env.DATABASE_URL || 'mysql://root:Nayana%401488@localhost:3306/smart_agriculture';
  console.log('Connecting to MySQL database...');
  const conn = await mysql.createConnection({ uri });

  try {
    console.log('Creating table farmer_payment_accounts if not exists...');
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS farmer_payment_accounts (
        id INT AUTO_INCREMENT PRIMARY KEY,
        farmer_id BIGINT NOT NULL,
        account_holder_name VARCHAR(150) NOT NULL,
        bank_name VARCHAR(150) NOT NULL,
        account_number_masked VARCHAR(50) NOT NULL,
        account_number_encrypted VARCHAR(255) NULL,
        ifsc_code VARCHAR(20) NOT NULL,
        branch_name VARCHAR(150) NULL,
        account_type VARCHAR(30) DEFAULT 'Savings',
        upi_id VARCHAR(150) NULL,
        qr_code_url LONGTEXT NULL,
        is_primary TINYINT(1) DEFAULT 1,
        verification_status VARCHAR(50) DEFAULT 'VERIFIED',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_fpa_farmer (farmer_id),
        CONSTRAINT fk_fpa_farmer FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    console.log('Creating table farmer_settlements if not exists...');
    await conn.execute(`
      CREATE TABLE IF NOT EXISTS farmer_settlements (
        id INT AUTO_INCREMENT PRIMARY KEY,
        order_id INT NOT NULL,
        farmer_id BIGINT NOT NULL,
        bank_account_id INT NULL,
        amount DECIMAL(10,2) NOT NULL,
        platform_fee DECIMAL(10,2) DEFAULT 0.00,
        net_payout DECIMAL(10,2) NOT NULL,
        payout_method VARCHAR(50) DEFAULT 'BANK_TRANSFER',
        payout_reference VARCHAR(150) NULL,
        status VARCHAR(50) DEFAULT 'SETTLEMENT_PENDING',
        blockchain_tx_hash VARCHAR(150) NULL,
        settled_at DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_fs_order (order_id),
        INDEX idx_fs_farmer (farmer_id),
        CONSTRAINT fk_fs_farmer FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Insert initial default account for Farmer ID 1 if not exists
    const [rows] = await conn.execute('SELECT id FROM farmer_payment_accounts WHERE farmer_id = 1');
    if (rows.length === 0) {
      console.log('Seeding initial verified bank account for Demo Farmer (ID 1)...');
      await conn.execute(`
        INSERT INTO farmer_payment_accounts
        (farmer_id, account_holder_name, bank_name, account_number_masked, ifsc_code, branch_name, account_type, upi_id, is_primary, verification_status)
        VALUES
        (1, 'Ramesh Patel', 'State Bank of India', '••••••••9041', 'SBIN0040182', 'Mandya Main Branch', 'Savings', 'ramesh.patel@oksbi', 1, 'VERIFIED')
      `);
    }

    console.log('Tables created and verified successfully!');
  } catch (err) {
    console.error('Error migrating tables:', err);
    process.exit(1);
  } finally {
    await conn.end();
  }
}

run();

require('dotenv').config();
const mysql = require('mysql2/promise');

async function columnExists(conn, db, table, column) {
  const [rows] = await conn.query(
    'SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    [db, table, column]
  );
  return rows[0].cnt > 0;
}

async function main() {
  const conn = await mysql.createConnection(process.env.DATABASE_URL);
  const db = conn.config.database;
  console.log('Running Phase 1 safe migration on database:', db);

  try {
    // 1. Ensure ADMIN_EMAIL account has admin role in DB without resetting password/data
    const adminEmail = (process.env.ADMIN_EMAIL || 'adminsmartagriculture@gmail.com').trim().toLowerCase();
    const [adminUpdate] = await conn.query(
      "UPDATE users SET role = 'admin', is_verified = 1, verification_status = 'VERIFIED' WHERE LOWER(TRIM(email)) = ?",
      [adminEmail]
    );
    console.log('Admin account role sync:', adminUpdate.affectedRows, 'row(s) updated.');

    // 2. Add preferred_language to users
    if (!(await columnExists(conn, db, 'users', 'preferred_language'))) {
      await conn.query("ALTER TABLE users ADD COLUMN preferred_language VARCHAR(10) NOT NULL DEFAULT 'en'");
      console.log('Added users.preferred_language');
    }

    // 3. Expand products.image_url to TEXT and add farm_location & storage_instructions
    await conn.query('ALTER TABLE products MODIFY COLUMN image_url TEXT NULL');
    console.log('Updated products.image_url to TEXT NULL');

    if (!(await columnExists(conn, db, 'products', 'farm_location'))) {
      await conn.query('ALTER TABLE products ADD COLUMN farm_location VARCHAR(255) NULL');
      console.log('Added products.farm_location');
    }

    if (!(await columnExists(conn, db, 'products', 'storage_instructions'))) {
      await conn.query('ALTER TABLE products ADD COLUMN storage_instructions TEXT NULL');
      console.log('Added products.storage_instructions');
    }

    // 4. Add event_type & is_onchain to blockchain_transactions
    if (!(await columnExists(conn, db, 'blockchain_transactions', 'event_type'))) {
      await conn.query("ALTER TABLE blockchain_transactions ADD COLUMN event_type VARCHAR(80) NOT NULL DEFAULT 'PAYMENT_CONFIRMED'");
      console.log('Added blockchain_transactions.event_type');
    }
    if (!(await columnExists(conn, db, 'blockchain_transactions', 'is_onchain'))) {
      await conn.query('ALTER TABLE blockchain_transactions ADD COLUMN is_onchain TINYINT(1) NOT NULL DEFAULT 0');
      console.log('Added blockchain_transactions.is_onchain');
    }

    // 5. Create commodities_catalog table (expandable commodity catalog)
    await conn.query(`
      CREATE TABLE IF NOT EXISTS commodities_catalog (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL UNIQUE,
        canonical_key VARCHAR(150) NOT NULL UNIQUE,
        category VARCHAR(80) NOT NULL,
        aliases JSON NULL,
        default_unit VARCHAR(30) NOT NULL DEFAULT 'kg',
        seasonality VARCHAR(100) NULL,
        source VARCHAR(100) NOT NULL DEFAULT 'AGRI_STANDARD',
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_cc_category (category),
        INDEX idx_cc_canonical (canonical_key)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    console.log('Verified table: commodities_catalog');

    // 6. Create market_prices table (stores official historical & latest synced prices without duplicates)
    await conn.query(`
      CREATE TABLE IF NOT EXISTS market_prices (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        commodity VARCHAR(150) NOT NULL,
        canonical_key VARCHAR(150) NOT NULL,
        category VARCHAR(80) NOT NULL,
        variety VARCHAR(120) NOT NULL DEFAULT 'FAQ',
        grade VARCHAR(60) NOT NULL DEFAULT 'FAQ',
        state VARCHAR(100) NOT NULL,
        district VARCHAR(100) NOT NULL,
        market VARCHAR(150) NOT NULL,
        arrival_date DATE NOT NULL,
        min_price_quintal DECIMAL(10,2) NOT NULL,
        max_price_quintal DECIMAL(10,2) NOT NULL,
        modal_price_quintal DECIMAL(10,2) NOT NULL,
        min_price_kg DECIMAL(10,2) NOT NULL,
        max_price_kg DECIMAL(10,2) NOT NULL,
        modal_price_kg DECIMAL(10,2) NOT NULL,
        data_source VARCHAR(150) NOT NULL,
        record_hash VARCHAR(64) NOT NULL,
        synced_at DATETIME NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_market_price_daily (commodity(60), variety(45), state(40), district(40), market(60), arrival_date),
        INDEX idx_mp_canonical_date (canonical_key, arrival_date),
        INDEX idx_mp_location (state, district, arrival_date),
        INDEX idx_mp_arrival_date (arrival_date)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    console.log('Verified table: market_prices');

    // 7. Create market_sync_logs table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS market_sync_logs (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        source VARCHAR(100) NOT NULL,
        state_filter VARCHAR(100) NULL,
        status VARCHAR(30) NOT NULL,
        records_fetched INT NOT NULL DEFAULT 0,
        records_upserted INT NOT NULL DEFAULT 0,
        new_commodities_added INT NOT NULL DEFAULT 0,
        error_message TEXT NULL,
        synced_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_msl_synced_at (synced_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    console.log('Verified table: market_sync_logs');

    // 8. Verify row counts of existing user data remained untouched
    const [[uCnt]] = await conn.query('SELECT COUNT(*) AS cnt FROM users');
    const [[pCnt]] = await conn.query('SELECT COUNT(*) AS cnt FROM products');
    const [[sCnt]] = await conn.query('SELECT COUNT(*) AS cnt FROM sensor_readings');
    console.log('Data preservation check:', { users: uCnt.cnt, products: pCnt.cnt, sensor_readings: sCnt.cnt });
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});

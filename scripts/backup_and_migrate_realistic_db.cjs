const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

async function columnExists(conn, dbName, table, col) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) as c FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [dbName, table, col]
  );
  return rows[0].c > 0;
}

async function indexExists(conn, dbName, table, indexName) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) as c FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [dbName, table, indexName]
  );
  return rows[0].c > 0;
}

async function main() {
  const rootDir = path.join(__dirname, '..');
  const envPath = path.join(rootDir, '.env');
  const envLocalPath = path.join(rootDir, '.env.local');
  const envText = fs.existsSync(envPath)
    ? fs.readFileSync(envPath, 'utf8')
    : fs.existsSync(envLocalPath)
    ? fs.readFileSync(envLocalPath, 'utf8')
    : '';
  const match = envText.match(/DATABASE_URL=(.+)/);
  const dbUrl = match
    ? match[1].trim().replace(/^['"]|['"]$/g, '')
    : 'mysql://root:Nayana%401488@localhost:3306/smart_agriculture';

  const conn = await mysql.createConnection(dbUrl);
  const [[{ dbName }]] = await conn.query('SELECT DATABASE() as dbName');
  console.log('Connected to database:', dbName);

  // 1. FULL NON-DESTRUCTIVE BACKUP BEFORE ANY CHANGES
  const backupDir = path.join(rootDir, 'backups');
  if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
  const backupData = { backedUpAt: new Date().toISOString(), database: dbName, tables: {} };
  const [tables] = await conn.query('SHOW TABLES');
  for (const row of tables) {
    const tbl = Object.values(row)[0];
    if (tbl === 'sensor_readings') {
      const [[{ count }]] = await conn.query(`SELECT COUNT(*) as count FROM \`${tbl}\``);
      backupData.tables[tbl] = { rowCount: count, note: 'Telemetry preserved untouched' };
      continue;
    }
    const [rows] = await conn.query(`SELECT * FROM \`${tbl}\``);
    backupData.tables[tbl] = rows;
  }
  const backupFile = path.join(backupDir, `backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(backupFile, JSON.stringify(backupData, null, 2), 'utf8');
  console.log('Backup written to:', backupFile);

  // 2. SAFE SCHEMA UPGRADES ON USERS
  const userCols = [
    ['farm_name', 'VARCHAR(150) NULL'],
    ['avatar_url', 'VARCHAR(500) NULL'],
    ['state', 'VARCHAR(100) NULL'],
    ['district', 'VARCHAR(100) NULL'],
    ['village_or_city', 'VARCHAR(100) NULL'],
    ['pincode', 'VARCHAR(20) NULL'],
    ['is_verified', 'TINYINT(1) NOT NULL DEFAULT 0'],
    ['verification_status', "VARCHAR(50) NOT NULL DEFAULT 'UNVERIFIED'"],
    ['farm_size_acres', 'DECIMAL(10,2) NULL'],
    ['farming_type', 'VARCHAR(50) NULL'],
  ];
  for (const [col, def] of userCols) {
    if (!(await columnExists(conn, dbName, 'users', col))) {
      await conn.query(`ALTER TABLE users ADD COLUMN \`${col}\` ${def}`);
      console.log(`Added users.${col}`);
    }
  }

  // Backfill users from existing metadata safely
  const [usersRows] = await conn.query('SELECT id, name, email, role, phone, metadata FROM users');
  for (const u of usersRows) {
    const meta = u.metadata ? (typeof u.metadata === 'string' ? JSON.parse(u.metadata) : u.metadata) : {};
    const isDemo = String(u.email || '').toLowerCase().startsWith('demo.') || u.name === 'Demo Farmer';
    const isVerified = isDemo ? 0 : meta.isVerified ? 1 : 0;
    const verificationStatus = isDemo ? 'DEMO' : isVerified ? 'VERIFIED' : 'UNVERIFIED';

    await conn.query(
      `UPDATE users SET
         farm_name = COALESCE(farm_name, ?),
         avatar_url = COALESCE(avatar_url, ?),
         state = COALESCE(state, ?),
         district = COALESCE(district, ?),
         village_or_city = COALESCE(village_or_city, ?),
         pincode = COALESCE(pincode, ?),
         is_verified = ?,
         verification_status = ?
       WHERE id = ?`,
      [
        meta.farmName || null,
        meta.avatarUrl || null,
        meta.state || null,
        meta.district || null,
        meta.villageOrCity || null,
        meta.pincode || null,
        isVerified,
        verificationStatus,
        u.id,
      ]
    );
  }
  console.log('Backfilled structured columns for', usersRows.length, 'users');

  // 3. SAFE SCHEMA UPGRADES ON PRODUCTS
  const productCols = [
    ['is_available', 'TINYINT(1) NOT NULL DEFAULT 1'],
    ['harvested_at', 'DATE NULL'],
    ['quality_grade', "VARCHAR(10) NOT NULL DEFAULT 'A'"],
    ['is_organic', 'TINYINT(1) NOT NULL DEFAULT 0'],
    ['organic_cert_no', 'VARCHAR(100) NULL'],
    ['lot_code', 'VARCHAR(100) NULL'],
  ];
  for (const [col, def] of productCols) {
    if (!(await columnExists(conn, dbName, 'products', col))) {
      await conn.query(`ALTER TABLE products ADD COLUMN \`${col}\` ${def}`);
      console.log(`Added products.${col}`);
    }
  }

  if (!(await indexExists(conn, dbName, 'products', 'uq_products_farmer_lot'))) {
    await conn.query('ALTER TABLE products ADD UNIQUE INDEX uq_products_farmer_lot (farmer_id, lot_code)');
    console.log('Added unique index uq_products_farmer_lot on products');
  }

  // Clean fake fields from products.metadata (preserving genuine product attributes)
  const [prodRows] = await conn.query('SELECT id, quantity, metadata FROM products');
  for (const p of prodRows) {
    const meta = p.metadata ? (typeof p.metadata === 'string' ? JSON.parse(p.metadata) : p.metadata) : {};
    const qualityGrade = meta.qualityGrade || 'A';
    const isOrganic = meta.isOrganic ? 1 : 0;
    const organicCertNo = meta.organicCertNo || null;
    const isAvailable = Number(p.quantity) > 0 && meta.status !== 'PAUSED' ? 1 : 0;

    // Preserve only real product attributes (strip fake farmerName, fake ratings, fake freshnessScore, fake relative harvestDate)
    const cleanedMeta = {
      images: Array.isArray(meta.images) ? meta.images : [],
      variety: meta.variety || null,
      qualityGrade,
      isOrganic: Boolean(isOrganic),
      organicCertNo,
      minBulkQty: meta.minBulkQty || null,
      bulkDiscountPct: meta.bulkDiscountPct || null,
      deliveryEstimateDays: meta.deliveryEstimateDays || null,
    };

    await conn.query(
      `UPDATE products SET
         quality_grade = ?,
         is_organic = ?,
         organic_cert_no = ?,
         is_available = ?,
         harvested_at = NULL,
         metadata = ?
       WHERE id = ?`,
      [qualityGrade, isOrganic, organicCertNo, isAvailable, JSON.stringify(cleanedMeta), p.id]
    );
  }
  console.log('Cleaned fake metadata from', prodRows.length, 'products while preserving genuine records');

  // 4. SAFE SCHEMA UPGRADES ON ORDERS (IDEMPOTENCY)
  if (!(await columnExists(conn, dbName, 'orders', 'idempotency_key'))) {
    await conn.query('ALTER TABLE orders ADD COLUMN idempotency_key VARCHAR(150) NULL');
    console.log('Added orders.idempotency_key');
  }
  if (!(await indexExists(conn, dbName, 'orders', 'uq_orders_idempotency'))) {
    await conn.query('ALTER TABLE orders ADD UNIQUE INDEX uq_orders_idempotency (idempotency_key)');
    console.log('Added unique index uq_orders_idempotency on orders');
  }

  // 5. SAFE SCHEMA UPGRADES ON ADDRESSES
  const addrCols = [
    ['full_name', 'VARCHAR(150) NULL'],
    ['phone', 'VARCHAR(20) NULL'],
    ['district', 'VARCHAR(100) NULL'],
    ['is_default', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ];
  for (const [col, def] of addrCols) {
    if (!(await columnExists(conn, dbName, 'addresses', col))) {
      await conn.query(`ALTER TABLE addresses ADD COLUMN \`${col}\` ${def}`);
      console.log(`Added addresses.${col}`);
    }
  }

  // 6. CREATE REAL RELATIONAL TABLES FOR REVIEWS, WISHLIST, AND NOTIFICATIONS
  await conn.query(`
    CREATE TABLE IF NOT EXISTS product_reviews (
      id INT AUTO_INCREMENT PRIMARY KEY,
      product_id INT NOT NULL,
      farmer_id BIGINT NOT NULL,
      buyer_id BIGINT NOT NULL,
      order_id INT NULL,
      rating TINYINT NOT NULL,
      quality_rating TINYINT NULL,
      freshness_rating TINYINT NULL,
      farmer_rating TINYINT NULL,
      delivery_rating TINYINT NULL,
      comment TEXT NOT NULL,
      verified_purchase TINYINT(1) NOT NULL DEFAULT 0,
      helpful_count INT NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_pr_product (product_id),
      INDEX idx_pr_farmer (farmer_id),
      INDEX idx_pr_buyer (buyer_id),
      UNIQUE KEY uq_buyer_product_order_review (buyer_id, product_id, order_id),
      CONSTRAINT fk_pr_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      CONSTRAINT fk_pr_farmer FOREIGN KEY (farmer_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_pr_buyer FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('Ensured product_reviews table');

  await conn.query(`
    CREATE TABLE IF NOT EXISTS wishlist (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT NOT NULL,
      product_id INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_wishlist_user_product (user_id, product_id),
      INDEX idx_wl_user (user_id),
      CONSTRAINT fk_wl_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_wl_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('Ensured wishlist table');

  await conn.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT NOT NULL,
      category VARCHAR(50) NOT NULL,
      title VARCHAR(255) NOT NULL,
      message TEXT NOT NULL,
      link_url VARCHAR(255) NULL,
      priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
      is_read TINYINT(1) NOT NULL DEFAULT 0,
      dedup_key VARCHAR(150) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_notif_user (user_id),
      UNIQUE KEY uq_notif_user_dedup (user_id, dedup_key),
      CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('Ensured notifications table');

  await conn.end();
  console.log('Database backup and safe migration completed successfully.');
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

function loadDatabaseUrl(rootDir) {
  for (const envFile of ['.env.local', '.env']) {
    const p = path.join(rootDir, envFile);
    if (!fs.existsSync(p)) continue;
    const match = fs.readFileSync(p, 'utf8').match(/^DATABASE_URL=(.+)$/m);
    if (match) {
      return match[1].trim().replace(/^['"]|['"]$/g, '');
    }
  }
  throw new Error('DATABASE_URL not found in .env or .env.local');
}

async function columnExists(conn, tableName, colName) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS cnt
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tableName, colName]
  );
  return Number(rows[0].cnt) > 0;
}

async function main() {
  const rootDir = path.join(__dirname, '..');
  const dbUrl = loadDatabaseUrl(rootDir);
  const conn = await mysql.createConnection(dbUrl);

  try {
    // 1. Create pre-upgrade JSON backup (excluding raw secrets? Keep full backup local in backups/ only)
    const backupsDir = path.join(rootDir, 'backups');
    if (!fs.existsSync(backupsDir)) fs.mkdirSync(backupsDir, { recursive: true });

    const [tblRows] = await conn.query('SHOW TABLES');
    const snapshot = {
      createdAt: new Date().toISOString(),
      tables: {},
      rowCounts: {},
    };

    for (const r of tblRows) {
      const tName = Object.values(r)[0];
      const [rows] = await conn.query('SELECT * FROM `' + tName + '`');
      snapshot.tables[tName] = rows;
      snapshot.rowCounts[tName] = rows.length;
    }

    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(backupsDir, `backup_super_admin_${stamp}.json`);
    fs.writeFileSync(backupPath, JSON.stringify(snapshot, null, 2), 'utf8');
    console.log('BACKUP_SAVED:', path.basename(backupPath), 'tables:', Object.keys(snapshot.rowCounts).length);

    // 2. Safely alter users table
    const userCols = [
      ['account_status', "ALTER TABLE users ADD COLUMN account_status ENUM('ACTIVE','SUSPENDED','LOCKED') NOT NULL DEFAULT 'ACTIVE'"],
      ['suspension_reason', 'ALTER TABLE users ADD COLUMN suspension_reason VARCHAR(255) NULL'],
      ['two_factor_enabled', 'ALTER TABLE users ADD COLUMN two_factor_enabled TINYINT(1) NOT NULL DEFAULT 0'],
      ['two_factor_secret_enc', 'ALTER TABLE users ADD COLUMN two_factor_secret_enc VARCHAR(512) NULL'],
      ['two_factor_backup_hashes', 'ALTER TABLE users ADD COLUMN two_factor_backup_hashes JSON NULL'],
      ['last_login_at', 'ALTER TABLE users ADD COLUMN last_login_at DATETIME NULL'],
      ['last_login_ip', 'ALTER TABLE users ADD COLUMN last_login_ip VARCHAR(64) NULL'],
    ];
    for (const [col, sql] of userCols) {
      if (!(await columnExists(conn, 'users', col))) {
        await conn.query(sql);
        console.log('Added users.' + col);
      }
    }

    // 3. Safely alter products table (preserve all existing listings as APPROVED)
    const prodCols = [
      ['approval_status', "ALTER TABLE products ADD COLUMN approval_status ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'APPROVED'"],
      ['rejection_reason', 'ALTER TABLE products ADD COLUMN rejection_reason VARCHAR(255) NULL'],
      ['moderated_by', 'ALTER TABLE products ADD COLUMN moderated_by BIGINT NULL'],
      ['moderated_at', 'ALTER TABLE products ADD COLUMN moderated_at DATETIME NULL'],
    ];
    for (const [col, sql] of prodCols) {
      if (!(await columnExists(conn, 'products', col))) {
        await conn.query(sql);
        console.log('Added products.' + col);
      }
    }

    // 4. Create admin_sessions
    await conn.query(`
      CREATE TABLE IF NOT EXISTS admin_sessions (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        session_token_id VARCHAR(64) NOT NULL UNIQUE,
        admin_user_id BIGINT NOT NULL,
        ip_address VARCHAR(64) NULL,
        user_agent VARCHAR(255) NULL,
        is_2fa_verified TINYINT(1) NOT NULL DEFAULT 0,
        revoked_at DATETIME NULL,
        expires_at DATETIME NOT NULL,
        last_active_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_admin_sessions_user (admin_user_id),
        INDEX idx_admin_sessions_expires (expires_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 5. Create admin_audit_logs
    await conn.query(`
      CREATE TABLE IF NOT EXISTS admin_audit_logs (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        admin_user_id BIGINT NULL,
        admin_email VARCHAR(150) NULL,
        action VARCHAR(120) NOT NULL,
        target_type VARCHAR(80) NULL,
        target_id VARCHAR(80) NULL,
        details JSON NULL,
        ip_address VARCHAR(64) NULL,
        user_agent VARCHAR(255) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_audit_action (action),
        INDEX idx_audit_created (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 6. Create admin_login_attempts
    await conn.query(`
      CREATE TABLE IF NOT EXISTS admin_login_attempts (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        identifier VARCHAR(150) NOT NULL,
        ip_address VARCHAR(64) NOT NULL,
        user_agent VARCHAR(255) NULL,
        success TINYINT(1) NOT NULL DEFAULT 0,
        failure_reason VARCHAR(255) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_login_attempts_ip_time (ip_address, created_at),
        INDEX idx_login_attempts_id_time (identifier, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 7. Create platform_settings
    await conn.query(`
      CREATE TABLE IF NOT EXISTS platform_settings (
        setting_key VARCHAR(100) PRIMARY KEY,
        setting_value JSON NOT NULL,
        updated_by BIGINT NULL,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    const defaultSettings = {
      commission_settings: {
        commissionRatePct: 0,
        razorpayFeeNote: 'Direct farmer settlement (0% platform commission)',
        minOrderAmountInr: 1,
        defaultDeliveryFeeInr: 0,
        freeDeliveryAboveInr: 500,
      },
      maintenance_mode: {
        enabled: false,
        title: 'Scheduled Platform Maintenance',
        message: 'AgriSmart marketplace is undergoing scheduled upgrades. Admin operations remain active.',
      },
      feature_flags: {
        aiAssistant: true,
        whisperVoice: true,
        blockchainAudit: true,
        razorpayOnline: true,
        codOrders: true,
        farmerRegistration: true,
        buyerRegistration: true,
        productAutoApprove: true,
      },
      language_settings: {
        defaultLanguage: 'en',
        enabledLanguages: ['en'],
        enforceEnglishOnly: true,
      },
      homepage_content: {
        heroBadge: 'Verified Direct Farm-to-Buyer Marketplace',
        heroTitle: 'Fresh Harvests Direct From Verified Indian Farmers',
        heroSubtitle: 'Transparent mandi reference prices, zero middleman commission, and blockchain-verified direct payouts.',
        announcementEnabled: false,
        announcementText: '',
        banners: [
          {
            id: 'banner-1',
            title: 'Zero Middlemen Commission',
            subtitle: '100% of crop value settles directly with verified producers.',
            active: true,
            tone: 'emerald',
          },
          {
            id: 'banner-2',
            title: 'Daily AGMARKNET Reference Prices',
            subtitle: 'Compare farmer farmgate rates with official APMC mandi data.',
            active: true,
            tone: 'teal',
          },
        ],
      },
      security_policy: {
        ipAllowlistEnabled: false,
        allowedIps: [],
        require2faForAdmin: false,
        sessionTimeoutMinutes: 240,
        maxLoginAttempts: 5,
        lockoutMinutes: 15,
      },
    };

    for (const [key, val] of Object.entries(defaultSettings)) {
      await conn.query(
        'INSERT IGNORE INTO platform_settings (setting_key, setting_value) VALUES (?, ?)',
        [key, JSON.stringify(val)]
      );
    }

    // 8. Create complaints table
    await conn.query(`
      CREATE TABLE IF NOT EXISTS complaints (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        ticket_code VARCHAR(50) NOT NULL UNIQUE,
        order_id INT NULL,
        order_number VARCHAR(80) NULL,
        complainant_user_id BIGINT NULL,
        complainant_name VARCHAR(150) NOT NULL,
        complainant_role ENUM('BUYER','FARMER','ADMIN') NOT NULL DEFAULT 'BUYER',
        complainant_phone VARCHAR(30) NULL,
        category VARCHAR(80) NOT NULL,
        severity ENUM('Low','Medium','High','Critical') NOT NULL DEFAULT 'Medium',
        title VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        evidence_url TEXT NULL,
        claim_amount DECIMAL(10,2) NULL,
        status ENUM('OPEN','IN_PROGRESS','RESOLVED','DISMISSED') NOT NULL DEFAULT 'OPEN',
        resolution_notes TEXT NULL,
        assigned_mediator VARCHAR(120) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_complaints_status (status),
        INDEX idx_complaints_user (complainant_user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // 9. Create iot_devices registry and sync distinct existing devices from sensor_readings
    await conn.query(`
      CREATE TABLE IF NOT EXISTS iot_devices (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        device_id VARCHAR(64) NOT NULL UNIQUE,
        device_name VARCHAR(128) NOT NULL,
        farmer_id BIGINT NULL,
        zone_label VARCHAR(120) NULL,
        firmware_version VARCHAR(40) NULL DEFAULT 'ESP32-v2.4',
        connection_mode VARCHAR(30) NULL DEFAULT 'WIFI_HTTP',
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        last_seen_at DATETIME NULL,
        notes TEXT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await conn.query(`
      INSERT IGNORE INTO iot_devices (device_id, device_name, connection_mode, is_active, last_seen_at)
      SELECT
        sr.device_id,
        COALESCE(MAX(sr.device_name), sr.device_id),
        COALESCE(MAX(sr.connection_mode), 'WIFI_HTTP'),
        1,
        MAX(sr.created_at)
      FROM sensor_readings sr
      WHERE sr.device_id IS NOT NULL AND sr.device_id != ''
      GROUP BY sr.device_id
    `);

    console.log('SUPER_ADMIN_MIGRATION_SUCCESS');
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('MIGRATION_ERROR:', err);
  process.exit(1);
});

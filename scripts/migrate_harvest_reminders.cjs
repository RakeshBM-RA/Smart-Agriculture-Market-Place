const mysql = require('mysql2/promise');

async function migrate() {
  const pool = mysql.createPool(
    process.env.DATABASE_URL || 'mysql://root:Nayana%401488@localhost:3306/smart_agriculture'
  );

  const sql = `
    CREATE TABLE IF NOT EXISTS harvest_reminders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL DEFAULT 1,
      crop_name VARCHAR(150) NOT NULL,
      crop_variety VARCHAR(100) NULL,
      field_name VARCHAR(150) NOT NULL,
      planting_date DATE NOT NULL,
      expected_harvest_date DATE NOT NULL,
      reminder_date DATE NOT NULL,
      schedule_type VARCHAR(50) NOT NULL DEFAULT 'ON_HARVEST',
      status ENUM('SCHEDULED', 'SENT', 'ACKNOWLEDGED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
      notes TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_harvest_reminder (user_id, crop_name, planting_date, schedule_type)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `;

  await pool.query(sql);
  console.log('harvest_reminders table created / verified successfully.');

  // Insert initial reminder if none exists
  const [existing] = await pool.query('SELECT COUNT(*) as cnt FROM harvest_reminders');
  if (existing[0].cnt === 0) {
    await pool.query(`
      INSERT IGNORE INTO harvest_reminders 
      (user_id, crop_name, crop_variety, field_name, planting_date, expected_harvest_date, reminder_date, schedule_type, status, notes)
      VALUES
      (1, 'Hybrid Red Tomatoes', 'Arka Rakshak', 'Field Block A - West Terraces', '2026-06-15', '2026-09-22', '2026-09-20', '2_DAYS_BEFORE', 'SCHEDULED', 'Inspect fruit firmness, prepare sanitised picking crates, and book local transit truck.')
    `);
    console.log('Inserted baseline initial reminder.');
  }

  const [rows] = await pool.query('SELECT * FROM harvest_reminders');
  console.log('Current harvest reminders count:', rows.length);
  console.log('Sample reminder:', rows[0]);

  await pool.end();
}

migrate().catch(console.error);

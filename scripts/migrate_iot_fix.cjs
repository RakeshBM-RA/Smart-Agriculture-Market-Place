const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

function loadEnvUri() {
  const envPaths = [
    path.join(process.cwd(), '.env.local'),
    path.join(process.cwd(), '.env'),
  ];
  for (const p of envPaths) {
    if (fs.existsSync(p)) {
      const content = fs.readFileSync(p, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const match = line.match(/^\s*DATABASE_URL\s*=\s*["']?(.+?)["']?\s*$/);
        if (match && match[1].startsWith('mysql://')) {
          return match[1];
        }
      }
    }
  }
  return 'mysql://root:Nayana%401488@localhost:3306/smart_agriculture';
}

async function main() {
  const uri = loadEnvUri();
  const conn = await mysql.createConnection({ uri });

  try {
    console.log('Connected to MySQL for safe IoT schema migration.');

    // 1. Backup existing sensor_readings and iot_devices
    const [readings] = await conn.query('SELECT * FROM sensor_readings ORDER BY id ASC');
    let devices = [];
    const [tables] = await conn.query("SHOW TABLES LIKE 'iot_devices'");
    const hasIotDevices = Array.isArray(tables) && tables.length > 0;
    if (hasIotDevices) {
      const [devRows] = await conn.query('SELECT * FROM iot_devices');
      devices = devRows;
    }

    const backupDir = path.join(process.cwd(), 'backups');
    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(backupDir, `iot_backup_${stamp}.json`);
    fs.writeFileSync(
      backupFile,
      JSON.stringify({ backedUpAt: new Date().toISOString(), sensor_readings: readings, iot_devices: devices }, null, 2),
      'utf8'
    );
    console.log(`Backup written: ${backupFile} (${readings.length} readings, ${devices.length} devices)`);

    // 2. Inspect sensor_readings columns
    const [cols] = await conn.query('SHOW COLUMNS FROM sensor_readings');
    const colMap = new Map(cols.map((c) => [c.Field, c]));

    if (!colMap.has('firmware_version')) {
      await conn.query('ALTER TABLE sensor_readings ADD COLUMN firmware_version VARCHAR(40) NULL AFTER device_name');
      console.log('Added column sensor_readings.firmware_version');
    }

    if (!colMap.has('uptime_ms')) {
      await conn.query('ALTER TABLE sensor_readings ADD COLUMN uptime_ms BIGINT NULL AFTER is_live_hardware');
      console.log('Added column sensor_readings.uptime_ms');
    }

    // Ensure ph_status & soil_condition accept 'calibration_required', 'Dry', etc., and NULL safely
    await conn.query('ALTER TABLE sensor_readings MODIFY COLUMN ph_status VARCHAR(40) NULL');
    await conn.query('ALTER TABLE sensor_readings MODIFY COLUMN soil_condition VARCHAR(40) NULL');
    await conn.query('ALTER TABLE sensor_readings MODIFY COLUMN battery_pct DECIMAL(5,2) NULL DEFAULT NULL');
    console.log('Updated ph_status, soil_condition, battery_pct column definitions safely.');

    // Add index for fast device lookup if missing
    const [indexes] = await conn.query('SHOW INDEX FROM sensor_readings');
    const hasDeviceIdx = indexes.some((i) => i.Key_name === 'idx_sensor_device_live_time');
    if (!hasDeviceIdx) {
      await conn.query('CREATE INDEX idx_sensor_device_live_time ON sensor_readings (device_id, is_live_hardware, created_at, id)');
      console.log('Created index idx_sensor_device_live_time on sensor_readings.');
    }

    // 3. Non-destructively tag frontend test-button injected packets (28.5C / 62% RH / 54% soil) as SIMULATED
    const [tagRes] = await conn.query(
      `UPDATE sensor_readings
       SET is_live_hardware = 0, connection_mode = 'SIMULATED'
       WHERE id >= 1956
         AND is_live_hardware = 1
         AND device_id = 'esp32-agri-01'
         AND dht22_temp_c = 28.50
         AND dht22_humidity_pct = 62.00
         AND soil_moisture_pct = 54.00
         AND battery_pct = 98.00`
    );
    console.log(`Tagged ${tagRes.affectedRows} frontend button-simulated rows as SIMULATED (preserved without deletion).`);

    // 4. Inspect latest live hardware row after tagging
    const [latestLive] = await conn.query(
      `SELECT id, device_id, device_name, firmware_version, uptime_ms, dht22_temp_c, dht22_humidity_pct, probe_temp_c,
              rain_detected, rain_raw_adc, soil_moisture_pct, soil_moisture_raw_adc, soil_condition,
              ph_value, ph_raw_adc, ph_status, battery_pct, signal_rssi, is_live_hardware, connection_mode, created_at
       FROM sensor_readings
       WHERE device_id = 'esp32-agri-01' AND is_live_hardware = 1
       ORDER BY created_at DESC, id DESC
       LIMIT 3`
    );
    console.log('Top 3 real hardware rows for esp32-agri-01:', JSON.stringify(latestLive, null, 2));
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Migration error:', err);
  process.exit(1);
});

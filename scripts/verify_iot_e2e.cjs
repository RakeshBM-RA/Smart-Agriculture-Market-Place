const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

function loadEnvUri() {
  const envPaths = [path.join(process.cwd(), '.env.local'), path.join(process.cwd(), '.env')];
  for (const p of envPaths) {
    if (fs.existsSync(p)) {
      const content = fs.readFileSync(p, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const match = line.match(/^\s*DATABASE_URL\s*=\s*["']?(.+?)["']?\s*$/);
        if (match && match[1].startsWith('mysql://')) return match[1];
      }
    }
  }
  return 'mysql://root:Nayana%401488@localhost:3306/smart_agriculture';
}

const REFERENCE_PAYLOAD = {
  device_id: 'esp32-agri-01',
  device_name: 'ESP32 Precision Station',
  firmware_version: 'v3.0.0-http',
  connection_mode: 'WIFI_HTTP',
  is_live_hardware: 1,
  uptime_ms: 48560,
  signal_rssi: -61,
  dht22_temp_c: 32,
  dht22_humidity_pct: 65.4,
  probe_temp_c: null,
  rain_detected: 0,
  rain_raw_adc: 4095,
  soil_moisture_pct: 0,
  soil_moisture_raw_adc: 4095,
  soil_condition: 'Dry',
  ph_raw_adc: 1704,
  ph_value: null,
  ph_status: 'calibration_required',
};

function assertEq(name, actual, expected, results) {
  const pass = Object.is(actual, expected) || (actual == null && expected == null);
  results.push({ field: name, expected, actual, pass });
  if (!pass) {
    console.error(`FAIL [${name}]: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

async function main() {
  const baseUrl = process.env.TEST_BASE_URL || 'http://10.138.168.243:3000';
  const uri = loadEnvUri();
  const conn = await mysql.createConnection({ uri });
  const results = [];
  let insertedId = null;

  try {
    console.log(`Testing against server: ${baseUrl}`);

    // 1. POST exact ESP32 v3.0.0-http payload
    const postRes = await fetch(`${baseUrl}/api/iot/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(REFERENCE_PAYLOAD),
    });
    const postJson = await postRes.json();
    assertEq('POST status', postRes.status, 200, results);
    assertEq('POST success', postJson.success, true, results);
    insertedId = postJson.readingId;

    // 2. Inspect MySQL row directly
    const [dbRows] = await conn.query('SELECT * FROM sensor_readings WHERE id = ?', [insertedId]);
    const dbRow = dbRows[0];
    assertEq('MySQL device_id', dbRow.device_id, 'esp32-agri-01', results);
    assertEq('MySQL firmware_version', dbRow.firmware_version, 'v3.0.0-http', results);
    assertEq('MySQL uptime_ms', Number(dbRow.uptime_ms), 48560, results);
    assertEq('MySQL signal_rssi', Number(dbRow.signal_rssi), -61, results);
    assertEq('MySQL battery_pct', dbRow.battery_pct, null, results);
    assertEq('MySQL dht22_temp_c', Number(dbRow.dht22_temp_c), 32, results);
    assertEq('MySQL dht22_humidity_pct', Number(dbRow.dht22_humidity_pct), 65.4, results);
    assertEq('MySQL probe_temp_c', dbRow.probe_temp_c, null, results);
    assertEq('MySQL rain_detected', Number(dbRow.rain_detected), 0, results);
    assertEq('MySQL rain_raw_adc', Number(dbRow.rain_raw_adc), 4095, results);
    assertEq('MySQL soil_moisture_pct', Number(dbRow.soil_moisture_pct), 0, results);
    assertEq('MySQL soil_moisture_raw_adc', Number(dbRow.soil_moisture_raw_adc), 4095, results);
    assertEq('MySQL soil_condition', dbRow.soil_condition, 'Dry', results);
    assertEq('MySQL ph_raw_adc', Number(dbRow.ph_raw_adc), 1704, results);
    assertEq('MySQL ph_value', dbRow.ph_value, null, results);
    assertEq('MySQL ph_status', dbRow.ph_status, 'calibration_required', results);

    // 3. GET /api/iot/live?deviceId=esp32-agri-01
    const liveRes = await fetch(`${baseUrl}/api/iot/live?deviceId=esp32-agri-01`, { cache: 'no-store' });
    const liveJson = await liveRes.json();
    assertEq('LIVE HTTP status', liveRes.status, 200, results);
    assertEq('LIVE connectionStatus', liveJson.connectionStatus, 'ONLINE', results);
    assertEq('LIVE deviceId', liveJson.deviceId, 'esp32-agri-01', results);
    assertEq('LIVE firmwareVersion', liveJson.firmwareVersion, 'v3.0.0-http', results);
    assertEq('LIVE uptimeMs', liveJson.uptimeMs, 48560, results);
    assertEq('LIVE signalRssi', liveJson.signalRssi, -61, results);
    assertEq('LIVE batteryPct', liveJson.batteryPct, null, results);
    assertEq('LIVE dht22Temp', liveJson.sensors.temperature.value, 32, results);
    assertEq('LIVE dht22Humidity', liveJson.sensors.humidity.value, 65.4, results);
    assertEq('LIVE probeTemp value', liveJson.sensors.temperatureSoil.value, null, results);
    assertEq('LIVE probeTemp status', liveJson.sensors.temperatureSoil.status, 'UNAVAILABLE', results);
    assertEq('LIVE rainDetection rawValue', liveJson.sensors.rainDetection.rawValue, 0, results);
    assertEq('LIVE rainDetection label', liveJson.sensors.rainDetection.value, 'No Rain', results);
    assertEq('LIVE rainDetection rawAdc', liveJson.sensors.rainDetection.rawAdc, 4095, results);
    assertEq('LIVE soilMoisture value', liveJson.sensors.soilMoisture.value, 0, results);
    assertEq('LIVE soilMoisture rawAdc', liveJson.sensors.soilMoisture.rawAdc, 4095, results);
    assertEq('LIVE soilMoisture condition', liveJson.sensors.soilMoisture.condition, 'Dry', results);
    assertEq('LIVE ph value', liveJson.sensors.phSoil.value, null, results);
    assertEq('LIVE ph rawAdc', liveJson.sensors.phSoil.rawAdc, 1704, results);
    assertEq('LIVE ph status', liveJson.sensors.phSoil.status, 'CALIBRATION_REQUIRED', results);
    assertEq('LIVE phStatus text', liveJson.sensors.phSoil.phStatus, 'calibration_required', results);

    // 4. GET /api/iot/history?deviceId=esp32-agri-01&range=1h
    const histRes = await fetch(`${baseUrl}/api/iot/history?deviceId=esp32-agri-01&range=1h`, { cache: 'no-store' });
    const histJson = await histRes.json();
    assertEq('HISTORY HTTP status', histRes.status, 200, results);
    const point = histJson.data.find((p) => p.id === insertedId);
    assertEq('HISTORY contains test reading', Boolean(point), true, results);
    if (point) {
      assertEq('HISTORY probeTemp is null', point.probeTemp, null, results);
      assertEq('HISTORY phValue is null', point.phValue, null, results);
      assertEq('HISTORY soilMoisture is 0', point.soilMoisture, 0, results);
      assertEq('HISTORY rainDetected is 0', point.rainDetected, 0, results);
    }

    // 5. Simulate DELAYED (45s old) & OFFLINE (5m old) safely on this temporary test row
    await conn.query('UPDATE sensor_readings SET created_at = NOW() - INTERVAL 45 SECOND WHERE id = ?', [insertedId]);
    const delayedRes = await fetch(`${baseUrl}/api/iot/live?deviceId=esp32-agri-01`, { cache: 'no-store' });
    const delayedJson = await delayedRes.json();
    assertEq('DELAYED status at 45s', delayedJson.connectionStatus, 'DELAYED', results);
    assertEq('DELAYED isStale', delayedJson.isStale, true, results);
    assertEq('DELAYED preserves temp', delayedJson.sensors.temperature.value, 32, results);

    await conn.query('UPDATE sensor_readings SET created_at = NOW() - INTERVAL 5 MINUTE WHERE id = ?', [insertedId]);
    const offlineRes = await fetch(`${baseUrl}/api/iot/live?deviceId=esp32-agri-01`, { cache: 'no-store' });
    const offlineJson = await offlineRes.json();
    assertEq('OFFLINE status at 5m', offlineJson.connectionStatus, 'OFFLINE', results);
    assertEq('OFFLINE preserves last temp', offlineJson.sensors.temperature.value, 32, results);

    // 6. Verify page routes return HTTP 200
    for (const route of ['/farmer/iot', '/sensors', '/iot', '/farmer/iot-alerts', '/farmer']) {
      const pageRes = await fetch(`${baseUrl}${route}`);
      assertEq(`Route ${route} HTTP 200`, pageRes.status, 200, results);
    }

    const failed = results.filter((r) => !r.pass);
    console.log(`\nE2E Verification Summary: ${results.length - failed.length}/${results.length} checks passed.`);
    console.log('RESULTS_JSON=' + JSON.stringify(results));
    if (failed.length > 0) process.exitCode = 1;
  } finally {
    if (insertedId) {
      await conn.query('DELETE FROM sensor_readings WHERE id = ?', [insertedId]);
      console.log(`Cleaned up temporary E2E test row id=${insertedId} cleanly.`);
    }
    await conn.end();
  }
}

main().catch((err) => {
  console.error('E2E verification failed:', err);
  process.exit(1);
});

import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { telemetryTracker } from '@/lib/services/telemetryTracker';

interface ValidationResult {
  value: number | null;
  error?: string;
}

function validateBoundedNumber(
  raw: any,
  min: number,
  max: number,
  fieldName: string
): ValidationResult {
  if (raw === undefined || raw === null || raw === '') {
    return { value: null };
  }
  const num = Number(raw);
  if (isNaN(num) || !isFinite(num)) {
    return { value: null, error: `${fieldName} must be a valid finite number` };
  }
  if (num < min || num > max) {
    return { value: null, error: `${fieldName} (${num}) is out of acceptable physical range [${min}, ${max}]` };
  }
  return { value: num };
}

export async function POST(req: NextRequest) {
  let body: any = null;

  // 1. JSON parsing & body validation
  try {
    body = await req.json();
  } catch (parseError: any) {
    return NextResponse.json(
      {
        success: false,
        error: 'Malformed JSON payload: request body could not be parsed as valid JSON',
      },
      { status: 400 }
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json(
      {
        success: false,
        error: 'Invalid request body: expected a JSON object',
      },
      { status: 400 }
    );
  }

  // 2. Device identification validation
  const deviceId = body.device_id || body.deviceId;
  if (!deviceId || typeof deviceId !== 'string' || deviceId.trim().length === 0) {
    return NextResponse.json(
      {
        success: false,
        error: 'Missing or invalid required field: "device_id" must be a non-empty string',
      },
      { status: 400 }
    );
  }

  const sanitizedDeviceId = deviceId.trim().slice(0, 64);
  const rawDeviceName = body.device_name ?? body.deviceName;
  const deviceName =
    typeof rawDeviceName === 'string' && rawDeviceName.trim().length > 0
      ? rawDeviceName.trim().slice(0, 128)
      : 'ESP32 Precision Station';
  const rawFirmwareVersion = body.firmware_version ?? body.firmwareVersion;
  const firmwareVersion =
    typeof rawFirmwareVersion === 'string' && rawFirmwareVersion.trim().length > 0
      ? rawFirmwareVersion.trim().slice(0, 40)
      : null;
  const isLiveHardware =
    body.is_live_hardware !== undefined && body.is_live_hardware !== null
      ? Number(body.is_live_hardware)
        ? 1
        : 0
      : 1;
  const connectionMode = (body.connection_mode ?? body.connectionMode ?? 'WIFI_HTTP').toString().toUpperCase();
  const validModes = ['WIFI_HTTP', 'USB_SERIAL', 'MQTT', 'SIMULATED'];
  const sanitizedConnectionMode = validModes.includes(connectionMode) ? connectionMode : 'WIFI_HTTP';

  // 3. Sensor values extraction & validation (strict null/undefined checks; preserve numeric 0)
  const validationErrors: string[] = [];

  const rawUptimeMs = body.uptime_ms ?? body.uptimeMs ?? null;
  const uptimeCheck = validateBoundedNumber(rawUptimeMs, 0, 999999999999, 'uptime_ms');
  if (uptimeCheck.error) validationErrors.push(uptimeCheck.error);
  const uptimeMs = uptimeCheck.value !== null ? Math.trunc(uptimeCheck.value) : null;

  // A. DHT22 Ambient Temperature (-40°C to 80°C)
  const rawDhtTemp = body.dht22_temp_c ?? body.sensors?.dht22?.temp_c ?? body.dht22?.temp ?? null;
  const dhtTempCheck = validateBoundedNumber(rawDhtTemp, -40.0, 80.0, 'dht22_temp_c');
  if (dhtTempCheck.error) validationErrors.push(dhtTempCheck.error);
  const dhtTemp = dhtTempCheck.value;

  // B. DHT22 Ambient Humidity (0% to 100%)
  const rawDhtHum = body.dht22_humidity_pct ?? body.sensors?.dht22?.humidity_pct ?? body.dht22?.humidity ?? null;
  const dhtHumCheck = validateBoundedNumber(rawDhtHum, 0.0, 100.0, 'dht22_humidity_pct');
  if (dhtHumCheck.error) validationErrors.push(dhtHumCheck.error);
  const dhtHumidity = dhtHumCheck.value;

  // C. DS18B20 Temperature Probe (-55°C to 125°C)
  const rawProbeTemp = body.probe_temp_c ?? body.sensors?.temp_probe?.temp_c ?? body.temp_probe?.temp ?? body.probeTemp ?? null;
  const probeTempCheck = validateBoundedNumber(rawProbeTemp, -55.0, 125.0, 'probe_temp_c');
  if (probeTempCheck.error) validationErrors.push(probeTempCheck.error);
  const probeTemp = probeTempCheck.value;

  // D. Rain Detector (ADC: 0 to 4095)
  const rawRainAdc = body.rain_raw_adc ?? body.sensors?.rain?.raw_adc ?? body.rainRaw ?? null;
  const rainAdcCheck = validateBoundedNumber(rawRainAdc, 0, 4095, 'rain_raw_adc');
  if (rainAdcCheck.error) validationErrors.push(rainAdcCheck.error);
  const rainRaw = rainAdcCheck.value !== null ? Math.round(rainAdcCheck.value) : null;

  const rawRainDetected =
    body.rain_detected !== undefined
      ? body.rain_detected
      : body.sensors?.rain?.detected !== undefined
      ? body.sensors.rain.detected
      : null;
  let rainDetected: number | null = null;
  if (rawRainDetected !== null && rawRainDetected !== undefined && rawRainDetected !== '') {
    if (typeof rawRainDetected === 'boolean') {
      rainDetected = rawRainDetected ? 1 : 0;
    } else {
      const rainDetNum = Number(rawRainDetected);
      if (isNaN(rainDetNum) || !isFinite(rainDetNum)) {
        validationErrors.push('rain_detected must be a boolean or integer (0 or 1)');
      } else {
        rainDetected = rainDetNum ? 1 : 0;
      }
    }
  }

  // E. pH Sensor (0.0 to 14.0 pH, ADC 0 to 4095)
  // Preserve ph_value: null and ph_status: "calibration_required" faithfully — NEVER compute uncalibrated pH.
  const rawPhVal = body.ph_value ?? body.sensors?.ph?.ph_value ?? body.phValue ?? null;
  const phValCheck = validateBoundedNumber(rawPhVal, 0.0, 14.0, 'ph_value');
  if (phValCheck.error) validationErrors.push(phValCheck.error);
  const phVal = phValCheck.value;

  const rawPhAdc = body.ph_raw_adc ?? body.sensors?.ph?.raw_adc ?? body.phRaw ?? null;
  const phAdcCheck = validateBoundedNumber(rawPhAdc, 0, 4095, 'ph_raw_adc');
  if (phAdcCheck.error) validationErrors.push(phAdcCheck.error);
  const phRaw = phAdcCheck.value !== null ? Math.round(phAdcCheck.value) : null;

  const rawPhStatus = body.ph_status ?? body.sensors?.ph?.status ?? null;
  let phStatus: string | null =
    typeof rawPhStatus === 'string' && rawPhStatus.trim().length > 0
      ? rawPhStatus.trim().toLowerCase().slice(0, 40)
      : null;
  if (phVal !== null && !phStatus) {
    if (phVal < 6.5) phStatus = 'acidic';
    else if (phVal > 7.5) phStatus = 'alkaline';
    else phStatus = 'neutral';
  }

  // F. Soil Moisture Sensor (0.0% to 100.0%, ADC 0 to 4095)
  // Preserve exact 0% and null — NEVER fallback or recalculate over raw ADC.
  const rawSoilMoist = body.soil_moisture_pct ?? body.sensors?.soil_moisture?.moisture_pct ?? body.soilMoisturePct ?? null;
  const soilMoistCheck = validateBoundedNumber(rawSoilMoist, 0.0, 100.0, 'soil_moisture_pct');
  if (soilMoistCheck.error) validationErrors.push(soilMoistCheck.error);
  const soilMoisture = soilMoistCheck.value;

  const rawSoilAdc = body.soil_moisture_raw_adc ?? body.sensors?.soil_moisture?.raw_adc ?? body.soilRaw ?? null;
  const soilAdcCheck = validateBoundedNumber(rawSoilAdc, 0, 4095, 'soil_moisture_raw_adc');
  if (soilAdcCheck.error) validationErrors.push(soilAdcCheck.error);
  const soilMoistureRaw = soilAdcCheck.value !== null ? Math.round(soilAdcCheck.value) : null;

  const rawSoilCondition = body.soil_condition ?? body.sensors?.soil_moisture?.condition ?? null;
  let soilCondition: string | null =
    typeof rawSoilCondition === 'string' && rawSoilCondition.trim().length > 0
      ? rawSoilCondition.trim().slice(0, 40)
      : null;
  if (!soilCondition && soilMoisture !== null) {
    if (soilMoisture < 30) soilCondition = 'Dry';
    else if (soilMoisture < 45) soilCondition = 'Low';
    else if (soilMoisture <= 70) soilCondition = 'Optimal';
    else if (soilMoisture <= 85) soilCondition = 'High';
    else soilCondition = 'Excessive';
  }

  // G. Battery & Signal RSSI (strictly nullable when omitted — NO fake 98% or -60 dBm defaults)
  const batteryCheck = validateBoundedNumber(body.battery_pct ?? body.batteryPct ?? null, 0.0, 100.0, 'battery_pct');
  if (batteryCheck.error) validationErrors.push(batteryCheck.error);
  const batteryPct = batteryCheck.value;

  const signalCheck = validateBoundedNumber(body.signal_rssi ?? body.signalRssi ?? null, -130, 0, 'signal_rssi');
  if (signalCheck.error) validationErrors.push(signalCheck.error);
  const signalRssi = signalCheck.value !== null ? Math.round(signalCheck.value) : null;

  // 4. Check for validation errors
  if (validationErrors.length > 0) {
    return NextResponse.json(
      {
        success: false,
        error: 'Validation failed for one or more sensor readings',
        details: validationErrors,
      },
      { status: 400 }
    );
  }

  // 5. Ensure at least one actual sensor reading or measurement is present
  const hasSensorReading =
    dhtTemp !== null ||
    dhtHumidity !== null ||
    probeTemp !== null ||
    rainDetected !== null ||
    rainRaw !== null ||
    phVal !== null ||
    phRaw !== null ||
    soilMoisture !== null ||
    soilMoistureRaw !== null;

  if (!hasSensorReading) {
    return NextResponse.json(
      {
        success: false,
        error: 'Payload rejected: must contain at least one valid sensor measurement or raw ADC reading',
      },
      { status: 400 }
    );
  }

  // 6. Database persistence (MySQL)
  try {
    const pool = getDbPool();
    const query = `
      INSERT INTO sensor_readings (
        device_id, device_name, firmware_version, dht22_temp_c, dht22_humidity_pct, probe_temp_c,
        rain_detected, rain_raw_adc, ph_value, ph_raw_adc, ph_status,
        soil_moisture_pct, soil_moisture_raw_adc, soil_condition,
        is_live_hardware, uptime_ms, connection_mode, battery_pct, signal_rssi, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
    `;

    const [result]: any = await pool.execute(query, [
      sanitizedDeviceId,
      deviceName,
      firmwareVersion,
      dhtTemp,
      dhtHumidity,
      probeTemp,
      rainDetected,
      rainRaw,
      phVal,
      phRaw,
      phStatus,
      soilMoisture,
      soilMoistureRaw,
      soilCondition,
      isLiveHardware,
      uptimeMs,
      sanitizedConnectionMode,
      batteryPct,
      signalRssi,
    ]);

    const readingId = result.insertId;

    if (process.env.NODE_ENV !== 'production') {
      console.log(
        `[IoT Telemetry] Stored readingId=${readingId} device=${sanitizedDeviceId} fw=${firmwareVersion ?? 'n/a'} ` +
          `dhtTemp=${dhtTemp} dhtHum=${dhtHumidity} probe=${probeTemp} soil=${soilMoisture}% rain=${rainDetected} ph=${phVal}(${phStatus}) rssi=${signalRssi}`
      );
    }

    const responsePayload = {
      success: true,
      message: 'Sensor readings recorded successfully',
      readingId,
      timestamp: new Date().toISOString(),
      reading: {
        deviceId: sanitizedDeviceId,
        deviceName,
        firmwareVersion,
        uptimeMs,
        connectionMode: sanitizedConnectionMode,
        isLiveHardware: Boolean(isLiveHardware),
        batteryPct,
        signalRssi,
        dht22: { tempC: dhtTemp, humidityPct: dhtHumidity },
        tempProbe: { tempC: probeTemp },
        rain: { detected: rainDetected === null ? null : Boolean(rainDetected), rawValue: rainDetected, rawAdc: rainRaw },
        ph: { value: phVal, status: phStatus, rawAdc: phRaw },
        soilMoisture: { percentage: soilMoisture, condition: soilCondition, rawAdc: soilMoistureRaw },
      },
    };

    // Record server-side telemetry log for diagnostics
    telemetryTracker.recordSuccess(
      {
        device_id: sanitizedDeviceId,
        device_name: deviceName,
        firmware_version: firmwareVersion,
        uptime_ms: uptimeMs,
        is_live_hardware: isLiveHardware,
        connection_mode: sanitizedConnectionMode,
        dht22_temp_c: dhtTemp,
        dht22_humidity_pct: dhtHumidity,
        probe_temp_c: probeTemp,
        rain_detected: rainDetected,
        rain_raw_adc: rainRaw,
        ph_value: phVal,
        ph_raw_adc: phRaw,
        ph_status: phStatus,
        soil_moisture_pct: soilMoisture,
        soil_moisture_raw_adc: soilMoistureRaw,
        soil_condition: soilCondition,
        battery_pct: batteryPct,
        signal_rssi: signalRssi,
      },
      readingId,
      responsePayload
    );

    return NextResponse.json(responsePayload, {
      status: 200,
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate' },
    });
  } catch (dbError: any) {
    console.error('Database error in /api/iot/telemetry:', dbError);
    telemetryTracker.recordError(dbError.message || 'Database error processing sensor telemetry', body);
    return NextResponse.json(
      {
        success: false,
        error: 'Database persistence error: failed to store sensor telemetry',
        details: process.env.NODE_ENV === 'development' ? dbError.message : undefined,
      },
      { status: 500 }
    );
  }
}

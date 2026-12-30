import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { telemetryTracker } from '@/lib/services/telemetryTracker';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

const ONLINE_THRESHOLD_SEC = 25;
const OFFLINE_THRESHOLD_SEC = 180;

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const requestedDeviceId = (searchParams.get('deviceId') || 'esp32-agri-01').trim().slice(0, 64);
    const pool = getDbPool();

    // Fetch real hardware record strictly for the selected ESP32 device (is_live_hardware = 1)
    // Ordered deterministically by created_at DESC, id DESC
    const [rows]: any = await pool.query(
      `SELECT * FROM sensor_readings
       WHERE device_id = ? AND is_live_hardware = 1
       ORDER BY created_at DESC, id DESC
       LIMIT 1`,
      [requestedDeviceId]
    );

    const [deviceRows]: any = await pool.query(
      `SELECT device_id, MAX(device_name) AS device_name, MAX(created_at) AS last_seen
       FROM sensor_readings
       WHERE is_live_hardware = 1
       GROUP BY device_id
       ORDER BY last_seen DESC`
    );

    const availableDevices = (deviceRows || []).map((d: any) => ({
      deviceId: d.device_id,
      deviceName: d.device_name,
      lastSeen: d.last_seen,
    }));

    const latest = rows && rows.length > 0 ? rows[0] : null;

    if (!latest) {
      return NextResponse.json(
        {
          success: true,
          deviceId: requestedDeviceId,
          deviceName: 'ESP32 Precision Station',
          firmwareVersion: null,
          uptimeMs: null,
          connectionStatus: 'OFFLINE',
          isStale: true,
          isLiveHardware: false,
          connectionMode: 'WIFI_HTTP',
          message: 'No live hardware telemetry received yet for this device',
          dataSource: 'Hardware Offline — No Records Found',
          lastUpdated: null,
          lastReceivedTime: null,
          lastUpdatedRelative: 'Never',
          elapsedSeconds: null,
          batteryPct: null,
          signalRssi: null,
          sensors: null,
          availableDevices,
          diagnostics: telemetryTracker.getDiagnostics(),
        },
        { headers: NO_CACHE_HEADERS }
      );
    }

    const now = Date.now();
    const latestMs = new Date(latest.created_at).getTime();
    const elapsedSec = Math.max(0, Math.floor((now - latestMs) / 1000));

    let connectionStatus: 'ONLINE' | 'DELAYED' | 'OFFLINE' = 'OFFLINE';
    let isLive = false;

    if (elapsedSec <= ONLINE_THRESHOLD_SEC) {
      connectionStatus = 'ONLINE';
      isLive = true;
    } else if (elapsedSec <= OFFLINE_THRESHOLD_SEC) {
      connectionStatus = 'DELAYED';
      isLive = false;
    } else {
      connectionStatus = 'OFFLINE';
      isLive = false;
    }

    const isStale = !isLive;

    // Fetch latest non-null values strictly for the same real hardware device
    const [latestValidRows]: any = await pool.query(
      `SELECT 
        (SELECT dht22_temp_c FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND dht22_temp_c IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_temp,
        (SELECT created_at FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND dht22_temp_c IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_temp_at,
        (SELECT dht22_humidity_pct FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND dht22_humidity_pct IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_hum,
        (SELECT created_at FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND dht22_humidity_pct IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_hum_at,
        (SELECT probe_temp_c FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND probe_temp_c IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_probe,
        (SELECT created_at FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND probe_temp_c IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_probe_at,
        (SELECT rain_detected FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND rain_detected IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_rain,
        (SELECT rain_raw_adc FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND rain_raw_adc IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_rain_adc,
        (SELECT created_at FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND rain_detected IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_rain_at,
        (SELECT soil_moisture_pct FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND soil_moisture_pct IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_moisture,
        (SELECT soil_moisture_raw_adc FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND soil_moisture_raw_adc IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_moisture_adc,
        (SELECT soil_condition FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND soil_moisture_pct IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_soil_condition,
        (SELECT created_at FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND soil_moisture_pct IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_moisture_at,
        (SELECT ph_value FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND ph_value IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_ph,
        (SELECT ph_raw_adc FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND ph_raw_adc IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_ph_adc,
        (SELECT ph_status FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND ph_status IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_ph_status,
        (SELECT created_at FROM sensor_readings WHERE device_id = ? AND is_live_hardware = 1 AND ph_value IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1) as last_valid_ph_at`,
      Array(17).fill(requestedDeviceId)
    );

    const lastValid = latestValidRows && latestValidRows.length > 0 ? latestValidRows[0] : {};

    function evaluateNumericSensor(
      currentValue: any,
      lastValidValue: any,
      lastValidTimestamp: any,
      validator: (val: number) => boolean
    ) {
      if (currentValue != null) {
        const num = Number(currentValue);
        if (!validator(num)) {
          return {
            status: 'INVALID READING' as const,
            isLive: false,
            value: null,
            lastKnown: null,
            lastTimestamp: latest.created_at,
            lastTimestampRelative: formatRelativeTime(new Date(latest.created_at)),
            ageSeconds: elapsedSec,
          };
        }

        return {
          status: connectionStatus === 'ONLINE' ? ('LIVE' as const) : connectionStatus === 'DELAYED' ? ('DELAYED' as const) : ('OFFLINE' as const),
          isLive,
          value: num,
          lastKnown: num,
          lastTimestamp: latest.created_at,
          lastTimestampRelative: formatRelativeTime(new Date(latest.created_at)),
          ageSeconds: elapsedSec,
        };
      }

      // Current packet explicitly reported null / unavailable for this sensor
      if (lastValidValue == null || !lastValidTimestamp) {
        return {
          status: 'UNAVAILABLE' as const,
          isLive: false,
          value: null,
          lastKnown: null,
          lastTimestamp: latest.created_at,
          lastTimestampRelative: formatRelativeTime(new Date(latest.created_at)),
          ageSeconds: elapsedSec,
        };
      }

      const validAgeSec = Math.max(0, Math.floor((now - new Date(lastValidTimestamp).getTime()) / 1000));
      return {
        status: 'UNAVAILABLE' as const,
        isLive: false,
        value: null,
        lastKnown: Number(lastValidValue),
        lastTimestamp: lastValidTimestamp,
        lastTimestampRelative: formatRelativeTime(new Date(lastValidTimestamp)),
        ageSeconds: validAgeSec,
      };
    }

    // 1. Temperature - DHT22 (-40 to 80 °C)
    const dhtTempStatus = evaluateNumericSensor(
      latest.dht22_temp_c,
      lastValid.last_valid_temp,
      lastValid.last_valid_temp_at,
      (v) => v >= -40 && v <= 80
    );

    // 2. Humidity - DHT22 (0 to 100 %)
    const dhtHumStatus = evaluateNumericSensor(
      latest.dht22_humidity_pct,
      lastValid.last_valid_hum,
      lastValid.last_valid_hum_at,
      (v) => v >= 0 && v <= 100
    );

    // 3. Temperature in the Soil - DS18B20 (-55 to 125 °C)
    const probeTempStatus = evaluateNumericSensor(
      latest.probe_temp_c,
      lastValid.last_valid_probe,
      lastValid.last_valid_probe_at,
      (v) => v >= -55 && v <= 125
    );

    // 4. Rain Detection - FC-37 (0 = No Rain, 1 = Rain Detected)
    const rainStatus = (() => {
      if (latest.rain_detected != null) {
        const rainNum = Number(latest.rain_detected) ? 1 : 0;
        const rainLabel = rainNum === 1 ? 'Rain Detected' : 'No Rain';
        return {
          status: connectionStatus === 'ONLINE' ? ('LIVE' as const) : connectionStatus === 'DELAYED' ? ('DELAYED' as const) : ('OFFLINE' as const),
          isLive,
          isRainDetected: rainNum === 1,
          rawValue: rainNum,
          value: rainLabel,
          rawAdc: latest.rain_raw_adc != null ? Number(latest.rain_raw_adc) : null,
          lastKnown: rainLabel,
          lastTimestamp: latest.created_at,
          lastTimestampRelative: formatRelativeTime(new Date(latest.created_at)),
          ageSeconds: elapsedSec,
        };
      }

      if (lastValid.last_valid_rain != null && lastValid.last_valid_rain_at) {
        const rainNum = Number(lastValid.last_valid_rain) ? 1 : 0;
        const rainLabel = rainNum === 1 ? 'Rain Detected' : 'No Rain';
        return {
          status: 'UNAVAILABLE' as const,
          isLive: false,
          isRainDetected: false,
          rawValue: null,
          value: null,
          rawAdc: latest.rain_raw_adc != null ? Number(latest.rain_raw_adc) : null,
          lastKnown: rainLabel,
          lastTimestamp: lastValid.last_valid_rain_at,
          lastTimestampRelative: formatRelativeTime(new Date(lastValid.last_valid_rain_at)),
          ageSeconds: Math.max(0, Math.floor((now - new Date(lastValid.last_valid_rain_at).getTime()) / 1000)),
        };
      }

      return {
        status: 'UNAVAILABLE' as const,
        isLive: false,
        isRainDetected: false,
        rawValue: null,
        value: null,
        rawAdc: null,
        lastKnown: null,
        lastTimestamp: null,
        lastTimestampRelative: 'Never',
        ageSeconds: null,
      };
    })();

    // 5. Soil Moisture (0 to 100 % — preserve 0% strictly!)
    const soilMoistureStatus = (() => {
      const base = evaluateNumericSensor(
        latest.soil_moisture_pct,
        lastValid.last_valid_moisture,
        lastValid.last_valid_moisture_at,
        (v) => v >= 0 && v <= 100
      );
      return {
        ...base,
        rawAdc:
          latest.soil_moisture_raw_adc != null
            ? Number(latest.soil_moisture_raw_adc)
            : lastValid.last_valid_moisture_adc != null
            ? Number(lastValid.last_valid_moisture_adc)
            : null,
        condition:
          latest.soil_condition != null
            ? String(latest.soil_condition)
            : lastValid.last_valid_soil_condition != null
            ? String(lastValid.last_valid_soil_condition)
            : null,
      };
    })();

    // 6. pH Sensor (0 to 14 pH; faithfully handle ph_value: null + ph_status: "calibration_required")
    const phStatusObj = (() => {
      const currentPhRawAdc = latest.ph_raw_adc != null ? Number(latest.ph_raw_adc) : null;
      const currentPhStatusText = latest.ph_status != null ? String(latest.ph_status) : null;

      if (latest.ph_value != null) {
        const base = evaluateNumericSensor(
          latest.ph_value,
          lastValid.last_valid_ph,
          lastValid.last_valid_ph_at,
          (v) => v >= 0 && v <= 14
        );
        return {
          ...base,
          rawAdc: currentPhRawAdc,
          phStatus: currentPhStatusText,
          condition: currentPhStatusText,
          notes: currentPhStatusText ? `pH status: ${currentPhStatusText}` : null,
        };
      }

      if (currentPhStatusText === 'calibration_required' || (latest.ph_value == null && currentPhRawAdc != null)) {
        return {
          status: connectionStatus === 'OFFLINE' ? ('OFFLINE' as const) : ('CALIBRATION_REQUIRED' as const),
          isLive,
          value: null,
          rawAdc: currentPhRawAdc,
          phStatus: currentPhStatusText || 'calibration_required',
          condition: currentPhStatusText || 'calibration_required',
          lastKnown: lastValid.last_valid_ph != null ? Number(lastValid.last_valid_ph) : null,
          lastTimestamp: latest.created_at,
          lastTimestampRelative: formatRelativeTime(new Date(latest.created_at)),
          ageSeconds: elapsedSec,
          notes: 'Calibration Required',
        };
      }

      return {
        status: 'UNAVAILABLE' as const,
        isLive: false,
        value: null,
        rawAdc: null,
        phStatus: currentPhStatusText,
        condition: currentPhStatusText,
        lastKnown: lastValid.last_valid_ph != null ? Number(lastValid.last_valid_ph) : null,
        lastTimestamp: lastValid.last_valid_ph_at || latest.created_at,
        lastTimestampRelative: lastValid.last_valid_ph_at
          ? formatRelativeTime(new Date(lastValid.last_valid_ph_at))
          : 'Never',
        ageSeconds: elapsedSec,
        notes: 'Sensor Unavailable',
      };
    })();

    const sensors = {
      temperature: {
        id: 'temperature',
        name: 'Air Temperature — DHT22',
        sensorModel: 'DHT22 Digital (GPIO21)',
        value: dhtTempStatus.value,
        lastKnown: dhtTempStatus.lastKnown,
        lastTimestamp: dhtTempStatus.lastTimestamp,
        lastTimestampRelative: dhtTempStatus.lastTimestampRelative,
        status: dhtTempStatus.status,
        unit: '°C',
        isLive: dhtTempStatus.isLive,
      },
      humidity: {
        id: 'humidity',
        name: 'Air Humidity — DHT22',
        sensorModel: 'DHT22 Capacitive (GPIO21)',
        value: dhtHumStatus.value,
        lastKnown: dhtHumStatus.lastKnown,
        lastTimestamp: dhtHumStatus.lastTimestamp,
        lastTimestampRelative: dhtHumStatus.lastTimestampRelative,
        status: dhtHumStatus.status,
        unit: '%',
        isLive: dhtHumStatus.isLive,
      },
      temperatureSoil: {
        id: 'temperatureSoil',
        name: 'Probe Temperature — DS18B20',
        sensorModel: 'DS18B20 1-Wire (GPIO4)',
        value: probeTempStatus.value,
        lastKnown: probeTempStatus.lastKnown,
        lastTimestamp: probeTempStatus.lastTimestamp,
        lastTimestampRelative: probeTempStatus.lastTimestampRelative,
        status: probeTempStatus.status,
        unit: '°C',
        isLive: probeTempStatus.isLive,
      },
      rainDetection: {
        id: 'rainDetection',
        name: 'Rain Detection — FC-37',
        sensorModel: 'FC-37 Rain Sensor (GPIO35)',
        isRainDetected: rainStatus.isRainDetected,
        rawValue: rainStatus.rawValue,
        rawAdc: rainStatus.rawAdc,
        value: rainStatus.value,
        lastKnown: rainStatus.lastKnown,
        lastTimestamp: rainStatus.lastTimestamp,
        lastTimestampRelative: rainStatus.lastTimestampRelative,
        status: rainStatus.status,
        unit: '',
        isLive: rainStatus.isLive,
      },
      soilMoisture: {
        id: 'soilMoisture',
        name: 'Soil Moisture',
        sensorModel: 'Capacitive Soil Sensor (GPIO34)',
        value: soilMoistureStatus.value,
        rawAdc: soilMoistureStatus.rawAdc,
        condition: soilMoistureStatus.condition,
        lastKnown: soilMoistureStatus.lastKnown,
        lastTimestamp: soilMoistureStatus.lastTimestamp,
        lastTimestampRelative: soilMoistureStatus.lastTimestampRelative,
        status: soilMoistureStatus.status,
        unit: '%',
        isLive: soilMoistureStatus.isLive,
      },
      phSoil: {
        id: 'phSoil',
        name: 'Soil pH',
        sensorModel: 'Analog pH Probe (GPIO32)',
        value: phStatusObj.value,
        rawAdc: phStatusObj.rawAdc,
        phStatus: phStatusObj.phStatus,
        condition: phStatusObj.condition,
        lastKnown: phStatusObj.lastKnown,
        lastTimestamp: phStatusObj.lastTimestamp,
        lastTimestampRelative: phStatusObj.lastTimestampRelative,
        status: phStatusObj.status,
        unit: 'pH',
        isLive: phStatusObj.isLive,
        notes: phStatusObj.notes,
      },
      // Normalized direct-field aliases used by farmer dashboard & crop-monitoring widgets
      dht22Temp: dhtTempStatus.value,
      dht22Humidity: dhtHumStatus.value,
      probeTemp: probeTempStatus.value,
      rainSensor: rainStatus.rawValue,
      dht22: {
        name: 'DHT22 Environmental Sensor',
        tempC: dhtTempStatus.value,
        humidityPct: dhtHumStatus.value,
        status: dhtTempStatus.status,
        unitTemp: '°C',
        unitHum: '%',
        tempLastKnown: dhtTempStatus.lastKnown,
        humLastKnown: dhtHumStatus.lastKnown,
      },
      temperatureProbe: {
        name: 'DS18B20 Probe Temperature',
        tempC: probeTempStatus.value,
        status: probeTempStatus.status,
        unit: '°C',
        lastKnown: probeTempStatus.lastKnown,
      },
      rainDetector: {
        name: 'FC-37 Rain Detection',
        isRainDetected: rainStatus.isRainDetected,
        rawValue: rainStatus.rawValue,
        rawAdc: rainStatus.rawAdc,
        status: rainStatus.status,
        unit: 'ADC (0-4095)',
        lastKnown: rainStatus.lastKnown,
      },
      phSensor: {
        name: 'Soil pH Sensor',
        phValue: phStatusObj.value,
        phStatus: phStatusObj.phStatus,
        rawAdc: phStatusObj.rawAdc,
        status: phStatusObj.status,
        unit: 'pH',
        lastKnown: phStatusObj.lastKnown,
      },
    };

    const connectedSensorsCount = [
      dhtTempStatus,
      dhtHumStatus,
      probeTempStatus,
      rainStatus,
      soilMoistureStatus,
      phStatusObj,
    ].filter((s) => s.status === 'LIVE').length;

    return NextResponse.json(
      {
        success: true,
        recordId: latest.id,
        deviceId: latest.device_id,
        deviceName: latest.device_name,
        firmwareVersion: latest.firmware_version ?? null,
        uptimeMs: latest.uptime_ms != null ? Number(latest.uptime_ms) : null,
        connectionStatus,
        isStale,
        connectionMode: latest.connection_mode ?? 'WIFI_HTTP',
        isLiveHardware: isLive,
        dataSource:
          connectionStatus === 'ONLINE'
            ? latest.connection_mode === 'WIFI_HTTP'
              ? 'ESP32 Physical Hardware via Wi-Fi HTTP'
              : `ESP32 Physical Hardware (${latest.connection_mode})`
            : connectionStatus === 'DELAYED'
            ? 'Delayed Hardware Telemetry (Last Received Preserved)'
            : 'Hardware Offline (Last Received Preserved as Stale)',
        lastUpdated: latest.created_at,
        lastReceivedTime: latest.created_at,
        lastUpdatedRelative: formatRelativeTime(new Date(latest.created_at)),
        elapsedSeconds: elapsedSec,
        batteryPct: latest.battery_pct != null ? Number(latest.battery_pct) : null,
        signalRssi: latest.signal_rssi != null ? Number(latest.signal_rssi) : null,
        sensors,
        connectedSensorsCount,
        totalSensorsCount: 6,
        availableDevices,
        diagnostics: telemetryTracker.getDiagnostics(),
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (error: any) {
    console.error('Error fetching live IoT telemetry:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Database error' },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

function formatRelativeTime(date: Date): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 5) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min${diffMin > 1 ? 's' : ''} ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
}

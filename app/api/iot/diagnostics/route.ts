import { NextResponse } from 'next/server';
import { telemetryTracker } from '@/lib/services/telemetryTracker';
import { getDbPool } from '@/lib/db/mysql';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const deviceId = (searchParams.get('deviceId') || 'esp32-agri-01').trim().slice(0, 64);
    const memoryDiagnostics = telemetryTracker.getDiagnostics();

    // Also get the latest real hardware reading from database for the requested device
    const pool = getDbPool();
    const [latestHardwareRows]: any = await pool.query(
      `SELECT * FROM sensor_readings
       WHERE device_id = ? AND is_live_hardware = 1
       ORDER BY created_at DESC, id DESC
       LIMIT 1`,
      [deviceId]
    );

    const [hardwareCountRows]: any = await pool.query(
      `SELECT COUNT(*) as totalLiveReadings FROM sensor_readings
       WHERE device_id = ? AND is_live_hardware = 1`,
      [deviceId]
    );

    const latestHardware = latestHardwareRows && latestHardwareRows.length > 0 ? latestHardwareRows[0] : null;
    const totalLiveReadings = hardwareCountRows && hardwareCountRows.length > 0 ? hardwareCountRows[0].totalLiveReadings : 0;

    let computedStatus: 'ONLINE' | 'DELAYED' | 'OFFLINE' = 'OFFLINE';
    let lastHardwareElapsedSec: number | null = null;

    if (latestHardware) {
      const elapsedMs = Date.now() - new Date(latestHardware.created_at).getTime();
      lastHardwareElapsedSec = Math.max(0, Math.floor(elapsedMs / 1000));
      if (lastHardwareElapsedSec <= 25) {
        computedStatus = 'ONLINE';
      } else if (lastHardwareElapsedSec <= 180) {
        computedStatus = 'DELAYED';
      } else {
        computedStatus = 'OFFLINE';
      }
    }

    return NextResponse.json(
      {
        success: true,
        serverTimestamp: new Date().toISOString(),
        deviceId,
        connectionStatus: computedStatus,
        totalLiveReadingsInDb: Number(totalLiveReadings),
        lastHardwareElapsedSeconds: lastHardwareElapsedSec,
        lastHardwareStoredAt: latestHardware ? latestHardware.created_at : null,
        latestHardwareRecord: latestHardware
          ? {
              id: latestHardware.id,
              deviceId: latestHardware.device_id,
              deviceName: latestHardware.device_name,
              firmwareVersion: latestHardware.firmware_version ?? null,
              uptimeMs: latestHardware.uptime_ms != null ? Number(latestHardware.uptime_ms) : null,
              connectionMode: latestHardware.connection_mode,
              createdAt: latestHardware.created_at,
              dht22TempC: latestHardware.dht22_temp_c != null ? Number(latestHardware.dht22_temp_c) : null,
              dht22HumidityPct: latestHardware.dht22_humidity_pct != null ? Number(latestHardware.dht22_humidity_pct) : null,
              probeTempC: latestHardware.probe_temp_c != null ? Number(latestHardware.probe_temp_c) : null,
              rainDetected: latestHardware.rain_detected != null ? Number(latestHardware.rain_detected) : null,
              rainRawAdc: latestHardware.rain_raw_adc != null ? Number(latestHardware.rain_raw_adc) : null,
              phValue: latestHardware.ph_value != null ? Number(latestHardware.ph_value) : null,
              phRawAdc: latestHardware.ph_raw_adc != null ? Number(latestHardware.ph_raw_adc) : null,
              phStatus: latestHardware.ph_status ?? null,
              soilMoisturePct: latestHardware.soil_moisture_pct != null ? Number(latestHardware.soil_moisture_pct) : null,
              soilMoistureRawAdc: latestHardware.soil_moisture_raw_adc != null ? Number(latestHardware.soil_moisture_raw_adc) : null,
              soilCondition: latestHardware.soil_condition ?? null,
              batteryPct: latestHardware.battery_pct != null ? Number(latestHardware.battery_pct) : null,
              signalRssi: latestHardware.signal_rssi != null ? Number(latestHardware.signal_rssi) : null,
            }
          : null,
        tracker: memoryDiagnostics,
      },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch diagnostics' },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const range = searchParams.get('range') || '24h';
    const deviceId = (searchParams.get('deviceId') || 'esp32-agri-01').trim().slice(0, 64);

    let intervalSql = 'INTERVAL 24 HOUR';
    let sampleLimit = 100;

    switch (range) {
      case '1h':
        intervalSql = 'INTERVAL 1 HOUR';
        sampleLimit = 120;
        break;
      case '24h':
        intervalSql = 'INTERVAL 24 HOUR';
        sampleLimit = 160;
        break;
      case '7d':
        intervalSql = 'INTERVAL 7 DAY';
        sampleLimit = 200;
        break;
      case '30d':
        intervalSql = 'INTERVAL 30 DAY';
        sampleLimit = 240;
        break;
      default:
        intervalSql = 'INTERVAL 24 HOUR';
        sampleLimit = 160;
    }

    const pool = getDbPool();

    // Query strictly real hardware records for the selected ESP32 device inside the selected window.
    // NEVER fabricate history or substitute old/simulated device records when the window is empty.
    const [rows]: any = await pool.query(
      `SELECT 
        id,
        device_id,
        dht22_temp_c,
        dht22_humidity_pct,
        probe_temp_c,
        rain_detected,
        rain_raw_adc,
        ph_value,
        ph_raw_adc,
        ph_status,
        soil_moisture_pct,
        soil_moisture_raw_adc,
        soil_condition,
        is_live_hardware,
        created_at
      FROM sensor_readings
      WHERE device_id = ?
        AND is_live_hardware = 1
        AND created_at >= NOW() - ${intervalSql}
      ORDER BY created_at DESC, id DESC
      LIMIT ?`,
      [deviceId, sampleLimit]
    );

    const chronological = Array.isArray(rows) ? [...rows].reverse() : [];

    const series = chronological.map((r: any) => {
      const date = new Date(r.created_at);
      const timeLabel =
        range === '1h' || range === '24h'
          ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: range === '1h' ? '2-digit' : undefined })
          : `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${date.toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}`;

      return {
        id: r.id,
        timestamp: r.created_at,
        time: timeLabel,
        dht22Temp: r.dht22_temp_c != null ? Number(r.dht22_temp_c) : null,
        dht22Humidity: r.dht22_humidity_pct != null ? Number(r.dht22_humidity_pct) : null,
        probeTemp: r.probe_temp_c != null ? Number(r.probe_temp_c) : null,
        rainDetected: r.rain_detected != null ? (Number(r.rain_detected) ? 1 : 0) : null,
        rainRawAdc: r.rain_raw_adc != null ? Number(r.rain_raw_adc) : null,
        phValue: r.ph_value != null ? Number(r.ph_value) : null,
        phRawAdc: r.ph_raw_adc != null ? Number(r.ph_raw_adc) : null,
        phStatus: r.ph_status ?? null,
        soilMoisture: r.soil_moisture_pct != null ? Number(r.soil_moisture_pct) : null,
        soilMoistureRawAdc: r.soil_moisture_raw_adc != null ? Number(r.soil_moisture_raw_adc) : null,
        soilCondition: r.soil_condition ?? null,
        isLiveHardware: Boolean(r.is_live_hardware),
      };
    });

    return NextResponse.json(
      {
        success: true,
        deviceId,
        range,
        count: series.length,
        data: series,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (error: any) {
    console.error('Error fetching historical IoT data:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Database error' },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

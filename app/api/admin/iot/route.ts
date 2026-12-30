import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireAdminUser } from '@/lib/auth/getFarmerUser';
import { logAdminAudit } from '@/lib/auth/adminSecurity';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const pool = getDbPool();

    // Sync any new device_ids seen in sensor_readings automatically
    await pool.query(`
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

    const [devices]: any = await pool.query(`
      SELECT d.*,
        (SELECT COUNT(*) FROM sensor_readings sr WHERE sr.device_id = d.device_id) AS reading_count,
        (SELECT MAX(sr.created_at) FROM sensor_readings sr WHERE sr.device_id = d.device_id AND sr.is_live_hardware = 1) AS latest_live_at
      FROM iot_devices d
      ORDER BY d.id ASC
    `);

    const [latestReadings]: any = await pool.query(`
      SELECT id, device_id, device_name, dht22_temp_c, dht22_humidity_pct, probe_temp_c,
             rain_detected, ph_value, soil_moisture_pct, soil_condition,
             is_live_hardware, connection_mode, battery_pct, signal_rssi, created_at
      FROM sensor_readings
      ORDER BY created_at DESC
      LIMIT 30
    `);

    const [[counts]]: any = await pool.query(`
      SELECT
        COUNT(*) AS totalReadings,
        SUM(CASE WHEN is_live_hardware = 1 THEN 1 ELSE 0 END) AS hardwareReadings
      FROM sensor_readings
    `);

    const devicesMapped = (devices || []).map((d: any) => {
      const refAt = d.latest_live_at || d.last_seen_at;
      const elapsedSec = refAt ? Math.floor((Date.now() - new Date(refAt).getTime()) / 1000) : null;
      const health =
        elapsedSec == null
          ? 'NO_DATA'
          : elapsedSec < 15
          ? 'ONLINE'
          : elapsedSec < 120
          ? 'STALE'
          : 'OFFLINE';
      return {
        ...d,
        isActive: d.is_active === 1,
        readingCount: Number(d.reading_count || 0),
        health,
        elapsedSec,
      };
    });

    return NextResponse.json({
      success: true,
      totals: {
        totalDevices: devicesMapped.length,
        totalReadings: Number(counts?.totalReadings || 0),
        hardwareReadings: Number(counts?.hardwareReadings || 0),
      },
      devices: devicesMapped,
      recentReadings: latestReadings || [],
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const deviceId = String(body.deviceId || '').trim();
    if (!deviceId) {
      return NextResponse.json({ success: false, error: 'deviceId is required.' }, { status: 400 });
    }

    const pool = getDbPool();
    const updates: string[] = [];
    const params: any[] = [];
    if (body.deviceName !== undefined) {
      updates.push('device_name = ?');
      params.push(String(body.deviceName).trim());
    }
    if (body.zoneLabel !== undefined) {
      updates.push('zone_label = ?');
      params.push(String(body.zoneLabel).trim() || null);
    }
    if (body.firmwareVersion !== undefined) {
      updates.push('firmware_version = ?');
      params.push(String(body.firmwareVersion).trim());
    }
    if (typeof body.isActive === 'boolean') {
      updates.push('is_active = ?');
      params.push(body.isActive ? 1 : 0);
    }
    if (body.notes !== undefined) {
      updates.push('notes = ?');
      params.push(String(body.notes).trim() || null);
    }

    if (updates.length === 0) {
      return NextResponse.json({ success: false, error: 'No device updates supplied.' }, { status: 400 });
    }

    params.push(deviceId);
    await pool.query(`UPDATE iot_devices SET ${updates.join(', ')} WHERE device_id = ?`, params);

    await logAdminAudit({
      adminUserId: auth.user.id,
      adminEmail: auth.user.email,
      action: 'ADMIN_UPDATE_IOT_DEVICE',
      targetType: 'iot_device',
      targetId: deviceId,
      details: body,
      ipAddress: auth.adminContext.clientIp,
      userAgent: auth.adminContext.userAgent,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

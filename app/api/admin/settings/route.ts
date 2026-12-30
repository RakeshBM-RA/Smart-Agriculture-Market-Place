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

    const [rows]: any = await pool.query('SELECT setting_key, setting_value, updated_at FROM platform_settings');
    const settings: Record<string, any> = {};
    for (const r of rows || []) {
      settings[r.setting_key] =
        typeof r.setting_value === 'string' ? JSON.parse(r.setting_value) : r.setting_value;
    }
    return NextResponse.json({ success: true, settings });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const body = await req.json();

    const allowedKeys = new Set([
      'commission_settings',
      'maintenance_mode',
      'feature_flags',
      'language_settings',
      'homepage_content',
    ]);

    const pool = getDbPool();
    const updatedKeys: string[] = [];

    for (const [key, val] of Object.entries(body || {})) {
      if (!allowedKeys.has(key) || val === undefined || val === null) continue;
      await pool.query(
        `INSERT INTO platform_settings (setting_key, setting_value, updated_by)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
        [key, JSON.stringify(val), auth.user.id]
      );
      updatedKeys.push(key);
    }

    if (updatedKeys.length === 0) {
      return NextResponse.json({ success: false, error: 'No valid platform setting keys supplied.' }, { status: 400 });
    }

    await logAdminAudit({
      adminUserId: auth.user.id,
      adminEmail: auth.user.email,
      action: 'ADMIN_UPDATE_PLATFORM_SETTINGS',
      targetType: 'platform_settings',
      targetId: updatedKeys.join(','),
      details: body,
      ipAddress: auth.adminContext.clientIp,
      userAgent: auth.adminContext.userAgent,
    });

    return NextResponse.json({ success: true, updatedKeys });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

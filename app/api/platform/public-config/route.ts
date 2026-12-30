import { NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const pool = getDbPool();
    const [rows]: any = await pool.query(
      "SELECT setting_key, setting_value FROM platform_settings WHERE setting_key IN ('maintenance_mode','homepage_content','feature_flags','commission_settings','language_settings')"
    );
    const config: Record<string, any> = {};
    for (const r of rows || []) {
      config[r.setting_key] =
        typeof r.setting_value === 'string' ? JSON.parse(r.setting_value) : r.setting_value;
    }
    return NextResponse.json({ success: true, config });
  } catch {
    return NextResponse.json({ success: true, config: {} });
  }
}

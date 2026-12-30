import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireAdminUser } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;

    const q = String(req.nextUrl.searchParams.get('q') || '').trim();
    if (!q) {
      return NextResponse.json({
        success: true,
        results: { users: [], products: [], orders: [], complaints: [], auditLogs: [] },
      });
    }

    const like = `%${q}%`;
    const pool = getDbPool();

    const [[users], [products], [orders], [complaints], [auditLogs]]: any = await Promise.all([
      pool.query(
        'SELECT id, name, email, phone, role, account_status FROM users WHERE name LIKE ? OR email LIKE ? OR phone LIKE ? LIMIT 6',
        [like, like, like]
      ),
      pool.query(
        'SELECT id, name, category, price, unit, approval_status FROM products WHERE name LIKE ? OR category LIKE ? LIMIT 6',
        [like, like]
      ),
      pool.query(
        'SELECT id, user_id, total_amount, status, created_at FROM orders WHERE CAST(id AS CHAR) LIKE ? OR CAST(metadata AS CHAR) LIKE ? LIMIT 6',
        [like, like]
      ),
      pool.query(
        'SELECT id, ticket_code, title, status, severity FROM complaints WHERE ticket_code LIKE ? OR title LIKE ? OR complainant_name LIKE ? LIMIT 6',
        [like, like, like]
      ),
      pool.query(
        'SELECT id, admin_email, action, target_type, created_at FROM admin_audit_logs WHERE action LIKE ? OR admin_email LIKE ? OR target_type LIKE ? LIMIT 6',
        [like, like, like]
      ),
    ]);

    return NextResponse.json({
      success: true,
      results: {
        users: users || [],
        products: products || [],
        orders: orders || [],
        complaints: complaints || [],
        auditLogs: auditLogs || [],
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

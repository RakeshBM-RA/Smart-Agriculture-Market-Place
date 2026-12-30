import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireAdminUser } from '@/lib/auth/getFarmerUser';
import { hashPasswordPbkdf2 } from '@/lib/auth/password';
import { logAdminAudit } from '@/lib/auth/adminSecurity';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const pool = getDbPool();

    const [rows]: any = await pool.query(`
      SELECT u.id, u.name, u.email, u.phone, u.role, u.farm_name, u.state, u.district,
             u.village_or_city, u.is_verified, u.verification_status, u.farm_size_acres,
             u.account_status, u.suspension_reason, u.two_factor_enabled,
             u.last_login_at, u.last_login_ip, u.created_at,
             (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders_placed,
             (SELECT COUNT(*) FROM products p WHERE p.farmer_id = u.id) AS products_listed
      FROM users u
      ORDER BY u.id DESC
    `);

    const users = (rows || []).map((r: any) => ({
      id: String(r.id),
      name: r.name,
      role: String(r.role || 'buyer').toUpperCase(),
      phone: r.phone || '',
      email: r.email,
      location: [r.village_or_city, r.district, r.state].filter(Boolean).join(', ') || 'Location not provided',
      farmOrCompany: r.farm_name
        ? `${r.farm_name}${r.farm_size_acres ? ` (${r.farm_size_acres} Acres)` : ''}`
        : undefined,
      isVerified: Boolean(r.is_verified === 1 && r.verification_status === 'VERIFIED'),
      verificationStatus: r.verification_status || 'UNVERIFIED',
      status: (r.account_status || 'ACTIVE').toUpperCase(),
      suspensionReason: r.suspension_reason || null,
      twoFactorEnabled: r.two_factor_enabled === 1,
      ordersPlaced: Number(r.orders_placed || 0),
      productsListed: Number(r.products_listed || 0),
      lastLoginAt: r.last_login_at ? new Date(r.last_login_at).toISOString() : null,
      lastLoginIp: r.last_login_ip || null,
      joinedDate: r.created_at
        ? new Date(r.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
        : '',
    }));

    return NextResponse.json({ success: true, users });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// POST /api/admin/users - Create new administrator account securely
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim() || null;
    const password = String(body.password || '');
    const role = String(body.role || 'admin').toLowerCase();

    if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ success: false, error: 'Valid name and email are required.' }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ success: false, error: 'Password must be at least 8 characters long.' }, { status: 400 });
    }
    if (!['admin', 'farmer', 'buyer'].includes(role)) {
      return NextResponse.json({ success: false, error: 'Invalid role.' }, { status: 400 });
    }

    const pool = getDbPool();
    const [existing]: any = await pool.query('SELECT id FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1', [email]);
    if (existing && existing.length > 0) {
      return NextResponse.json({ success: false, error: 'An account with this email already exists.' }, { status: 409 });
    }

    const hashed = hashPasswordPbkdf2(password);
    const [ins]: any = await pool.query(
      `INSERT INTO users (name, email, phone, password, role, is_verified, verification_status, account_status, preferred_language)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'en')`,
      [name, email, phone, hashed, role, role === 'admin' || role === 'farmer' ? 1 : 0, role === 'admin' || role === 'farmer' ? 'VERIFIED' : 'UNVERIFIED']
    );

    await logAdminAudit({
      adminUserId: auth.user.id,
      adminEmail: auth.user.email,
      action: 'ADMIN_CREATE_USER',
      targetType: 'user',
      targetId: ins.insertId,
      details: { email, role },
      ipAddress: auth.adminContext.clientIp,
      userAgent: auth.adminContext.userAgent,
    });

    return NextResponse.json({ success: true, userId: String(ins.insertId) }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// PATCH /api/admin/users - Verify farmer, suspend/activate account, or update role (audit-logged)
export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const userId = Number(body.userId);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return NextResponse.json({ success: false, error: 'Valid userId is required.' }, { status: 400 });
    }

    const pool = getDbPool();
    const [rows]: any = await pool.query('SELECT id, email, role, is_verified, verification_status, account_status FROM users WHERE id = ? LIMIT 1', [userId]);
    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: 'User not found.' }, { status: 404 });
    }
    const target = rows[0];

    const updates: string[] = [];
    const params: any[] = [];
    const auditDetails: Record<string, any> = {};

    if (typeof body.isVerified === 'boolean') {
      const verificationStatus = body.isVerified ? 'VERIFIED' : 'UNVERIFIED';
      updates.push('is_verified = ?', 'verification_status = ?');
      params.push(body.isVerified ? 1 : 0, verificationStatus);
      auditDetails.isVerified = body.isVerified;
    }

    if (body.accountStatus) {
      const nextStatus = String(body.accountStatus).toUpperCase();
      if (!['ACTIVE', 'SUSPENDED', 'LOCKED'].includes(nextStatus)) {
        return NextResponse.json({ success: false, error: 'Invalid accountStatus.' }, { status: 400 });
      }
      if (Number(target.id) === Number(auth.user.id) && nextStatus !== 'ACTIVE') {
        return NextResponse.json({ success: false, error: 'Cannot suspend your own active admin account.' }, { status: 400 });
      }
      updates.push('account_status = ?', 'suspension_reason = ?');
      params.push(nextStatus, nextStatus === 'ACTIVE' ? null : String(body.reason || 'Suspended by Super Admin').slice(0, 250));
      auditDetails.accountStatus = nextStatus;
      auditDetails.reason = body.reason || null;

      if (nextStatus !== 'ACTIVE') {
        await pool.query('UPDATE admin_sessions SET revoked_at = NOW() WHERE admin_user_id = ? AND revoked_at IS NULL', [userId]);
      }
    }

    if (body.role) {
      const nextRole = String(body.role).toLowerCase();
      if (!['farmer', 'buyer', 'admin'].includes(nextRole)) {
        return NextResponse.json({ success: false, error: 'Invalid role.' }, { status: 400 });
      }
      if (Number(target.id) === Number(auth.user.id) && nextRole !== 'admin') {
        return NextResponse.json({ success: false, error: 'Cannot demote your own Super Admin account.' }, { status: 400 });
      }
      if (String(target.role).toLowerCase() === 'admin' && nextRole !== 'admin') {
        const [[admCount]]: any = await pool.query("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND account_status = 'ACTIVE'");
        if (Number(admCount?.cnt || 0) <= 1) {
          return NextResponse.json({ success: false, error: 'Cannot demote the last active Super Administrator.' }, { status: 400 });
        }
      }
      updates.push('role = ?');
      params.push(nextRole);
      auditDetails.previousRole = target.role;
      auditDetails.newRole = nextRole;
    }

    if (updates.length === 0) {
      return NextResponse.json({ success: false, error: 'No valid fields to update.' }, { status: 400 });
    }

    params.push(userId);
    await pool.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

    await logAdminAudit({
      adminUserId: auth.user.id,
      adminEmail: auth.user.email,
      action: 'ADMIN_UPDATE_USER',
      targetType: 'user',
      targetId: userId,
      details: auditDetails,
      ipAddress: auth.adminContext.clientIp,
      userAgent: auth.adminContext.userAgent,
    });

    return NextResponse.json({ success: true, userId: String(userId), ...auditDetails });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

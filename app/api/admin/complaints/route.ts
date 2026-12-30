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

    const [tickets]: any = await pool.query('SELECT * FROM complaints ORDER BY id DESC LIMIT 100');
    const [notifications]: any = await pool.query(
      `SELECT n.id, n.user_id, n.category, n.title, n.message, n.priority, n.is_read, n.created_at,
              u.name AS user_name, u.role AS user_role
       FROM notifications n
       LEFT JOIN users u ON n.user_id = u.id
       ORDER BY n.id DESC
       LIMIT 40`
    );

    return NextResponse.json({
      success: true,
      tickets: (tickets || []).map((t: any) => ({
        id: String(t.id),
        ticketCode: t.ticket_code,
        orderNumber: t.order_number || '',
        complainantName: t.complainant_name,
        complainantRole: t.complainant_role,
        complainantPhone: t.complainant_phone || '',
        category: t.category,
        severity: t.severity,
        title: t.title,
        description: t.description,
        evidenceUrl: t.evidence_url || null,
        claimAmount: t.claim_amount != null ? Number(t.claim_amount) : null,
        status: t.status,
        resolutionNotes: t.resolution_notes || '',
        assignedMediator: t.assigned_mediator || 'Unassigned',
        filedAt: t.created_at ? new Date(t.created_at).toLocaleString('en-IN') : '',
      })),
      recentNotifications: notifications || [],
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const body = await req.json();
    const pool = getDbPool();

    if (body.type === 'broadcast_notification') {
      const title = String(body.title || '').trim();
      const message = String(body.message || '').trim();
      const targetRole = String(body.targetRole || 'ALL').toUpperCase();
      const category = String(body.category || 'System').trim();
      const priority = String(body.priority || 'NORMAL').toUpperCase();

      if (!title || !message) {
        return NextResponse.json({ success: false, error: 'Title and message are required.' }, { status: 400 });
      }

      const roleFilter =
        targetRole === 'FARMER' ? "WHERE role = 'farmer'" : targetRole === 'BUYER' ? "WHERE role = 'buyer'" : '';
      const [users]: any = await pool.query(`SELECT id FROM users ${roleFilter}`);
      let sentCount = 0;
      for (const u of users || []) {
        await pool.query(
          `INSERT INTO notifications (user_id, category, title, message, priority, link_url, is_read, dedup_key)
           VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
          [u.id, category, title, message, priority, body.linkUrl || '/notifications', `adm-bc-${Date.now()}-${u.id}`]
        );
        sentCount++;
      }

      await logAdminAudit({
        adminUserId: auth.user.id,
        adminEmail: auth.user.email,
        action: 'ADMIN_BROADCAST_NOTIFICATION',
        targetType: 'notification',
        details: { targetRole, title, sentCount },
        ipAddress: auth.adminContext.clientIp,
        userAgent: auth.adminContext.userAgent,
      });

      return NextResponse.json({ success: true, sentCount });
    }

    // Create genuine complaint ticket
    const title = String(body.title || '').trim();
    const description = String(body.description || '').trim();
    const complainantName = String(body.complainantName || '').trim();
    if (!title || !description || !complainantName) {
      return NextResponse.json({ success: false, error: 'Complainant name, title, and description are required.' }, { status: 400 });
    }

    const ticketCode = `TKT-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
    const [ins]: any = await pool.query(
      `INSERT INTO complaints
         (ticket_code, order_number, complainant_name, complainant_role, complainant_phone,
          category, severity, title, description, claim_amount, status, assigned_mediator)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)`,
      [
        ticketCode,
        body.orderNumber || null,
        complainantName,
        ['BUYER', 'FARMER', 'ADMIN'].includes(String(body.complainantRole).toUpperCase())
          ? String(body.complainantRole).toUpperCase()
          : 'BUYER',
        body.complainantPhone || null,
        body.category || 'Order & Delivery',
        ['Low', 'Medium', 'High', 'Critical'].includes(body.severity) ? body.severity : 'Medium',
        title,
        description,
        body.claimAmount ? Number(body.claimAmount) : null,
        auth.user.name,
      ]
    );

    await logAdminAudit({
      adminUserId: auth.user.id,
      adminEmail: auth.user.email,
      action: 'ADMIN_CREATE_COMPLAINT',
      targetType: 'complaint',
      targetId: ins.insertId,
      details: { ticketCode, title },
      ipAddress: auth.adminContext.clientIp,
      userAgent: auth.adminContext.userAgent,
    });

    return NextResponse.json({ success: true, ticketCode, id: String(ins.insertId) }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) return auth.response;
    const body = await req.json();
    const id = Number(body.id);
    if (!id) {
      return NextResponse.json({ success: false, error: 'Valid complaint id is required.' }, { status: 400 });
    }

    const status = String(body.status || 'IN_PROGRESS').toUpperCase();
    if (!['OPEN', 'IN_PROGRESS', 'RESOLVED', 'DISMISSED'].includes(status)) {
      return NextResponse.json({ success: false, error: 'Invalid status.' }, { status: 400 });
    }

    const pool = getDbPool();
    await pool.query(
      'UPDATE complaints SET status = ?, resolution_notes = ?, assigned_mediator = ? WHERE id = ?',
      [status, body.resolutionNotes || null, body.assignedMediator || auth.user.name, id]
    );

    await logAdminAudit({
      adminUserId: auth.user.id,
      adminEmail: auth.user.email,
      action: 'ADMIN_UPDATE_COMPLAINT',
      targetType: 'complaint',
      targetId: id,
      details: { status, resolutionNotes: body.resolutionNotes || null },
      ipAddress: auth.adminContext.clientIp,
      userAgent: auth.adminContext.userAgent,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { getSessionUserId } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

// GET /api/notifications
export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ success: true, authenticated: false, notifications: [] });
    }

    const pool = getDbPool();
    const [rows]: any = await pool.query(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50',
      [userId]
    );

    return NextResponse.json({
      success: true,
      authenticated: true,
      notifications: rows.map((r: any) => ({
        id: String(r.id),
        category: r.category,
        title: r.title,
        message: r.message,
        timestamp: r.created_at ? new Date(r.created_at).toISOString() : '',
        isRead: Boolean(r.is_read === 1),
        linkUrl: r.link_url || undefined,
        priority: r.priority || 'NORMAL',
      })),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// PATCH /api/notifications - mark read / mark all read
export async function PATCH(req: NextRequest) {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    const body = await req.json();
    const pool = getDbPool();
    if (body.markAll) {
      await pool.query('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [userId]);
    } else if (body.id) {
      await pool.query('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [
        Number(body.id),
        userId,
      ]);
    }
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

// DELETE /api/notifications?id=...
export async function DELETE(req: NextRequest) {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get('id'));
    if (!id) {
      return NextResponse.json({ success: false, error: 'Valid ID required.' }, { status: 400 });
    }
    const pool = getDbPool();
    await pool.query('DELETE FROM notifications WHERE id = ? AND user_id = ?', [id, userId]);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

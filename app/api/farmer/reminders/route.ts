import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';

export const runtime = 'nodejs';

// GET /api/farmer/reminders
export async function GET() {
  try {
    const pool = getDbPool();
    const [rows]: any = await pool.query(
      'SELECT * FROM harvest_reminders ORDER BY expected_harvest_date ASC, id ASC'
    );

    const formatted = rows.map((r: any) => ({
      id: `rem-${r.id}`,
      dbId: r.id,
      cropName: r.crop_name,
      cropVariety: r.crop_variety,
      fieldLocation: r.field_name,
      plantingDate: r.planting_date ? new Date(r.planting_date).toISOString().split('T')[0] : '',
      expectedHarvestDate: r.expected_harvest_date ? new Date(r.expected_harvest_date).toISOString().split('T')[0] : '',
      reminderDate: r.reminder_date ? new Date(r.reminder_date).toISOString().split('T')[0] : '',
      scheduleType: r.schedule_type,
      status: r.status,
      notes: r.notes || '',
      createdAt: r.created_at,
    }));

    return NextResponse.json({ success: true, count: formatted.length, data: formatted });
  } catch (error: any) {
    console.error('Error fetching harvest reminders:', error);
    return NextResponse.json({ success: false, error: error.message || 'Database error' }, { status: 500 });
  }
}

// POST /api/farmer/reminders (Automatic Once-Only Harvest Reminder)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      cropName,
      cropVariety,
      fieldName,
      plantingDate,
      expectedHarvestDate,
      scheduleType = '3_DAYS_BEFORE',
      customReminderDate,
      notes,
      userId = 1,
    } = body;

    if (!cropName || !fieldName || !plantingDate || !expectedHarvestDate) {
      return NextResponse.json(
        { success: false, error: 'Crop name, field name, planting date, and expected harvest date are required.' },
        { status: 400 }
      );
    }

    // Calculate reminder date based on scheduleType
    const harvestDateObj = new Date(expectedHarvestDate);
    let reminderDateObj = new Date(harvestDateObj);

    if (scheduleType === '1_DAY_BEFORE') {
      reminderDateObj.setDate(reminderDateObj.getDate() - 1);
    } else if (scheduleType === '3_DAYS_BEFORE') {
      reminderDateObj.setDate(reminderDateObj.getDate() - 3);
    } else if (scheduleType === '7_DAYS_BEFORE') {
      reminderDateObj.setDate(reminderDateObj.getDate() - 7);
    } else if (scheduleType === 'CUSTOM' && customReminderDate) {
      reminderDateObj = new Date(customReminderDate);
    }
    // ON_HARVEST keeps harvestDateObj

    const reminderDateStr = reminderDateObj.toISOString().split('T')[0];

    const pool = getDbPool();

    // Check if duplicate already exists via unique constraint check
    const [existing]: any = await pool.query(
      `SELECT id, status FROM harvest_reminders 
       WHERE user_id = ? AND crop_name = ? AND planting_date = ? AND schedule_type = ?`,
      [userId, cropName, plantingDate, scheduleType]
    );

    if (existing && existing.length > 0) {
      return NextResponse.json({
        success: false,
        isDuplicate: true,
        error: `A reminder for ${cropName} (planted on ${plantingDate}) with schedule ${scheduleType} already exists. To prevent duplicate alerts, reminders are strictly generated once.`,
        existingId: existing[0].id,
      }, { status: 409 });
    }

    const [res]: any = await pool.query(
      `INSERT INTO harvest_reminders 
       (user_id, crop_name, crop_variety, field_name, planting_date, expected_harvest_date, reminder_date, schedule_type, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?)`,
      [
        userId,
        cropName,
        cropVariety || null,
        fieldName,
        plantingDate,
        expectedHarvestDate,
        reminderDateStr,
        scheduleType,
        notes || 'Automatic once-only harvest alert generated from crop calendar registration.',
      ]
    );

    return NextResponse.json({
      success: true,
      message: 'Automatic harvest reminder registered once successfully in database.',
      id: res.insertId,
      reminderDate: reminderDateStr,
    });
  } catch (error: any) {
    if (error.code === 'ER_DUP_ENTRY') {
      return NextResponse.json(
        { success: false, isDuplicate: true, error: 'A reminder with this exact planting date and schedule already exists (enforced by MySQL unique constraint).' },
        { status: 409 }
      );
    }
    console.error('Error creating harvest reminder:', error);
    return NextResponse.json({ success: false, error: error.message || 'Database error' }, { status: 500 });
  }
}

// PATCH /api/farmer/reminders (Update status: ACKNOWLEDGED, COMPLETED, CANCELLED)
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, status } = body;

    if (!id || !status) {
      return NextResponse.json({ success: false, error: 'Reminder ID and status are required.' }, { status: 400 });
    }

    const cleanId = String(id).replace('rem-', '');
    const pool = getDbPool();

    await pool.query('UPDATE harvest_reminders SET status = ? WHERE id = ?', [status, cleanId]);

    return NextResponse.json({ success: true, message: `Reminder status updated to ${status}.` });
  } catch (error: any) {
    console.error('Error updating harvest reminder:', error);
    return NextResponse.json({ success: false, error: error.message || 'Database error' }, { status: 500 });
  }
}

// DELETE /api/farmer/reminders
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Reminder ID is required.' }, { status: 400 });
    }

    const cleanId = String(id).replace('rem-', '');
    const pool = getDbPool();

    await pool.query('DELETE FROM harvest_reminders WHERE id = ?', [cleanId]);

    return NextResponse.json({ success: true, message: 'Harvest reminder deleted successfully.' });
  } catch (error: any) {
    console.error('Error deleting harvest reminder:', error);
    return NextResponse.json({ success: false, error: error.message || 'Database error' }, { status: 500 });
  }
}

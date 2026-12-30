import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireAuthenticatedFarmer } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

/**
 * POST /api/farmer/payment-account/set-primary
 * Sets a verified bank account as the primary settlement account.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const farmer = auth.farmer;
    const body = await req.json();
    const { accountId } = body;

    if (!accountId) {
      return NextResponse.json({ success: false, error: 'Account ID is required.' }, { status: 400 });
    }

    const pool = getDbPool();
    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      // Check account belongs to farmer
      const [rows]: any = await conn.execute(
        'SELECT id FROM farmer_payment_accounts WHERE id = ? AND farmer_id = ?',
        [accountId, farmer.id]
      );

      if (!rows || rows.length === 0) {
        await conn.rollback();
        return NextResponse.json({ success: false, error: 'Account not found.' }, { status: 404 });
      }

      // Unset previous primary
      await conn.execute('UPDATE farmer_payment_accounts SET is_primary = 0 WHERE farmer_id = ?', [
        farmer.id,
      ]);

      // Set new primary
      await conn.execute(
        'UPDATE farmer_payment_accounts SET is_primary = 1, updated_at = NOW() WHERE id = ? AND farmer_id = ?',
        [accountId, farmer.id]
      );

      await conn.commit();

      return NextResponse.json({
        success: true,
        message: 'Account successfully selected as primary settlement destination.',
      });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (error: any) {
    console.error('Error setting primary account:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update primary account' },
      { status: 500 }
    );
  }
}

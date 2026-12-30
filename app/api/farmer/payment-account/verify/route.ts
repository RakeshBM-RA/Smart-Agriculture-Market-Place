import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import { requireAuthenticatedFarmer } from '@/lib/auth/getFarmerUser';
import { lookupIfscFromDirectory } from '@/lib/services/ifscLookup';

export const runtime = 'nodejs';

const UPI_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z0-9.\-_]{2,64}$/;

// POST /api/farmer/payment-account/verify
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const farmer = auth.farmer;

    const body = await req.json();
    const accountId = Number(body.accountId);
    if (!accountId || isNaN(accountId)) {
      return NextResponse.json({ success: false, error: 'Valid accountId is required.' }, { status: 400 });
    }

    const pool = getDbPool();
    const [rows]: any = await pool.query(
      'SELECT * FROM farmer_payment_accounts WHERE id = ? AND farmer_id = ? LIMIT 1',
      [accountId, farmer.id]
    );
    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: 'Settlement account not found.' }, { status: 404 });
    }

    const acc = rows[0];
    const ifscCheck = await lookupIfscFromDirectory(acc.ifsc_code);
    if (!ifscCheck.found) {
      await pool.query(
        "UPDATE farmer_payment_accounts SET verification_status = 'IFSC_UNVERIFIED', updated_at = NOW() WHERE id = ?",
        [accountId]
      );
      return NextResponse.json(
        {
          success: false,
          verificationStatus: 'IFSC_UNVERIFIED',
          error: ifscCheck.error || 'IFSC code could not be verified against directory.',
        },
        { status: 422 }
      );
    }

    if (acc.upi_id && !UPI_REGEX.test(String(acc.upi_id))) {
      return NextResponse.json(
        { success: false, error: 'Saved UPI ID format is invalid.' },
        { status: 400 }
      );
    }

    await pool.query(
      `UPDATE farmer_payment_accounts
       SET verification_status = 'VERIFIED',
           bank_name = COALESCE(NULLIF(?, ''), bank_name),
           branch_name = COALESCE(NULLIF(?, ''), branch_name),
           updated_at = NOW()
       WHERE id = ?`,
      [ifscCheck.bank || '', ifscCheck.branch || '', accountId]
    );

    return NextResponse.json({
      success: true,
      verificationStatus: 'VERIFIED',
      ifscDetails: ifscCheck,
      message: `Verified via RBI/NPCI IFSC directory (${ifscCheck.bank}, ${ifscCheck.branch}).`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Verification failed' }, { status: 500 });
  }
}

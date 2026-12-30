import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getDbPool } from '@/lib/db/mysql';
import { requireAuthenticatedFarmer } from '@/lib/auth/getFarmerUser';
import { lookupIfscFromDirectory } from '@/lib/services/ifscLookup';

export const runtime = 'nodejs';

function encryptBankAccountNumber(plainAcc: string): string {
  const secret = process.env.SESSION_SECRET || process.env.PAYMENT_GATEWAY_SECRET || 'agrismart_bank_fallback_key_2026_secret';
  const key = crypto.createHash('sha256').update(secret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainAcc, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

// Regex for valid Indian IFSC: 4 alphabetic characters, followed by 0, followed by 6 alphanumeric characters
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
// Regex for valid UPI ID: username@bank / handle
const UPI_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z0-9.\-_]{2,64}$/;
// Regex for Indian Bank Account: 9 to 18 digits
const ACC_REGEX = /^\d{9,18}$/;

/**
 * GET /api/farmer/payment-account
 * Returns saved bank accounts and UPI details for the authenticated farmer.
 * Never exposes raw full bank account numbers.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const farmer = auth.farmer;
    const pool = getDbPool();

    const [rows]: any = await pool.query(
      `SELECT 
        id, 
        farmer_id, 
        account_holder_name, 
        bank_name, 
        account_number_masked, 
        ifsc_code, 
        branch_name, 
        account_type, 
        upi_id, 
        qr_code_url, 
        is_primary, 
        verification_status, 
        created_at, 
        updated_at
       FROM farmer_payment_accounts 
       WHERE farmer_id = ?
       ORDER BY is_primary DESC, id DESC`,
      [farmer.id]
    );

    const primaryAccount = rows.find((r: any) => r.is_primary === 1) || rows[0] || null;

    return NextResponse.json({
      success: true,
      farmer: {
        id: farmer.id,
        name: farmer.name,
      },
      accounts: rows,
      primaryAccount,
    });
  } catch (error: any) {
    console.error('Error fetching farmer payment accounts:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch payment details' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/farmer/payment-account
 * Adds a new bank account for the authenticated farmer.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const farmer = auth.farmer;
    const body = await req.json();

    const {
      accountHolderName,
      bankName,
      accountNumber,
      confirmAccountNumber,
      ifscCode,
      branchName,
      accountType = 'Savings',
      upiId,
      isPrimary = true,
    } = body;

    // 1. Validation
    if (!accountHolderName || accountHolderName.trim().length < 2) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid Account Holder Name (minimum 2 characters).' },
        { status: 400 }
      );
    }

    if (!bankName || bankName.trim().length < 2) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid Bank Name.' },
        { status: 400 }
      );
    }

    const cleanAcc = String(accountNumber || '').trim();
    const cleanConfirm = String(confirmAccountNumber || '').trim();

    if (!ACC_REGEX.test(cleanAcc)) {
      return NextResponse.json(
        { success: false, error: 'Bank Account Number must be between 9 and 18 numeric digits.' },
        { status: 400 }
      );
    }

    if (cleanAcc !== cleanConfirm) {
      return NextResponse.json(
        { success: false, error: 'Account Number and Confirm Account Number do not match.' },
        { status: 400 }
      );
    }

    const cleanIfsc = String(ifscCode || '').trim().toUpperCase();
    if (!IFSC_REGEX.test(cleanIfsc)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid IFSC Code format. Must be 11 characters (e.g. SBIN0040182, HDFC0001234).',
        },
        { status: 400 }
      );
    }

    const cleanUpi = upiId ? String(upiId).trim().toLowerCase() : null;
    if (cleanUpi && !UPI_REGEX.test(cleanUpi)) {
      return NextResponse.json(
        { success: false, error: 'Invalid UPI ID format. Must be in format user@bank (e.g. farmer@oksbi).' },
        { status: 400 }
      );
    }

    const validAccTypes = ['Savings', 'Current'];
    const normAccType = validAccTypes.includes(accountType) ? accountType : 'Savings';

    // 2. Safe Masking + AES-256-GCM encryption (Never store or return plaintext account numbers)
    const maskedNumber = `••••••••${cleanAcc.slice(-4)}`;
    const encryptedNumber = encryptBankAccountNumber(cleanAcc);

    // Check IFSC directory to set honest verification status
    const ifscLookup = await lookupIfscFromDirectory(cleanIfsc);
    const verificationStatus = ifscLookup.found ? 'VERIFIED' : 'PENDING_VERIFICATION';
    const resolvedBranch = (branchName ? branchName.trim() : '') || ifscLookup.branch || 'Manual Branch';
    const resolvedBank = bankName.trim() || ifscLookup.bank || '';

    const pool = getDbPool();
    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      // If set as primary, unset other primary accounts
      if (isPrimary) {
        await conn.execute(
          'UPDATE farmer_payment_accounts SET is_primary = 0 WHERE farmer_id = ?',
          [farmer.id]
        );
      }

      const [insertRes]: any = await conn.execute(
        `INSERT INTO farmer_payment_accounts
          (farmer_id, account_holder_name, bank_name, account_number_masked, account_number_encrypted, ifsc_code, branch_name, account_type, upi_id, is_primary, verification_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          farmer.id,
          accountHolderName.trim(),
          resolvedBank,
          maskedNumber,
          encryptedNumber,
          cleanIfsc,
          resolvedBranch,
          normAccType,
          cleanUpi,
          isPrimary ? 1 : 0,
          verificationStatus,
        ]
      );

      await conn.commit();

      return NextResponse.json({
        success: true,
        message: ifscLookup.found
          ? 'Bank account saved, encrypted, and IFSC-verified.'
          : 'Bank account saved securely (IFSC directory unverified — manual branch kept).',
        accountId: insertRes.insertId,
        account: {
          id: insertRes.insertId,
          farmerId: farmer.id,
          accountHolderName: accountHolderName.trim(),
          bankName: resolvedBank,
          accountNumberMasked: maskedNumber,
          ifscCode: cleanIfsc,
          branchName: resolvedBranch,
          accountType: normAccType,
          upiId: cleanUpi,
          isPrimary: Boolean(isPrimary),
          verificationStatus,
        },
      });
    } catch (dbErr) {
      await conn.rollback();
      throw dbErr;
    } finally {
      conn.release();
    }
  } catch (error: any) {
    console.error('Error saving bank account:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to save bank account details' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/farmer/payment-account
 * Updates an existing bank account for the authenticated farmer.
 */
export async function PUT(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const farmer = auth.farmer;
    const body = await req.json();

    const {
      id,
      accountHolderName,
      bankName,
      accountNumber,
      confirmAccountNumber,
      ifscCode,
      branchName,
      accountType = 'Savings',
      upiId,
      isPrimary,
      confirmed = false,
    } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Account ID is required for editing.' }, { status: 400 });
    }

    if (!confirmed) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please confirm your request to modify your settlement bank details.',
        },
        { status: 400 }
      );
    }

    const pool = getDbPool();

    // Verify account belongs to authenticated farmer
    const [existingRows]: any = await pool.query(
      'SELECT * FROM farmer_payment_accounts WHERE id = ? AND farmer_id = ?',
      [id, farmer.id]
    );

    if (!existingRows || existingRows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Account not found or access denied.' },
        { status: 404 }
      );
    }

    const existing = existingRows[0];

    // If new account number provided, validate and encrypt it
    let maskedNumber = existing.account_number_masked;
    let encryptedNumber = existing.account_number_encrypted;
    if (accountNumber && accountNumber.trim() && accountNumber !== existing.account_number_masked) {
      const cleanAcc = accountNumber.trim();
      const cleanConfirm = String(confirmAccountNumber || '').trim();

      if (!ACC_REGEX.test(cleanAcc)) {
        return NextResponse.json(
          { success: false, error: 'Account Number must be between 9 and 18 numeric digits.' },
          { status: 400 }
        );
      }
      if (cleanAcc !== cleanConfirm) {
        return NextResponse.json(
          { success: false, error: 'Account Number and Confirm Account Number do not match.' },
          { status: 400 }
        );
      }
      maskedNumber = `••••••••${cleanAcc.slice(-4)}`;
      encryptedNumber = encryptBankAccountNumber(cleanAcc);
    }

    const cleanIfsc = ifscCode ? String(ifscCode).trim().toUpperCase() : existing.ifsc_code;
    if (ifscCode && !IFSC_REGEX.test(cleanIfsc)) {
      return NextResponse.json(
        { success: false, error: 'Invalid IFSC format. Must be 11 characters (e.g. SBIN0040182).' },
        { status: 400 }
      );
    }

    const ifscLookup = await lookupIfscFromDirectory(cleanIfsc);
    const verificationStatus = ifscLookup.found ? 'VERIFIED' : 'PENDING_VERIFICATION';

    const cleanUpi = upiId !== undefined ? (upiId ? String(upiId).trim().toLowerCase() : null) : existing.upi_id;
    if (cleanUpi && !UPI_REGEX.test(cleanUpi)) {
      return NextResponse.json(
        { success: false, error: 'Invalid UPI ID format (e.g. farmer@oksbi).' },
        { status: 400 }
      );
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      if (isPrimary) {
        await conn.execute(
          'UPDATE farmer_payment_accounts SET is_primary = 0 WHERE farmer_id = ?',
          [farmer.id]
        );
      }

      await conn.execute(
        `UPDATE farmer_payment_accounts SET
          account_holder_name = ?,
          bank_name = ?,
          account_number_masked = ?,
          account_number_encrypted = ?,
          ifsc_code = ?,
          branch_name = ?,
          account_type = ?,
          upi_id = ?,
          is_primary = ?,
          verification_status = ?,
          updated_at = NOW()
         WHERE id = ? AND farmer_id = ?`,
        [
          accountHolderName ? accountHolderName.trim() : existing.account_holder_name,
          bankName ? bankName.trim() : existing.bank_name,
          maskedNumber,
          encryptedNumber,
          cleanIfsc,
          branchName ? branchName.trim() : existing.branch_name,
          accountType || existing.account_type,
          cleanUpi,
          isPrimary !== undefined ? (isPrimary ? 1 : 0) : existing.is_primary,
          verificationStatus,
          id,
          farmer.id,
        ]
      );

      await conn.commit();

      return NextResponse.json({
        success: true,
        message: 'Bank account and settlement details updated successfully.',
      });
    } catch (updateErr) {
      await conn.rollback();
      throw updateErr;
    } finally {
      conn.release();
    }
  } catch (error: any) {
    console.error('Error updating bank account:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update bank details' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/farmer/payment-account
 * Deletes a bank account for the authenticated farmer.
 */
export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const farmer = auth.farmer;
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Account ID is required.' }, { status: 400 });
    }

    const pool = getDbPool();

    // Check count of accounts
    const [allAccs]: any = await pool.query(
      'SELECT id, is_primary FROM farmer_payment_accounts WHERE farmer_id = ?',
      [farmer.id]
    );

    if (allAccs.length <= 1) {
      return NextResponse.json(
        {
          success: false,
          error: 'You must maintain at least one bank account for receiving direct crop settlements.',
        },
        { status: 400 }
      );
    }

    await pool.query('DELETE FROM farmer_payment_accounts WHERE id = ? AND farmer_id = ?', [
      id,
      farmer.id,
    ]);

    // Ensure at least one account remains primary
    const [remaining]: any = await pool.query(
      'SELECT id, is_primary FROM farmer_payment_accounts WHERE farmer_id = ? ORDER BY id ASC',
      [farmer.id]
    );

    if (remaining.length > 0 && !remaining.some((r: any) => r.is_primary === 1)) {
      await pool.query('UPDATE farmer_payment_accounts SET is_primary = 1 WHERE id = ?', [
        remaining[0].id,
      ]);
    }

    return NextResponse.json({
      success: true,
      message: 'Bank account removed successfully.',
    });
  } catch (error: any) {
    console.error('Error deleting bank account:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete bank account' },
      { status: 500 }
    );
  }
}

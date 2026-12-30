import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { getDbPool } from '@/lib/db/mysql';
import { requireAuthenticatedFarmer } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

const UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads', 'farmer-qrs');

function ensureUploadDir() {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

/**
 * POST /api/farmer/payment-account/upload-qr
 * Uploads a verified farmer UPI QR code (PNG, JPG, JPEG)
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const farmer = auth.farmer;
    const contentType = req.headers.get('content-type') || '';

    ensureUploadDir();
    let qrUrl = '';
    let accountId: number | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file') as File | null;
      const accIdStr = formData.get('accountId') as string | null;
      if (accIdStr) accountId = parseInt(accIdStr, 10);

      if (!file) {
        return NextResponse.json({ success: false, error: 'No QR code image file provided.' }, { status: 400 });
      }

      // Validate file type
      const validMimes = ['image/png', 'image/jpeg', 'image/jpg'];
      if (!validMimes.includes(file.type)) {
        return NextResponse.json(
          { success: false, error: 'Invalid file format. Please upload a PNG, JPG, or JPEG QR code image.' },
          { status: 400 }
        );
      }

      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        return NextResponse.json(
          { success: false, error: 'Image file size exceeds maximum limit of 5MB.' },
          { status: 400 }
        );
      }

      const ext = file.type.includes('png') ? 'png' : 'jpg';
      const filename = `qr_farmer_${farmer.id}_${Date.now()}.${ext}`;
      const filePath = path.join(UPLOAD_DIR, filename);

      const buffer = Buffer.from(await file.arrayBuffer());
      fs.writeFileSync(filePath, buffer);

      qrUrl = `/uploads/farmer-qrs/${filename}`;
    } else {
      // JSON body with base64 Data URL
      const body = await req.json();
      const { imageData, accountId: accId } = body;
      if (accId) accountId = parseInt(accId, 10);

      if (!imageData || !imageData.startsWith('data:image/')) {
        return NextResponse.json(
          { success: false, error: 'Invalid QR image data. Must be a valid image Data URL.' },
          { status: 400 }
        );
      }

      const match = imageData.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/);
      if (!match) {
        return NextResponse.json(
          { success: false, error: 'Unsupported image type. Only PNG, JPG, and JPEG are allowed.' },
          { status: 400 }
        );
      }

      const ext = match[1] === 'png' ? 'png' : 'jpg';
      const base64Data = match[2];
      const buffer = Buffer.from(base64Data, 'base64');

      if (buffer.length > 5 * 1024 * 1024) {
        return NextResponse.json(
          { success: false, error: 'Image file size exceeds maximum limit of 5MB.' },
          { status: 400 }
        );
      }

      const filename = `qr_farmer_${farmer.id}_${Date.now()}.${ext}`;
      const filePath = path.join(UPLOAD_DIR, filename);
      fs.writeFileSync(filePath, buffer);

      qrUrl = `/uploads/farmer-qrs/${filename}`;
    }

    // Update database record
    const pool = getDbPool();

    if (accountId) {
      await pool.query(
        'UPDATE farmer_payment_accounts SET qr_code_url = ?, updated_at = NOW() WHERE id = ? AND farmer_id = ?',
        [qrUrl, accountId, farmer.id]
      );
    } else {
      // Update primary account or latest account for this farmer
      await pool.query(
        `UPDATE farmer_payment_accounts 
         SET qr_code_url = ?, updated_at = NOW() 
         WHERE farmer_id = ? AND is_primary = 1`,
        [qrUrl, farmer.id]
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Farmer UPI QR Code uploaded and linked successfully.',
      qrCodeUrl: qrUrl,
    });
  } catch (error: any) {
    console.error('Error uploading farmer QR code:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to upload QR code' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/farmer/payment-account/upload-qr
 * Removes the saved UPI QR code
 */
export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;
    const farmer = auth.farmer;
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get('accountId');

    const pool = getDbPool();

    if (accountId) {
      await pool.query(
        'UPDATE farmer_payment_accounts SET qr_code_url = NULL, updated_at = NOW() WHERE id = ? AND farmer_id = ?',
        [accountId, farmer.id]
      );
    } else {
      await pool.query(
        'UPDATE farmer_payment_accounts SET qr_code_url = NULL, updated_at = NOW() WHERE farmer_id = ?',
        [farmer.id]
      );
    }

    return NextResponse.json({
      success: true,
      message: 'UPI QR code removed successfully.',
    });
  } catch (error: any) {
    console.error('Error deleting farmer QR code:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to remove QR code' },
      { status: 500 }
    );
  }
}

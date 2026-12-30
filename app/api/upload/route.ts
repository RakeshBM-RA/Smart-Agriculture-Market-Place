import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { requireAuthenticatedFarmer } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

const UPLOAD_ROOT = path.join(process.cwd(), 'public', 'uploads', 'products');
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB per image
const MAX_FILES = 6;
const ALLOWED_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function hasValidImageMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/webp') {
    return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

// POST /api/upload - Secure multi-image product upload (JPG, PNG, WEBP)
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedFarmer();
    if (!auth.ok) return auth.response;

    const formData = await req.formData();
    const rawFiles = formData.getAll('files');
    const singleFile = formData.get('file');
    const files: File[] = [];

    for (const item of rawFiles) {
      if (item instanceof File && item.size > 0) files.push(item);
    }
    if (singleFile instanceof File && singleFile.size > 0 && files.length === 0) {
      files.push(singleFile);
    }

    if (files.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Please select at least one product image file (JPG, PNG, or WEBP).' },
        { status: 400 }
      );
    }

    if (files.length > MAX_FILES) {
      return NextResponse.json(
        { success: false, error: `Maximum ${MAX_FILES} images can be uploaded at once.` },
        { status: 400 }
      );
    }

    if (!fs.existsSync(UPLOAD_ROOT)) {
      fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
    }

    const uploadedUrls: string[] = [];

    for (const file of files) {
      const ext = ALLOWED_TYPES[file.type.toLowerCase()];
      if (!ext) {
        return NextResponse.json(
          { success: false, error: `Unsupported file type "${file.type}". Allowed: JPG, JPEG, PNG, WEBP.` },
          { status: 400 }
        );
      }

      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { success: false, error: `File "${file.name}" exceeds 5MB limit.` },
          { status: 400 }
        );
      }

      const buf = Buffer.from(await file.arrayBuffer());
      if (!hasValidImageMagicBytes(buf, file.type.toLowerCase())) {
        return NextResponse.json(
          { success: false, error: `File "${file.name}" failed image binary signature validation.` },
          { status: 400 }
        );
      }

      const safeName = `prod_f${auth.farmer.id}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
      fs.writeFileSync(path.join(UPLOAD_ROOT, safeName), buf);
      uploadedUrls.push(`/uploads/products/${safeName}`);
    }

    return NextResponse.json({
      success: true,
      urls: uploadedUrls,
      count: uploadedUrls.length,
    });
  } catch (error: any) {
    console.error('Upload error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Image upload failed' },
      { status: 500 }
    );
  }
}

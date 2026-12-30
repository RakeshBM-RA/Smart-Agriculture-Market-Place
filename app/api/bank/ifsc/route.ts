import { NextRequest, NextResponse } from 'next/server';
import { IFSC_REGEX, lookupIfscFromDirectory } from '@/lib/services/ifscLookup';

export const runtime = 'nodejs';

// GET /api/bank/ifsc?code=SBIN0040182
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get('code') || '';
  const result = await lookupIfscFromDirectory(code);
  return NextResponse.json(result, {
    status: result.found ? 200 : IFSC_REGEX.test(code.trim().toUpperCase()) ? 404 : 400,
  });
}

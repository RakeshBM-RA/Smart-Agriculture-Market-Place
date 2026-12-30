import { NextRequest, NextResponse } from 'next/server';
import { verifyOnChainRecord } from '@/lib/blockchain/ledgerService';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get('query') || searchParams.get('txRef') || searchParams.get('orderId') || '';

    if (!query) {
      return NextResponse.json(
        { error: 'Query parameter (orderId, txRef, or txHash) is required' },
        { status: 400 }
      );
    }

    const verificationResult = await verifyOnChainRecord(query);
    return NextResponse.json(verificationResult);
  } catch (err: any) {
    console.error('Error in /api/blockchain/verify:', err);
    return NextResponse.json(
      { error: err.message || 'Blockchain verification lookup failed' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const query = body.query || body.txRef || body.orderId || '';

    if (!query) {
      return NextResponse.json(
        { error: 'Search query is required' },
        { status: 400 }
      );
    }

    const verificationResult = await verifyOnChainRecord(String(query));
    return NextResponse.json(verificationResult);
  } catch (err: any) {
    console.error('Error in POST /api/blockchain/verify:', err);
    return NextResponse.json(
      { error: err.message || 'Blockchain verification lookup failed' },
      { status: 500 }
    );
  }
}

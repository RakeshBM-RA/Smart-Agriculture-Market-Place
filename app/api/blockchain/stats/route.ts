import { NextResponse } from 'next/server';
import { getBlockchainLedgerStats } from '@/lib/blockchain/ledgerService';

export async function GET() {
  try {
    const stats = await getBlockchainLedgerStats();
    return NextResponse.json(stats);
  } catch (err: any) {
    console.error('Error in /api/blockchain/stats:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to fetch blockchain stats' },
      { status: 500 }
    );
  }
}

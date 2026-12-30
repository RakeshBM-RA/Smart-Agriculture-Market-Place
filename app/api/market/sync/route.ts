import { NextRequest, NextResponse } from 'next/server';
import { syncMarketPricesFromDataGov } from '@/lib/services/marketSyncService';
import { getSessionUserId } from '@/lib/auth/getFarmerUser';

export const runtime = 'nodejs';

// POST /api/market/sync - Triggers server-side synchronization from official AGMARKNET / data.gov.in API
export async function POST(req: NextRequest) {
  try {
    const uid = await getSessionUserId();
    if (!uid) {
      return NextResponse.json(
        { success: false, error: 'Authentication required to trigger market data synchronization.' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const result = await syncMarketPricesFromDataGov({
      force: true,
      stateFilter: body.state || undefined,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 502 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Sync error' },
      { status: 500 }
    );
  }
}

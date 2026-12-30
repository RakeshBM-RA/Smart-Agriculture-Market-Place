import { NextRequest, NextResponse } from 'next/server';
import { queryMarketPrices } from '@/lib/services/marketSyncService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/market/mandi
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = searchParams.get('search');
    const category = searchParams.get('category');
    const state = searchParams.get('state');
    const district = searchParams.get('district');
    const city = searchParams.get('city');
    const location = searchParams.get('location');
    const mandi = searchParams.get('mandi');
    const sync = searchParams.get('sync') === 'true';
    const limit = Number(searchParams.get('limit')) || 150;

    const result = await queryMarketPrices({
      search,
      category,
      state,
      district,
      city,
      location,
      mandi,
      sync,
      limit,
    });

    return NextResponse.json({
      success: true,
      count: result.records.length,
      totalMatched: result.totalMatched,
      data: result.records,
      locationContext: result.locationContext,
      lastSync: result.lastSync,
      usingSampleKey: result.usingSampleKey,
      timestamp: new Date().toISOString(),
      officialSourceNotice:
        'Official daily wholesale price reports from AGMARKNET / Government of India Open Government Data (data.gov.in). 1 Quintal = 100 kg (₹/kg = ₹/Quintal ÷ 100). Reports reflect latest daily mandi arrivals rather than live tick-by-tick exchange quotes.',
    });
  } catch (error: any) {
    console.error('Error fetching mandi prices:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Mandi API error' },
      { status: 500 }
    );
  }
}

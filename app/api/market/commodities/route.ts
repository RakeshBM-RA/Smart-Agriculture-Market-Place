import { NextRequest, NextResponse } from 'next/server';
import { getDbPool } from '@/lib/db/mysql';
import {
  ensureCommoditiesSeeded,
  resolveLocationContext,
  queryMarketPrices,
} from '@/lib/services/marketSyncService';
import { normalizeCommodityKey } from '@/lib/data/commodityCatalog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/market/commodities?q=tom&category=Vegetables&location=Mangaluru,+Karnataka
export async function GET(req: NextRequest) {
  try {
    await ensureCommoditiesSeeded();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    const category = (searchParams.get('category') || '').trim();
    const location = searchParams.get('location');
    const includePrices = searchParams.get('includePrices') !== 'false';

    const pool = getDbPool();
    let sql = 'SELECT * FROM commodities_catalog WHERE is_active = 1';
    const params: any[] = [];

    if (category && category !== 'All') {
      sql += ' AND LOWER(category) = LOWER(?)';
      params.push(category);
    }

    if (q) {
      const canon = normalizeCommodityKey(q);
      sql += ' AND (LOWER(name) LIKE ? OR canonical_key LIKE ? OR CAST(aliases AS CHAR) LIKE ?)';
      const like = `%${q.toLowerCase()}%`;
      params.push(like, `%${canon}%`, like);
    }

    sql += ' ORDER BY name ASC';
    const [catalogRows]: any = await pool.query(sql, params);

    // Optional location-aware latest market price lookup for returned commodities
    let priceByCanonical = new Map<string, any>();
    if (includePrices) {
      const mResult = await queryMarketPrices({
        location,
        category: category && category !== 'All' ? category : undefined,
        limit: 300,
      });
      for (const rec of mResult.records) {
        if (!priceByCanonical.has(rec.canonicalKey)) {
          priceByCanonical.set(rec.canonicalKey, rec);
        }
      }
    }

    const commodities = catalogRows.map((c: any) => {
      let aliases: string[] = [];
      try {
        aliases = Array.isArray(c.aliases) ? c.aliases : JSON.parse(c.aliases || '[]');
      } catch {
        aliases = [];
      }
      const match = priceByCanonical.get(c.canonical_key) || null;
      return {
        id: c.id,
        name: c.name,
        canonicalKey: c.canonical_key,
        category: c.category,
        aliases,
        defaultUnit: c.default_unit || 'kg',
        seasonality: c.seasonality || null,
        source: c.source,
        priceAvailable: Boolean(match),
        latestBenchmark: match,
      };
    });

    return NextResponse.json({
      success: true,
      count: commodities.length,
      locationContext: resolveLocationContext({ location }),
      commodities,
    });
  } catch (error: any) {
    console.error('Error loading commodities catalog:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to load commodities catalog' },
      { status: 500 }
    );
  }
}

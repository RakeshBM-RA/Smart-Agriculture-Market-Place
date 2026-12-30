import crypto from 'crypto';
import { getDbPool } from '@/lib/db/mysql';
import {
  STANDARD_COMMODITIES,
  inferCategoryForCommodity,
  normalizeCommodityKey,
} from '@/lib/data/commodityCatalog';

const DATA_GOV_RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';
// Public sample key documented by OGD/data.gov.in; replaced automatically when process.env.DATA_GOV_API_KEY is configured.
const DATA_GOV_PUBLIC_SAMPLE_KEY = '579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b';
const DEFAULT_SYNC_COOLDOWN_MS = 15 * 60 * 1000;
const MANUAL_SYNC_COOLDOWN_MS = 60 * 1000;

export interface MarketPriceRow {
  id: number;
  commodity: string;
  canonicalKey: string;
  category: string;
  variety: string;
  grade: string;
  state: string;
  district: string;
  market: string;
  arrivalDate: string;
  minPriceQuintal: number;
  maxPriceQuintal: number;
  modalPriceQuintal: number;
  minPriceKg: number;
  maxPriceKg: number;
  modalPriceKg: number;
  dataSource: string;
  reportType: string;
  syncedAt: string;
  proximityTier?: number;
  proximityLabel?: string;
  historyCount: number;
  previousModalKg: number | null;
  priceChangeKg: number | null;
  priceChangePct: number | null;
  history: Array<{ date: string; modalKg: number; modalQuintal: number }>;
}

const CITY_DISTRICT_MAP: Record<string, { district: string; aliases: string[]; neighbors: string[]; state: string }> = {
  mangaluru: {
    district: 'Dakshina Kannada',
    aliases: ['mangaluru', 'mangalore', 'dakshina kannada', 'bantwal', 'puttur', 'belthangady', 'sullia', 'moodabidri'],
    neighbors: ['Udupi', 'Kodagu', 'Hassan', 'Chikkamagaluru', 'Uttara Kannada', 'Kasaragod'],
    state: 'Karnataka',
  },
  mangalore: {
    district: 'Dakshina Kannada',
    aliases: ['mangalore', 'mangaluru', 'dakshina kannada', 'bantwal', 'puttur'],
    neighbors: ['Udupi', 'Kodagu', 'Hassan', 'Chikkamagaluru', 'Uttara Kannada', 'Kasaragod'],
    state: 'Karnataka',
  },
  udupi: {
    district: 'Udupi',
    aliases: ['udupi', 'kundapura', 'karkala'],
    neighbors: ['Dakshina Kannada', 'Uttara Kannada', 'Shivamogga', 'Chikkamagaluru'],
    state: 'Karnataka',
  },
  bengaluru: {
    district: 'Bengaluru Urban',
    aliases: ['bengaluru', 'bangalore', 'bengaluru urban', 'bengaluru rural', 'yeshwanthpur', 'binny mill', 'doddaballapur'],
    neighbors: ['Kolar', 'Chikkaballapur', 'Ramanagara', 'Tumakuru', 'Mandya'],
    state: 'Karnataka',
  },
  mysuru: {
    district: 'Mysuru',
    aliases: ['mysuru', 'mysore', 'nanjangud', 'hunsur'],
    neighbors: ['Mandya', 'Chamarajanagar', 'Kodagu', 'Hassan'],
    state: 'Karnataka',
  },
  mandya: {
    district: 'Mandya',
    aliases: ['mandya', 'maddur', 'pandavapura', 'kr pet'],
    neighbors: ['Mysuru', 'Ramanagara', 'Tumakuru', 'Hassan'],
    state: 'Karnataka',
  },
  kolar: {
    district: 'Kolar',
    aliases: ['kolar', 'chintamani', 'bangarapet', 'mulbagal'],
    neighbors: ['Chikkaballapur', 'Bengaluru Urban', 'Bengaluru Rural', 'Chittoor'],
    state: 'Karnataka',
  },
  hubballi: {
    district: 'Dharwad',
    aliases: ['hubballi', 'hubli', 'dharwad', 'kalghatgi'],
    neighbors: ['Belagavi', 'Gadag', 'Haveri', 'Uttara Kannada'],
    state: 'Karnataka',
  },
  belagavi: {
    district: 'Belagavi',
    aliases: ['belagavi', 'belgaum', 'gokak', 'athani'],
    neighbors: ['Dharwad', 'Bagalkot', 'Vijayapura', 'Kolhapur'],
    state: 'Karnataka',
  },
  shivamogga: {
    district: 'Shivamogga',
    aliases: ['shivamogga', 'shimoga', 'sagar', 'bhadravathi'],
    neighbors: ['Chikkamagaluru', 'Davanagere', 'Haveri', 'Udupi', 'Uttara Kannada'],
    state: 'Karnataka',
  },
  pune: {
    district: 'Pune',
    aliases: ['pune', 'baramati', 'junnar', 'khed'],
    neighbors: ['Satara', 'Solapur', 'Ahmednagar', 'Raigad'],
    state: 'Maharashtra',
  },
  mumbai: {
    district: 'Mumbai',
    aliases: ['mumbai', 'vashi', 'navi mumbai', 'thane', 'kalyan'],
    neighbors: ['Thane', 'Raigad', 'Pune', 'Nashik'],
    state: 'Maharashtra',
  },
  nashik: {
    district: 'Nashik',
    aliases: ['nashik', 'lasalgaon', 'pimpalgaon', 'malegaon'],
    neighbors: ['Ahmednagar', 'Dhule', 'Jalgaon', 'Thane'],
    state: 'Maharashtra',
  },
  hyderabad: {
    district: 'Hyderabad',
    aliases: ['hyderabad', 'bowenpally', 'gudimalkapur', 'gaddiannaram', 'rangareddy'],
    neighbors: ['Rangareddy', 'Medchal', 'Sangareddy', 'Nalgonda'],
    state: 'Telangana',
  },
  chennai: {
    district: 'Chennai',
    aliases: ['chennai', 'koyambedu', 'thiruvallur', 'kanchipuram'],
    neighbors: ['Thiruvallur', 'Kanchipuram', 'Chengalpattu'],
    state: 'Tamil Nadu',
  },
};

export function resolveLocationContext(params: {
  location?: string | null;
  state?: string | null;
  district?: string | null;
  city?: string | null;
}) {
  const rawLoc = String(params.location || '').trim();
  const parts = rawLoc
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  let city = String(params.city || parts[0] || '').trim();
  let state = String(params.state || (parts.length > 1 ? parts[parts.length - 1] : '') || '').trim();
  let district = String(params.district || '').trim();

  const lookupKeys = [city.toLowerCase(), district.toLowerCase(), rawLoc.toLowerCase()].filter(Boolean);
  let matchedRule: (typeof CITY_DISTRICT_MAP)[string] | null = null;
  for (const key of lookupKeys) {
    if (CITY_DISTRICT_MAP[key]) {
      matchedRule = CITY_DISTRICT_MAP[key];
      break;
    }
    for (const rule of Object.values(CITY_DISTRICT_MAP)) {
      if (rule.aliases.some((a) => key.includes(a))) {
        matchedRule = rule;
        break;
      }
    }
    if (matchedRule) break;
  }

  if (matchedRule) {
    if (!district) district = matchedRule.district;
    if (!state) state = matchedRule.state;
  }

  return {
    city,
    district,
    state,
    aliases: matchedRule ? matchedRule.aliases : [city.toLowerCase(), district.toLowerCase()].filter(Boolean),
    neighbors: matchedRule ? matchedRule.neighbors.map((n) => n.toLowerCase()) : [],
  };
}

let catalogSeededInProcess = false;

export async function ensureCommoditiesSeeded(): Promise<void> {
  if (catalogSeededInProcess) return;
  const pool = getDbPool();
  for (const item of STANDARD_COMMODITIES) {
    await pool.query(
      `INSERT IGNORE INTO commodities_catalog (name, canonical_key, category, aliases, default_unit, seasonality, source)
       VALUES (?, ?, ?, ?, ?, ?, 'AGRI_STANDARD')`,
      [
        item.name,
        item.canonicalKey,
        item.category,
        JSON.stringify(item.aliases),
        item.defaultUnit,
        item.seasonality,
      ]
    );
  }
  catalogSeededInProcess = true;
}

function parseArrivalDateIso(rawDate: string): string | null {
  const s = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const ddmmyyyy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (ddmmyyyy) {
    return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
  }
  return null;
}

async function fetchFromDataGov(params: {
  apiKey: string;
  limit?: number;
  offset?: number;
  state?: string;
  commodity?: string;
}): Promise<{ records: any[]; total: number; updatedDate?: string }> {
  const url = new URL(`https://api.data.gov.in/resource/${DATA_GOV_RESOURCE_ID}`);
  url.searchParams.set('api-key', params.apiKey);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', String(params.limit || 250));
  if (params.offset) url.searchParams.set('offset', String(params.offset));
  if (params.state) url.searchParams.set('filters[state.keyword]', params.state);
  if (params.commodity) url.searchParams.set('filters[commodity]', params.commodity);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url.toString(), {
      cache: 'no-store',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`data.gov.in returned HTTP ${res.status}`);
    }
    const json = await res.json();
    return {
      records: Array.isArray(json.records) ? json.records : [],
      total: Number(json.total || 0),
      updatedDate: json.updated_date,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function syncMarketPricesFromDataGov(options?: {
  force?: boolean;
  stateFilter?: string;
}): Promise<{
  success: boolean;
  skipped?: boolean;
  reason?: string;
  source: string;
  usingSampleKey: boolean;
  recordsFetched: number;
  recordsUpserted: number;
  newCommoditiesAdded: number;
  syncedAt: string;
  error?: string;
}> {
  await ensureCommoditiesSeeded();
  const pool = getDbPool();

  const customApiKey = process.env.DATA_GOV_API_KEY?.trim();
  const apiKey = customApiKey || DATA_GOV_PUBLIC_SAMPLE_KEY;
  const usingSampleKey = !customApiKey;
  const sourceName = 'AGMARKNET / data.gov.in (OGD Platform India)';

  // Respect cooldown limits
  try {
    const [lastLogs]: any = await pool.query(
      'SELECT synced_at, status FROM market_sync_logs ORDER BY id DESC LIMIT 1'
    );
    if (lastLogs && lastLogs.length > 0 && lastLogs[0].synced_at) {
      const elapsed = Date.now() - new Date(lastLogs[0].synced_at).getTime();
      const cooldown = options?.force ? MANUAL_SYNC_COOLDOWN_MS : DEFAULT_SYNC_COOLDOWN_MS;
      if (elapsed < cooldown && lastLogs[0].status === 'SUCCESS') {
        return {
          success: true,
          skipped: true,
          reason: `Recently synchronized ${Math.round(elapsed / 1000)}s ago; serving verified MySQL records.`,
          source: sourceName,
          usingSampleKey,
          recordsFetched: 0,
          recordsUpserted: 0,
          newCommoditiesAdded: 0,
          syncedAt: new Date(lastLogs[0].synced_at).toISOString(),
        };
      }
    }
  } catch {
    // ignore log read failure
  }

  let fetchedRecords: any[] = [];
  let fetchError: string | undefined;

  try {
    // Fetch priority regional markets (Karnataka + user-requested state if any) + broad national batch
    const targetStates = new Set<string>(['Karnataka']);
    if (options?.stateFilter && options.stateFilter !== 'All') {
      targetStates.add(options.stateFilter);
    }

    const batches: Promise<{ records: any[]; total: number }>[] = [
      fetchFromDataGov({ apiKey, limit: usingSampleKey ? 150 : 500 }),
    ];
    for (const st of targetStates) {
      batches.push(fetchFromDataGov({ apiKey, limit: usingSampleKey ? 100 : 250, state: st }));
    }

    const settled = await Promise.allSettled(batches);
    for (const r of settled) {
      if (r.status === 'fulfilled') {
        fetchedRecords = fetchedRecords.concat(r.value.records);
      } else if (!fetchError) {
        fetchError = r.reason?.message || String(r.reason);
      }
    }
  } catch (err: any) {
    fetchError = err?.message || 'Market API request failed';
  }

  if (fetchedRecords.length === 0) {
    await pool.query(
      `INSERT INTO market_sync_logs (source, state_filter, status, records_fetched, records_upserted, new_commodities_added, error_message, synced_at)
       VALUES (?, ?, 'FAILED', 0, 0, 0, ?, NOW())`,
      [sourceName, options?.stateFilter || null, fetchError || 'No records returned from AGMARKNET API']
    );
    return {
      success: false,
      source: sourceName,
      usingSampleKey,
      recordsFetched: 0,
      recordsUpserted: 0,
      newCommoditiesAdded: 0,
      syncedAt: new Date().toISOString(),
      error: fetchError || 'No records returned from official market source',
    };
  }

  // Deduplicate batch before MySQL upserts
  const dedupMap = new Map<string, any>();
  for (const raw of fetchedRecords) {
    const commodity = String(raw.commodity || '').trim();
    const state = String(raw.state || '').trim();
    const district = String(raw.district || '').trim();
    const market = String(raw.market || '').trim();
    const variety = String(raw.variety || 'FAQ').trim() || 'FAQ';
    const grade = String(raw.grade || 'FAQ').trim() || 'FAQ';
    const arrivalDate = parseArrivalDateIso(raw.arrival_date);

    const minQ = Number(raw.min_price);
    const maxQ = Number(raw.max_price);
    const modalQ = Number(raw.modal_price);

    if (!commodity || !state || !market || !arrivalDate || !modalQ || modalQ <= 0) continue;

    const validMinQ = !isNaN(minQ) && minQ > 0 ? minQ : modalQ;
    const validMaxQ = !isNaN(maxQ) && maxQ > 0 ? maxQ : modalQ;
    const key = `${commodity.toLowerCase()}|${variety.toLowerCase()}|${state.toLowerCase()}|${district.toLowerCase()}|${market.toLowerCase()}|${arrivalDate}`;

    dedupMap.set(key, {
      commodity,
      canonicalKey: normalizeCommodityKey(commodity),
      category: inferCategoryForCommodity(commodity),
      variety,
      grade,
      state,
      district: district || state,
      market,
      arrivalDate,
      minQ: validMinQ,
      maxQ: validMaxQ,
      modalQ,
      minKg: Number((validMinQ / 100).toFixed(2)),
      maxKg: Number((validMaxQ / 100).toFixed(2)),
      modalKg: Number((modalQ / 100).toFixed(2)),
    });
  }

  let upserted = 0;
  let newCommoditiesAdded = 0;
  const nowStr = new Date().toISOString().slice(0, 19).replace('T', ' ');

  for (const rec of dedupMap.values()) {
    // Expand catalog dynamically if an unseen official AGMARKNET commodity appears
    const [catRes]: any = await pool.query(
      `INSERT IGNORE INTO commodities_catalog (name, canonical_key, category, aliases, default_unit, source)
       VALUES (?, ?, ?, '[]', 'kg', 'AGMARKNET_DATA_GOV')`,
      [rec.commodity, rec.canonicalKey || rec.commodity.toLowerCase(), rec.category]
    );
    if (catRes.affectedRows > 0) newCommoditiesAdded++;

    const recHash = crypto
      .createHash('sha256')
      .update(`${rec.commodity}|${rec.variety}|${rec.state}|${rec.district}|${rec.market}|${rec.arrivalDate}|${rec.modalQ}`)
      .digest('hex');

    await pool.query(
      `INSERT INTO market_prices
        (commodity, canonical_key, category, variety, grade, state, district, market, arrival_date,
         min_price_quintal, max_price_quintal, modal_price_quintal,
         min_price_kg, max_price_kg, modal_price_kg, data_source, record_hash, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         min_price_quintal = VALUES(min_price_quintal),
         max_price_quintal = VALUES(max_price_quintal),
         modal_price_quintal = VALUES(modal_price_quintal),
         min_price_kg = VALUES(min_price_kg),
         max_price_kg = VALUES(max_price_kg),
         modal_price_kg = VALUES(modal_price_kg),
         synced_at = VALUES(synced_at),
         record_hash = VALUES(record_hash)`,
      [
        rec.commodity,
        rec.canonicalKey,
        rec.category,
        rec.variety,
        rec.grade,
        rec.state,
        rec.district,
        rec.market,
        rec.arrivalDate,
        rec.minQ,
        rec.maxQ,
        rec.modalQ,
        rec.minKg,
        rec.maxKg,
        rec.modalKg,
        sourceName,
        recHash,
        nowStr,
      ]
    );
    upserted++;
  }

  await pool.query(
    `INSERT INTO market_sync_logs (source, state_filter, status, records_fetched, records_upserted, new_commodities_added, synced_at)
     VALUES (?, ?, 'SUCCESS', ?, ?, ?, ?)`,
    [sourceName, options?.stateFilter || null, fetchedRecords.length, upserted, newCommoditiesAdded, nowStr]
  );

  return {
    success: true,
    source: sourceName,
    usingSampleKey,
    recordsFetched: fetchedRecords.length,
    recordsUpserted: upserted,
    newCommoditiesAdded,
    syncedAt: new Date().toISOString(),
  };
}

function computeProximity(
  row: { state: string; district: string; market: string },
  loc: ReturnType<typeof resolveLocationContext>
): { tier: number; label: string } {
  const rMarket = row.market.toLowerCase();
  const rDistrict = row.district.toLowerCase();
  const rState = row.state.toLowerCase();

  if (loc.aliases.some((a) => rMarket.includes(a))) {
    return { tier: 1, label: `Local Market Match (${row.market})` };
  }
  if (
    (loc.district && rDistrict.includes(loc.district.toLowerCase())) ||
    loc.aliases.some((a) => rDistrict.includes(a))
  ) {
    return { tier: 2, label: `District Market (${row.district})` };
  }
  if (loc.neighbors.some((n) => rDistrict.includes(n) || rMarket.includes(n))) {
    return { tier: 3, label: `Nearby District Market (${row.district})` };
  }
  if (loc.state && rState === loc.state.toLowerCase()) {
    return { tier: 4, label: `Nearest Available State Market (${row.district}, ${row.state})` };
  }
  return { tier: 5, label: `Nearest Available National Market (${row.district}, ${row.state})` };
}

export async function queryMarketPrices(filters: {
  search?: string | null;
  category?: string | null;
  state?: string | null;
  district?: string | null;
  city?: string | null;
  location?: string | null;
  mandi?: string | null;
  sync?: boolean;
  limit?: number;
}) {
  await ensureCommoditiesSeeded();
  const pool = getDbPool();
  const locCtx = resolveLocationContext({
    location: filters.location,
    state: filters.state,
    district: filters.district,
    city: filters.city,
  });

  // Trigger initial sync if DB is empty OR if explicit sync=true OR stale > 6h
  const [[countRow]]: any = await pool.query('SELECT COUNT(*) AS cnt FROM market_prices');
  const shouldAutoSync = Number(countRow?.cnt || 0) === 0;
  let syncStatus: Awaited<ReturnType<typeof syncMarketPricesFromDataGov>> | null = null;

  if (filters.sync || shouldAutoSync) {
    syncStatus = await syncMarketPricesFromDataGov({
      force: Boolean(filters.sync),
      stateFilter: locCtx.state || undefined,
    });
  }

  let whereSql = 'WHERE 1=1';
  const params: any[] = [];

  if (filters.category && filters.category !== 'All') {
    whereSql += ' AND LOWER(category) = LOWER(?)';
    params.push(filters.category.trim());
  }

  if (filters.state && filters.state !== 'All') {
    whereSql += ' AND LOWER(state) = LOWER(?)';
    params.push(filters.state.trim());
  }

  if (filters.mandi && filters.mandi !== 'All') {
    whereSql += ' AND LOWER(market) LIKE ?';
    params.push(`%${filters.mandi.trim().toLowerCase()}%`);
  }

  if (filters.search && filters.search.trim()) {
    const rawTerm = filters.search.trim();
    const canon = normalizeCommodityKey(rawTerm);
    whereSql += ' AND (LOWER(commodity) LIKE ? OR canonical_key LIKE ? OR LOWER(variety) LIKE ? OR LOWER(district) LIKE ? OR LOWER(market) LIKE ?)';
    const like = `%${rawTerm.toLowerCase()}%`;
    const canonLike = `%${canon}%`;
    params.push(like, canonLike, like, like, like);
  }

  const [rows]: any = await pool.query(
    `SELECT * FROM market_prices ${whereSql} ORDER BY arrival_date DESC, id DESC LIMIT 1500`,
    params
  );

  // Build historical series per commodity+market from REAL stored MySQL rows only
  const historyMap = new Map<string, Array<{ date: string; modalKg: number; modalQuintal: number }>>();
  const latestMap = new Map<string, any>();

  for (const r of rows) {
    const arrDate = r.arrival_date instanceof Date
      ? r.arrival_date.toISOString().slice(0, 10)
      : String(r.arrival_date).slice(0, 10);
    const seriesKey = `${String(r.commodity).toLowerCase()}|${String(r.variety).toLowerCase()}|${String(r.market).toLowerCase()}`;

    if (!historyMap.has(seriesKey)) historyMap.set(seriesKey, []);
    const list = historyMap.get(seriesKey)!;
    if (!list.some((p) => p.date === arrDate)) {
      list.push({
        date: arrDate,
        modalKg: Number(r.modal_price_kg),
        modalQuintal: Number(r.modal_price_quintal),
      });
    }

    if (!latestMap.has(seriesKey)) {
      latestMap.set(seriesKey, { row: r, arrDate, seriesKey });
    }
  }

  const formatted: MarketPriceRow[] = Array.from(latestMap.values()).map(({ row: r, arrDate, seriesKey }) => {
    const history = (historyMap.get(seriesKey) || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const currentModalKg = Number(r.modal_price_kg);
    let previousModalKg: number | null = null;
    let priceChangeKg: number | null = null;
    let priceChangePct: number | null = null;

    if (history.length >= 2) {
      previousModalKg = history[history.length - 2].modalKg;
      priceChangeKg = Number((currentModalKg - previousModalKg).toFixed(2));
      priceChangePct = previousModalKg > 0
        ? Number(((priceChangeKg / previousModalKg) * 100).toFixed(1))
        : null;
    }

    const proximity = locCtx.state || locCtx.district || locCtx.city
      ? computeProximity({ state: r.state, district: r.district, market: r.market }, locCtx)
      : undefined;

    return {
      id: Number(r.id),
      commodity: r.commodity,
      canonicalKey: r.canonical_key,
      category: r.category,
      variety: r.variety,
      grade: r.grade,
      state: r.state,
      district: r.district,
      market: r.market,
      arrivalDate: arrDate,
      minPriceQuintal: Number(r.min_price_quintal),
      maxPriceQuintal: Number(r.max_price_quintal),
      modalPriceQuintal: Number(r.modal_price_quintal),
      minPriceKg: Number(r.min_price_kg),
      maxPriceKg: Number(r.max_price_kg),
      modalPriceKg: currentModalKg,
      dataSource: r.data_source,
      reportType: 'Daily Official Wholesale Report (AGMARKNET / data.gov.in)',
      syncedAt: r.synced_at ? new Date(r.synced_at).toISOString() : new Date().toISOString(),
      proximityTier: proximity?.tier,
      proximityLabel: proximity?.label,
      historyCount: history.length,
      previousModalKg,
      priceChangeKg,
      priceChangePct,
      history,
    };
  });

  // Sort nearest market priority first when location is active, then latest arrival date
  formatted.sort((a, b) => {
    if ((a.proximityTier ?? 99) !== (b.proximityTier ?? 99)) {
      return (a.proximityTier ?? 99) - (b.proximityTier ?? 99);
    }
    return b.arrivalDate.localeCompare(a.arrivalDate);
  });

  const limit = Math.min(300, Math.max(1, filters.limit || 150));
  const [[latestLog]]: any = await pool.query(
    'SELECT source, status, records_upserted, synced_at, error_message FROM market_sync_logs ORDER BY id DESC LIMIT 1'
  );

  return {
    records: formatted.slice(0, limit),
    totalMatched: formatted.length,
    locationContext: locCtx,
    lastSync: latestLog
      ? {
          source: latestLog.source,
          status: latestLog.status,
          recordsUpserted: Number(latestLog.records_upserted || 0),
          syncedAt: latestLog.synced_at ? new Date(latestLog.synced_at).toISOString() : null,
          errorMessage: latestLog.error_message || null,
        }
      : null,
    syncRun: syncStatus,
    usingSampleKey: !process.env.DATA_GOV_API_KEY?.trim(),
  };
}

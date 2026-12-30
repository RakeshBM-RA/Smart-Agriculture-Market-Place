'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  TrendingUp,
  Search,
  Sparkles,
  MapPin,
  Calendar,
  AlertCircle,
  BarChart3,
  ArrowUpRight,
  ArrowDownRight,
  Info,
  RefreshCw,
  ShieldCheck,
  Clock,
  Minus,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import type { MarketPriceRow } from '@/lib/services/marketSyncService';

const QUICK_LOCATIONS = [
  'Mangaluru, Karnataka',
  'Bengaluru, Karnataka',
  'Mysuru, Karnataka',
  'Mandya, Karnataka',
  'Kolar, Karnataka',
  'Pune, Maharashtra',
  'Nashik, Maharashtra',
  'Hyderabad, Telangana',
  'Chennai, Tamil Nadu',
];

export default function MarketPricesPage() {
  const { currentLocation, setCurrentLocation } = useMarketplace();
  const [mandiPrices, setMandiPrices] = useState<MarketPriceRow[]>([]);
  const [catalogCommodities, setCatalogCommodities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [lastSyncInfo, setLastSyncInfo] = useState<any>(null);
  const [usingSampleKey, setUsingSampleKey] = useState(true);

  const [cropSearch, setCropSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [stateFilter, setStateFilter] = useState('All');
  const [locationInput, setLocationInput] = useState(currentLocation || 'Mangaluru, Karnataka');
  const [selectedCrop, setSelectedCrop] = useState<MarketPriceRow | null>(null);

  const loadData = useCallback(
    async (forceSync = false) => {
      if (forceSync) setSyncing(true);
      else setLoading(true);
      setSyncMessage(null);

      try {
        const loc = locationInput.trim() || currentLocation || 'Karnataka';
        const [mandiRes, commRes] = await Promise.all([
          fetch(`/api/market/mandi?location=${encodeURIComponent(loc)}&limit=250`, {
            cache: 'no-store',
          }),
          fetch(`/api/market/commodities?location=${encodeURIComponent(loc)}&includePrices=false`, {
            cache: 'no-store',
          }),
        ]);

        if (mandiRes.ok) {
          const json = await mandiRes.json();
          const list: MarketPriceRow[] = Array.isArray(json.data) ? json.data : [];
          setMandiPrices(list);
          setLastSyncInfo(json.lastSync || null);
          setUsingSampleKey(Boolean(json.usingSampleKey));
          setSelectedCrop((prev) =>
            prev ? list.find((item) => item.id === prev.id) || list[0] || null : list[0] || null
          );
        }

        if (commRes.ok) {
          const cJson = await commRes.json();
          setCatalogCommodities(Array.isArray(cJson.commodities) ? cJson.commodities : []);
        }
      } catch (err) {
        console.error('Error loading market data:', err);
        setSyncMessage('Unable to fetch market prices right now. Showing any cached records available.');
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [locationInput, currentLocation]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const handleManualSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const statePart = locationInput.includes(',') ? locationInput.split(',').pop()?.trim() : undefined;
      const res = await fetch('/api/market/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: statePart }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSyncMessage(json.error || 'Synchronization requires active sign-in or rate cooldown.');
      } else if (json.skipped) {
        setSyncMessage(json.reason || 'Already recently synchronized.');
      } else {
        setSyncMessage(
          `Synchronized ${json.recordsUpserted} official APMC records from ${json.source}${
            json.newCommoditiesAdded ? ` (+${json.newCommoditiesAdded} new commodities discovered)` : ''
          }.`
        );
      }
      await loadData(false);
    } catch {
      setSyncMessage('Failed to reach official AGMARKNET endpoint; serving stored database prices.');
      setSyncing(false);
    }
  };

  const handleApplyLocation = (loc: string) => {
    setLocationInput(loc);
    setCurrentLocation(loc);
  };

  const categories = ['All', 'Vegetables', 'Fruits', 'Grains', 'Pulses', 'Spices'];
  const states = useMemo(() => {
    const set = new Set<string>();
    mandiPrices.forEach((m) => set.add(m.state));
    return ['All', ...Array.from(set).sort()];
  }, [mandiPrices]);

  const filteredPrices = useMemo(() => {
    return mandiPrices.filter((item) => {
      const term = cropSearch.trim().toLowerCase();
      const matchSearch =
        !term ||
        item.commodity.toLowerCase().includes(term) ||
        item.variety.toLowerCase().includes(term) ||
        item.district.toLowerCase().includes(term) ||
        item.market.toLowerCase().includes(term) ||
        item.state.toLowerCase().includes(term);
      const matchCat = categoryFilter === 'All' || item.category.toLowerCase() === categoryFilter.toLowerCase();
      const matchState = stateFilter === 'All' || item.state.toLowerCase() === stateFilter.toLowerCase();
      return matchSearch && matchCat && matchState;
    });
  }, [mandiPrices, cropSearch, categoryFilter, stateFilter]);

  const matchingCatalogWithoutPrice = useMemo(() => {
    const pricedCanon = new Set(mandiPrices.map((m) => m.canonicalKey));
    const term = cropSearch.trim().toLowerCase();
    return catalogCommodities
      .filter((c) => !pricedCanon.has(c.canonicalKey))
      .filter((c) => categoryFilter === 'All' || c.category.toLowerCase() === categoryFilter.toLowerCase())
      .filter((c) => !term || c.name.toLowerCase().includes(term))
      .slice(0, 12);
  }, [catalogCommodities, mandiPrices, cropSearch, categoryFilter]);

  return (
    <div className="space-y-6 min-h-screen bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/60 p-4 sm:p-6 lg:p-8 rounded-3xl border border-emerald-100/60 shadow-xs">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-emerald-200/60 bg-white/90 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono font-bold text-emerald-900 bg-emerald-100 px-3 py-1 rounded-full flex items-center gap-1.5 border border-emerald-200">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
              <span>Daily AGMARKNET & data.gov.in Wholesale Reports</span>
            </span>
            {usingSampleKey && (
              <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full border border-amber-200">
                Sample API Quota Active (Set DATA_GOV_API_KEY for full quota)
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1.5">
            Agricultural Market Prices (APMC Daily Reports)
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Official daily wholesale arrivals stored in MySQL with exact ₹/Quintal to ₹/kg conversion and location priority.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={handleManualSync}
            className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing AGMARKNET...' : 'Sync Official Prices'}</span>
          </button>
          <Link
            href="/farmer/demand-analysis"
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold shadow-xs"
          >
            Demand Analysis
          </Link>
          <Link
            href="/farmer/suggested-price"
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Suggested Price</span>
          </Link>
        </div>
      </div>

      {/* Transparent Daily-Report Notice & Sync Status */}
      <div className="p-4 rounded-2xl bg-emerald-50/90 border border-emerald-200 text-xs text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <strong>Report Integrity Notice:</strong> Official AGMARKNET / <span className="font-mono">data.gov.in</span> wholesale market prices are published daily per APMC yard in ₹/Quintal (<code className="font-mono bg-white px-1.5 py-0.5 rounded border border-emerald-200">₹/kg = ₹/Quintal ÷ 100</code>). These are official daily reports—not fabricated tick-by-tick streams.
          </div>
        </div>
        {lastSyncInfo?.syncedAt && (
          <div className="text-[11px] font-mono text-emerald-800 bg-white px-3 py-1.5 rounded-xl border border-emerald-200 shrink-0 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>Last Sync: {new Date(lastSyncInfo.syncedAt).toLocaleString('en-IN')}</span>
          </div>
        )}
      </div>

      {syncMessage && (
        <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-xs font-bold text-blue-900 flex items-center gap-2">
          <Info className="w-4 h-4 text-blue-600 shrink-0" />
          <span>{syncMessage}</span>
        </div>
      )}

      {/* Location Selector + Search/Filter */}
      <div className="bg-white p-4 rounded-2xl border border-emerald-200/70 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-700 shrink-0">
            <MapPin className="w-4 h-4 text-emerald-600" />
            <span>Priority User Location:</span>
          </div>
          <div className="flex-1 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={locationInput}
              onChange={(e) => setLocationInput(e.target.value)}
              onBlur={() => setCurrentLocation(locationInput)}
              placeholder="City, State (e.g. Mangaluru, Karnataka)"
              className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:border-emerald-600 w-56"
            />
            {QUICK_LOCATIONS.slice(0, 5).map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => handleApplyLocation(loc)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                  locationInput.toLowerCase() === loc.toLowerCase()
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                {loc.split(',')[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={cropSearch}
              onChange={(e) => setCropSearch(e.target.value)}
              placeholder={`Search across ${catalogCommodities.length || 90}+ commodities, variety, district, yard...`}
              className="w-full pl-10 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-medium focus:outline-none focus:border-emerald-600 focus:bg-white"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold focus:outline-none focus:border-emerald-600"
          >
            {categories.map((c) => (
              <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>
            ))}
          </select>

          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold focus:outline-none focus:border-emerald-600"
          >
            {states.map((s) => (
              <option key={s} value={s}>{s === 'All' ? 'All States' : s}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Layout */}
      {loading ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-emerald-200/60">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-600 mb-2" />
          <p className="text-xs text-slate-500">Querying MySQL & synchronizing daily AGMARKNET reports...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Market Table */}
          <div className="lg:col-span-2 bg-white rounded-3xl border border-emerald-200/70 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">
                Verified APMC Yards ({filteredPrices.length} records)
              </h2>
              <span className="text-[11px] font-mono text-slate-500">
                Sorted by proximity to {locationInput || 'India'}
              </span>
            </div>

            {filteredPrices.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <AlertCircle className="w-8 h-8 mx-auto text-amber-500" />
                <div className="font-bold text-sm text-slate-800">Price Unavailable for current filters</div>
                <p className="text-xs text-slate-500">
                  No verified AGMARKNET arrival report matched your query in stored database records. Try clearing state/category filter or syncing official data.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-emerald-50/70 text-emerald-950 font-mono uppercase text-[10px] border-b border-emerald-100">
                      <th className="p-3">Commodity & Yard</th>
                      <th className="p-3">Min / Max (₹/kg)</th>
                      <th className="p-3">Modal Rate</th>
                      <th className="p-3">Date & Movement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPrices.map((row) => {
                      const active = selectedCrop?.id === row.id;
                      const delta = row.priceChangeKg;
                      return (
                        <tr
                          key={row.id}
                          onClick={() => setSelectedCrop(row)}
                          className={`cursor-pointer transition-colors ${
                            active ? 'bg-emerald-50/90' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="p-3">
                            <div className="font-extrabold text-slate-900">{row.commodity}</div>
                            <div className="text-[11px] text-slate-500">
                              {row.variety} • {row.grade}
                            </div>
                            <div className="text-[10px] text-emerald-700 font-semibold mt-0.5 flex items-center gap-1">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span>{row.market}, {row.district}, {row.state}</span>
                            </div>
                            {row.proximityLabel && (
                              <span className="inline-block mt-1 text-[9px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                                {row.proximityLabel}
                              </span>
                            )}
                          </td>
                          <td className="p-3 font-mono whitespace-nowrap">
                            <div className="font-bold text-slate-700">
                              ₹{row.minPriceKg} – ₹{row.maxPriceKg}/kg
                            </div>
                            <div className="text-[10px] text-slate-400">
                              ₹{row.minPriceQuintal} – ₹{row.maxPriceQuintal}/qtl
                            </div>
                          </td>
                          <td className="p-3 font-mono whitespace-nowrap">
                            <div className="font-black text-emerald-800 text-sm">
                              ₹{row.modalPriceKg}/kg
                            </div>
                            <div className="text-[10px] text-slate-500">
                              ₹{row.modalPriceQuintal}/qtl
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <div className="text-[11px] font-mono text-slate-700 flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-slate-400" />
                              <span>{row.arrivalDate}</span>
                            </div>
                            {delta != null ? (
                              <div
                                className={`mt-1 inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  delta > 0
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : delta < 0
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {delta > 0 ? <ArrowUpRight className="w-3 h-3" /> : delta < 0 ? <ArrowDownRight className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
                                <span>{delta > 0 ? `+₹${delta}` : `₹${delta}`}/kg ({row.priceChangePct}%)</span>
                              </div>
                            ) : (
                              <span className="mt-1 inline-block text-[10px] text-slate-400">
                                Single-day baseline
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Selected Crop Details Panel */}
          <div className="space-y-4">
            {selectedCrop ? (
              <div className="p-5 rounded-3xl bg-white border border-emerald-200 shadow-xs space-y-4">
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    {selectedCrop.category} • {selectedCrop.grade}
                  </span>
                  <h3 className="text-xl font-black text-slate-900 mt-1.5">{selectedCrop.commodity}</h3>
                  <p className="text-xs text-slate-500">
                    Variety: <strong className="text-slate-700">{selectedCrop.variety}</strong>
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-900 to-teal-900 text-white space-y-1">
                  <span className="text-[10px] uppercase font-mono text-emerald-200">
                    Official Modal Wholesale Price
                  </span>
                  <div className="text-2xl font-black font-mono">
                    ₹{selectedCrop.modalPriceKg}/kg
                  </div>
                  <div className="text-xs text-emerald-200 font-mono">
                    ₹{selectedCrop.modalPriceQuintal} per Quintal (100 kg)
                  </div>
                </div>

                <div className="space-y-2 text-xs text-slate-600">
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span>APMC / Market</span>
                    <strong className="text-slate-900 text-right">{selectedCrop.market}</strong>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span>District / State</span>
                    <strong className="text-slate-900">{selectedCrop.district}, {selectedCrop.state}</strong>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span>Reporting Date</span>
                    <strong className="text-slate-900 font-mono">{selectedCrop.arrivalDate}</strong>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-slate-100">
                    <span>Last Synchronized</span>
                    <strong className="text-slate-900 font-mono text-[11px]">
                      {new Date(selectedCrop.syncedAt).toLocaleString('en-IN')}
                    </strong>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span>Source</span>
                    <strong className="text-emerald-800 text-right">{selectedCrop.dataSource}</strong>
                  </div>
                </div>

                {/* Real Stored History Points (only shown when >= 1 real day exists, never invented!) */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-xs font-extrabold text-slate-800">
                    <span className="flex items-center gap-1.5">
                      <BarChart3 className="w-4 h-4 text-emerald-600" />
                      <span>Stored MySQL History</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {selectedCrop.history.length} report(s)
                    </span>
                  </div>
                  {selectedCrop.history.length >= 2 ? (
                    <div className="space-y-1.5">
                      {selectedCrop.history.map((pt) => (
                        <div key={pt.date} className="flex justify-between text-[11px] font-mono">
                          <span className="text-slate-600">{pt.date}</span>
                          <span className="font-bold text-slate-900">₹{pt.modalKg}/kg (₹{pt.modalQuintal}/qtl)</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Only 1 arrival report date stored so far for this market. Subsequent daily syncs preserve historical dates automatically without fabricating trends.
                    </p>
                  )}
                </div>

                <Link
                  href="/farmer/products/new"
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2"
                >
                  <span>List {selectedCrop.commodity} for Direct Sale</span>
                </Link>
              </div>
            ) : null}

            {/* Commodities in Catalog currently without an arrival report today */}
            {matchingCatalogWithoutPrice.length > 0 && (
              <div className="p-5 rounded-3xl bg-white border border-slate-200 space-y-3">
                <h3 className="text-xs font-extrabold text-slate-900 uppercase font-mono">
                  Catalog Commodities — Price Unavailable Today
                </h3>
                <p className="text-[11px] text-slate-500">
                  Supported in the expanded AgriSmart catalog; no recent arrival report found yet in this sync batch:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {matchingCatalogWithoutPrice.map((c) => (
                    <span
                      key={c.canonicalKey}
                      className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold border border-slate-200"
                    >
                      {c.name} <span className="text-slate-400">({c.category})</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

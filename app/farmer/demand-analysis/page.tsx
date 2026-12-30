'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  TrendingUp,
  TrendingDown,
  BarChart3,
  MapPin,
  Sparkles,
  Info,
  RefreshCw,
  Minus,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { STANDARD_COMMODITIES } from '@/lib/data/commodityCatalog';

export default function DemandAnalysisPage() {
  const { currentLocation } = useMarketplace();
  const [mandiRecords, setMandiRecords] = useState<any[]>([]);
  const [farmerOrders, setFarmerOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedState, setSelectedState] = useState<string>('All');

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [mRes, oRes] = await Promise.all([
          fetch(`/api/market/mandi?location=${encodeURIComponent(currentLocation || 'Karnataka')}&limit=250`, { cache: 'no-store' }),
          fetch('/api/farmer/orders', { cache: 'no-store' }).catch(() => null),
        ]);
        if (mRes.ok) {
          const mj = await mRes.json();
          setMandiRecords(Array.isArray(mj.data) ? mj.data : []);
        }
        if (oRes && oRes.ok) {
          const oj = await oRes.json();
          setFarmerOrders(Array.isArray(oj.data) ? oj.data : []);
        }
      } catch (err) {
        console.error('Error loading demand intelligence:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [currentLocation]);

  const orderCountByProductName = useMemo(() => {
    const map = new Map<string, number>();
    for (const ord of farmerOrders) {
      for (const it of ord.items || []) {
        const key = String(it.productName || '').toLowerCase();
        map.set(key, (map.get(key) || 0) + Number(it.quantity || 0));
      }
    }
    return map;
  }, [farmerOrders]);

  const states = useMemo(() => {
    const s = new Set<string>();
    mandiRecords.forEach((m) => s.add(m.state));
    return ['All', ...Array.from(s).sort()];
  }, [mandiRecords]);

  const filtered = useMemo(() => {
    return mandiRecords.filter((item) => {
      const matchCat = selectedCategory === 'All' || item.category.toLowerCase() === selectedCategory.toLowerCase();
      const matchState = selectedState === 'All' || item.state.toLowerCase() === selectedState.toLowerCase();
      return matchCat && matchState;
    });
  }, [mandiRecords, selectedCategory, selectedState]);

  const catalogByCanon = useMemo(() => {
    const map = new Map<string, (typeof STANDARD_COMMODITIES)[number]>();
    STANDARD_COMMODITIES.forEach((c) => map.set(c.canonicalKey, c));
    return map;
  }, []);

  return (
    <div className="space-y-6 min-h-screen bg-gradient-to-br from-orange-50/40 via-white to-emerald-50/50 p-4 sm:p-6 lg:p-8 rounded-3xl border border-orange-100/60 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-orange-200/60 bg-white/80 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div>
          <span className="text-xs font-mono font-bold text-orange-900 bg-orange-100 px-3 py-1 rounded-full inline-flex items-center gap-1.5 border border-orange-200">
            <BarChart3 className="w-3.5 h-3.5 text-orange-600" />
            <span>Evidence-Based Market & Order Demand</span>
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Crop Demand & Price Movement Analysis
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Honest demand insights grounded strictly in synced AGMARKNET price spreads, historical dates, seasonal windows, and actual platform orders.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/farmer/market-prices"
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold"
          >
            Market Prices
          </Link>
          <Link
            href="/farmer/suggested-price"
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Suggested Price</span>
          </Link>
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs text-amber-950 flex items-center gap-3">
        <Info className="w-5 h-5 text-amber-700 shrink-0" />
        <div>
          <strong>Zero Fabricated Percentages:</strong> Movements are calculated solely when multiple daily reporting dates exist in MySQL, combined with real seasonal windows and actual AgriSmart buyer order quantities ({farmerOrders.length} active farmer order(s) recorded).
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-orange-200/70 shadow-xs">
        <div className="flex items-center gap-2 overflow-x-auto text-xs">
          {['All', 'Vegetables', 'Fruits', 'Grains', 'Pulses', 'Spices'].map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-xl font-bold transition-all ${
                selectedCategory === cat ? 'bg-orange-600 text-white' : 'bg-slate-50 text-slate-700 border border-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <select
          value={selectedState}
          onChange={(e) => setSelectedState(e.target.value)}
          className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800"
        >
          {states.map((s) => (
            <option key={s} value={s}>{s === 'All' ? 'All States' : s}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="p-12 text-center bg-white rounded-3xl">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-orange-600 mb-2" />
          <p className="text-xs text-slate-500">Analyzing stored market & order records...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.slice(0, 40).map((item) => {
            const catMeta = catalogByCanon.get(item.canonicalKey);
            const spreadPct = item.minPriceKg > 0 ? Math.round(((item.maxPriceKg - item.minPriceKg) / item.minPriceKg) * 100) : 0;
            const orderedQty = orderCountByProductName.get(item.commodity.toLowerCase()) || 0;
            const movement = item.priceChangeKg;

            return (
              <div
                key={item.id}
                className="p-5 rounded-3xl bg-white border border-orange-100 shadow-xs hover:border-orange-300 transition-all space-y-3"
              >
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
                  <div>
                    <span className="text-[10px] font-mono uppercase bg-slate-100 text-slate-700 font-bold px-2 py-0.5 rounded">
                      {item.category}
                    </span>
                    <h3 className="font-extrabold text-base text-slate-900 mt-1">{item.commodity}</h3>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-emerald-600" />
                      <span>{item.market}, {item.district}, {item.state}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-base font-black font-mono text-emerald-800">₹{item.modalPriceKg}/kg</div>
                    <div className="text-[10px] font-mono text-slate-400">Reported: {item.arrivalDate}</div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-[11px] bg-slate-50 p-3 rounded-2xl">
                  <div>
                    <span className="text-slate-400 block">Price Movement</span>
                    {movement != null ? (
                      <span className={`font-bold inline-flex items-center gap-0.5 ${movement > 0 ? 'text-emerald-700' : movement < 0 ? 'text-red-600' : 'text-slate-700'}`}>
                        {movement > 0 ? <TrendingUp className="w-3 h-3" /> : movement < 0 ? <TrendingDown className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
                        {movement > 0 ? `+₹${movement}` : `₹${movement}`}/kg
                      </span>
                    ) : (
                      <span className="font-semibold text-slate-600">1 day synced</span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-400 block">Yard Spread</span>
                    <span className="font-bold text-slate-800">
                      ₹{item.minPriceKg}–₹{item.maxPriceKg} ({spreadPct}%)
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Your Orders</span>
                    <span className="font-bold text-slate-800">{orderedQty} units</span>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  <strong>Evidence:</strong>{' '}
                  {catMeta ? `Seasonality: ${catMeta.seasonality}. ` : ''}
                  {movement != null
                    ? movement > 0
                      ? `Daily modal rate rose by ₹${movement}/kg (${item.priceChangePct}%) compared to the previous recorded APMC arrival report.`
                      : movement < 0
                      ? `Daily modal rate softened by ₹${Math.abs(movement)}/kg (${item.priceChangePct}%) vs the prior APMC report, indicating heavier yard arrivals.`
                      : `Daily modal rate remained steady compared to the prior APMC arrival report.`
                    : `Daily spread between ₹${item.minPriceKg}/kg and ₹${item.maxPriceKg}/kg reflects grade/quality differentiation in ${item.market}. Subsequent syncs will track multi-day directional trends.`}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  TrendingUp,
  MapPin,
  ChevronLeft,
  CheckCircle2,
  RefreshCw,
  Info,
  AlertCircle,
  Scale,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { STANDARD_COMMODITIES, normalizeCommodityKey } from '@/lib/data/commodityCatalog';

export default function SuggestedPricePage() {
  const { currentLocation } = useMarketplace();
  const [products, setProducts] = useState<any[]>([]);
  const [mandiRecords, setMandiRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCropKey, setSelectedCropKey] = useState<string>('');
  const [selectedGrade, setSelectedGrade] = useState<'A+' | 'A' | 'B'>('A+');
  const [selectedOrganic, setSelectedOrganic] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [prodRes, mandiRes] = await Promise.all([
          fetch('/api/farmer/products?mine=true&includeUnavailable=true&limit=100', { cache: 'no-store' }),
          fetch(`/api/market/mandi?location=${encodeURIComponent(currentLocation || 'Karnataka')}&limit=250`, { cache: 'no-store' }),
        ]);

        let farmerList: any[] = [];
        if (prodRes.ok) {
          const pj = await prodRes.json();
          farmerList = Array.isArray(pj.data) ? pj.data : [];
          setProducts(farmerList);
        }

        if (mandiRes.ok) {
          const mj = await mandiRes.json();
          setMandiRecords(Array.isArray(mj.data) ? mj.data : []);
        }

        if (farmerList.length > 0) {
          setSelectedCropKey(`prod:${farmerList[0].id}`);
          setSelectedGrade(farmerList[0].qualityGrade || 'A');
          setSelectedOrganic(Boolean(farmerList[0].isOrganic));
        } else {
          setSelectedCropKey(`cat:${STANDARD_COMMODITIES[0].canonicalKey}`);
        }
      } catch (err) {
        console.error('Error loading suggested price data:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [currentLocation]);

  const selectedProduct = selectedCropKey.startsWith('prod:')
    ? products.find((p) => `prod:${p.id}` === selectedCropKey) || null
    : null;

  const selectedCatalogItem = selectedCropKey.startsWith('cat:')
    ? STANDARD_COMMODITIES.find((c) => `cat:${c.canonicalKey}` === selectedCropKey) || STANDARD_COMMODITIES[0]
    : null;

  const cropName = selectedProduct ? selectedProduct.name : selectedCatalogItem?.name || 'Tomato';
  const targetCanon = normalizeCommodityKey(cropName);

  const mandiMatch = useMemo(() => {
    return (
      mandiRecords.find((m) => m.canonicalKey === targetCanon) ||
      mandiRecords.find((m) => m.commodity.toLowerCase().includes(cropName.toLowerCase())) ||
      null
    );
  }, [mandiRecords, targetCanon, cropName]);

  const effectiveGrade = selectedProduct ? (selectedProduct.qualityGrade || selectedGrade) : selectedGrade;
  const effectiveOrganic = selectedProduct ? Boolean(selectedProduct.isOrganic) : selectedOrganic;

  const gradePremium = effectiveGrade === 'A+' ? 3.0 : effectiveGrade === 'A' ? 1.5 : 0.0;
  const organicPremium = effectiveOrganic ? 5.0 : 0.0;

  const suggestedPriceKg = mandiMatch
    ? Number((mandiMatch.modalPriceKg + gradePremium + organicPremium).toFixed(2))
    : null;

  return (
    <div className="max-w-4xl mx-auto space-y-6 min-h-screen bg-gradient-to-br from-emerald-50/70 via-teal-50/30 to-amber-50/20 p-4 sm:p-6 lg:p-8 rounded-3xl border border-emerald-100/60 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-200/60 bg-white/80 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/farmer/market-prices"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              AI Suggested Selling Price Calculator
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Transparent price calculation from live-synced APMC daily modal rates + your crop grade & organic certification.
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-slate-400 bg-white rounded-2xl">
          <RefreshCw className="w-5 h-5 animate-spin mx-auto text-emerald-600 mb-2" />
          <span className="text-xs">Loading commodity benchmarks...</span>
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-white border border-emerald-200/80 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="text-[11px] font-bold text-slate-500 uppercase font-mono block mb-1">
              Select Your Listing or Standard Commodity
            </label>
            <select
              value={selectedCropKey}
              onChange={(e) => setSelectedCropKey(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-bold text-slate-800 bg-slate-50 focus:outline-none focus:border-emerald-600"
            >
              {products.length > 0 && (
                <optgroup label="Your Published Farm Products">
                  {products.map((p) => (
                    <option key={`prod:${p.id}`} value={`prod:${p.id}`}>
                      {p.name} — Current: ₹{p.price}/{p.unit} (Grade {p.qualityGrade || 'A'})
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Standard Indian Commodity Catalog (90+)">
                {STANDARD_COMMODITIES.map((c) => (
                  <option key={`cat:${c.canonicalKey}`} value={`cat:${c.canonicalKey}`}>
                    {c.name} ({c.category})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="text-[11px] font-bold text-slate-500 uppercase font-mono block mb-1">Grade</label>
              <select
                value={effectiveGrade}
                onChange={(e) => setSelectedGrade(e.target.value as any)}
                className="w-full p-2.5 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
              >
                <option value="A+">Grade A+</option>
                <option value="A">Grade A</option>
                <option value="B">Grade B</option>
              </select>
            </div>
            <label className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={effectiveOrganic}
                onChange={(e) => setSelectedOrganic(e.target.checked)}
                className="accent-emerald-700"
              />
              <span>Organic</span>
            </label>
          </div>
        </div>
      )}

      {!loading && (
        mandiMatch && suggestedPriceKg !== null ? (
          <div className="space-y-5">
            <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-emerald-950 via-teal-900 to-emerald-900 text-white shadow-xl space-y-5 border border-emerald-800">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-mono uppercase bg-emerald-400/20 text-emerald-200 font-bold px-2.5 py-0.5 rounded-full border border-emerald-400/30">
                    RECOMMENDED DIRECT FARM-GATE ESTIMATE
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black mt-2">{cropName}</h2>
                  <p className="text-xs text-emerald-200 font-mono flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>
                      Reference Market: {mandiMatch.market}, {mandiMatch.district}, {mandiMatch.state} ({mandiMatch.arrivalDate})
                    </span>
                  </p>
                </div>

                <div className="bg-white/10 border border-white/20 rounded-2xl p-4 text-left sm:text-right">
                  <span className="text-[10px] font-mono uppercase text-emerald-200 block">
                    Suggested Direct Selling Price
                  </span>
                  <div className="text-3xl font-black text-amber-300 font-mono">
                    ₹{suggestedPriceKg}/kg
                  </div>
                  <div className="text-xs text-emerald-100 font-mono">
                    ₹{Math.round(suggestedPriceKg * 100)}/quintal
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-white/10">
                <div className="p-3 rounded-xl bg-white/10">
                  <span className="text-emerald-200 block text-[10px] font-mono">1. APMC Modal Rate</span>
                  <strong className="text-base font-mono">₹{mandiMatch.modalPriceKg}/kg</strong>
                </div>
                <div className="p-3 rounded-xl bg-white/10">
                  <span className="text-emerald-200 block text-[10px] font-mono">2. Grade ({effectiveGrade})</span>
                  <strong className="text-base font-mono">+₹{gradePremium}/kg</strong>
                </div>
                <div className="p-3 rounded-xl bg-white/10">
                  <span className="text-emerald-200 block text-[10px] font-mono">3. Organic Certified</span>
                  <strong className="text-base font-mono">+₹{organicPremium}/kg</strong>
                </div>
                <div className="p-3 rounded-xl bg-white/10">
                  <span className="text-emerald-200 block text-[10px] font-mono">Wholesale Range</span>
                  <strong className="text-base font-mono">₹{mandiMatch.minPriceKg}–₹{mandiMatch.maxPriceKg}/kg</strong>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white border border-emerald-200 text-xs text-slate-600 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <strong>Transparent Pricing Guarantee:</strong> Suggested pricing never automatically overwrites your listing price. Farmers retain 100% control when publishing or editing on AgriSmart with zero middleman commission.
              </div>
            </div>
          </div>
        ) : (
          <div className="p-8 rounded-3xl bg-white border border-amber-200 text-center space-y-3">
            <AlertCircle className="w-10 h-10 mx-auto text-amber-500" />
            <h3 className="font-extrabold text-base text-slate-900">
              Official Mandi Reference: Price Unavailable for {cropName}
            </h3>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              No recent daily AGMARKNET / data.gov.in wholesale report exists for {cropName} in stored records yet. Try running a market synchronization on the Market Prices page or price your crop based on direct local farm-gate demand.
            </p>
            <Link
              href="/farmer/market-prices"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            >
              <TrendingUp className="w-4 h-4" />
              <span>Open Market Prices & Sync</span>
            </Link>
          </div>
        )
      )}
    </div>
  );
}

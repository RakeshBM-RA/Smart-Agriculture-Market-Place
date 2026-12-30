'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  MapPin,
  CheckCircle2,
  ShieldCheck,
  Star,
  MessageSquare,
  Search,
  AlertCircle,
  ArrowRight,
  Sprout,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { VerifiedFarmerSummary } from '@/lib/types/marketplace';
import { getInitials } from '@/lib/utils';

export default function FarmsPage() {
  const { user, currentLocation } = useMarketplace();
  const [farmers, setFarmers] = useState<VerifiedFarmerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedState, setSelectedState] = useState('All');
  const [verifiedOnly, setVerifiedOnly] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadFarmers() {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: '50' });
        if (verifiedOnly) params.set('verifiedOnly', 'true');
        if (currentLocation) params.set('location', currentLocation);
        if (user?.state) params.set('buyerState', user.state);
        if (user?.district) params.set('buyerDistrict', user.district);
        const res = await fetch(`/api/farmers?${params.toString()}`, { cache: 'no-store' });
        if (res.ok && active) {
          const json = await res.json();
          if (Array.isArray(json.data)) setFarmers(json.data);
        }
      } catch (err) {
        console.warn('Error loading farmers:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadFarmers();
    return () => {
      active = false;
    };
  }, [verifiedOnly, user?.state, user?.district, currentLocation]);

  const statesList = ['All', ...Array.from(new Set(farmers.map((f) => f.location.state).filter(Boolean)))];

  const filteredFarmers = farmers.filter((f) => {
    if (selectedState !== 'All' && f.location.state !== selectedState) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = f.name.toLowerCase().includes(q);
      const matchFarm = (f.farmName || '').toLowerCase().includes(q);
      const matchLoc = `${f.location.villageOrCity} ${f.location.district} ${f.location.state}`.toLowerCase().includes(q);
      const matchCrops = f.products.some((p) => p.name.toLowerCase().includes(q));
      if (!matchName && !matchFarm && !matchLoc && !matchCrops) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300 min-h-screen -m-4 sm:-m-8 p-4 sm:p-8 bg-gradient-to-br from-emerald-50/70 via-teal-50/40 to-amber-50/30">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-emerald-200/60">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs font-mono font-bold tracking-wider">
              VERIFIED PRODUCERS & ESTATES
            </span>
            <span className="text-xs text-slate-500 font-semibold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Direct Farm Gate Connect
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Nearby Verified Farmers & Estates
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Registered cultivators from our live database with verified profiles and direct produce listings
          </p>
        </div>

        <Link
          href="/farmer/profile"
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md shadow-emerald-700/20 transition-all self-start md:self-auto"
        >
          <Sprout className="w-4 h-4" />
          <span>Verify My Farm Profile</span>
        </Link>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/80 backdrop-blur-xs border border-emerald-100 shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by farmer name, farm, crop, or district..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-slate-50 border border-emerald-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto text-xs">
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
              className="accent-emerald-700"
            />
            <span>Verified Only</span>
          </label>

          {statesList.map((st) => (
            <button
              key={st}
              onClick={() => setSelectedState(st)}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap ${
                selectedState === st
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-emerald-50/50'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Farmer Cards */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 rounded-3xl bg-white border border-emerald-100 animate-pulse" />
          ))}
        </div>
      ) : filteredFarmers.length === 0 ? (
        <div className="p-12 rounded-3xl bg-white border border-emerald-100 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-emerald-500 mx-auto" />
          <h3 className="font-extrabold text-base text-slate-900">
            {verifiedOnly ? 'No Verified Farmers Registered Yet' : 'No Matching Farmers Found'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Only farmers who have completed profile verification are shown here. If you are a farmer, update and verify your farm details to appear in the buyer directory.
          </p>
          {verifiedOnly && (
            <button
              onClick={() => setVerifiedOnly(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
            >
              Show Unverified / Demo Profiles Too
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredFarmers.map((farmer) => {
            const locText = [farmer.location.villageOrCity, farmer.location.district, farmer.location.state]
              .filter(Boolean)
              .join(', ');

            return (
              <div
                key={farmer.id}
                className="p-5 rounded-3xl bg-white border border-emerald-100/90 shadow-sm hover:shadow-lg hover:border-emerald-500/60 transition-all space-y-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start gap-3.5 pb-3 border-b border-slate-100">
                    <div className="relative w-16 h-16 rounded-2xl overflow-hidden bg-emerald-100 border-2 border-emerald-500 shrink-0 shadow-xs flex items-center justify-center text-emerald-800 font-black text-base">
                      {farmer.avatarUrl ? (
                        <img src={farmer.avatarUrl} alt={farmer.name} className="w-full h-full object-cover" />
                      ) : (
                        <span>{getInitials(farmer.name)}</span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Link href={`/farms/${farmer.id}`} className="font-extrabold text-sm text-slate-900 hover:text-emerald-700 truncate">
                          {farmer.name}
                        </Link>
                        {farmer.isVerified ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <span className="text-[9px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-full">
                            {farmer.verificationStatus}
                          </span>
                        )}
                      </div>

                      {farmer.farmName && (
                        <div className="text-xs text-emerald-800 font-semibold truncate">{farmer.farmName}</div>
                      )}

                      <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-1">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{locText || 'Location not specified'}</span>
                      </div>

                      {farmer.proximityLabel && (
                        <span className="inline-block mt-1 text-[10px] font-mono bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200/70">
                          {farmer.proximityLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 space-y-2">
                    <div className="text-[10px] font-mono uppercase font-bold text-slate-400">
                      Available Products ({farmer.activeProductsCount})
                    </div>
                    {farmer.products.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {farmer.products.slice(0, 4).map((p) => (
                          <Link
                            key={p.id}
                            href={`/buyer/products/${p.id}`}
                            className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-900 border border-emerald-200/50 font-medium hover:bg-emerald-100"
                          >
                            {p.name} (₹{p.price}/{p.unit})
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">No active crops listed yet.</p>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  {farmer.reviewsCount > 0 && farmer.rating != null ? (
                    <div className="flex items-center gap-1 text-xs text-amber-600 font-bold">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                      <span>{farmer.rating} ({farmer.reviewsCount})</span>
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-400">No reviews yet</span>
                  )}

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/farms/${farmer.id}`}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1"
                    >
                      <span>View Farm</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                    <Link
                      href={`/buyer/chat?farmer=${encodeURIComponent(farmer.name)}&farmerId=${encodeURIComponent(farmer.id)}`}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <MessageSquare className="w-3 h-3" />
                      <span>Contact</span>
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

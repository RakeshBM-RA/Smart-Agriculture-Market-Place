'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  Sparkles,
  MapPin,
  Star,
  CheckCircle2,
  Plus,
  Heart,
  ChevronRight,
  Leaf,
  Sprout,
  Clock,
  AlertCircle,
  MessageSquare,
  TrendingUp,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { ProductCategory, VerifiedFarmerSummary } from '@/lib/types/marketplace';
import { getInitials } from '@/lib/utils';
import { SafeProductImage } from '@/components/ui/SafeProductImage';

const CATEGORIES: { name: ProductCategory; icon: string }[] = [
  { name: 'Vegetables', icon: '🥕' },
  { name: 'Fruits', icon: '🥭' },
  { name: 'Grains', icon: '🌾' },
  { name: 'Pulses', icon: '🌱' },
  { name: 'Spices', icon: '🌶️' },
  { name: 'Dairy', icon: '🥛' },
  { name: 'Seeds', icon: '🌻' },
  { name: 'Fertilizers', icon: '🌿' },
  { name: 'Farming Tools', icon: '🚜' },
  { name: 'Organic Products', icon: '🍃' },
];

export default function BuyerHomePage() {
  const {
    products,
    productsLoaded,
    addToCart,
    toggleWishlist,
    isWishlisted,
    user,
    currentLocation,
  } = useMarketplace();

  const router = useRouter();
  const { t: tt } = useTranslation();
  const [verifiedFarmers, setVerifiedFarmers] = useState<VerifiedFarmerSummary[]>([]);
  const [farmersLoading, setFarmersLoading] = useState(true);
  const [platformCfg, setPlatformCfg] = useState<any>({});

  useEffect(() => {
    fetch('/api/platform/public-config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && d.config) setPlatformCfg(d.config);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    async function loadVerifiedFarmers() {
      setFarmersLoading(true);
      try {
        const params = new URLSearchParams({ verifiedOnly: 'true', limit: '6' });
        if (currentLocation) params.set('location', currentLocation);
        if (user?.state) params.set('buyerState', user.state);
        if (user?.district) params.set('buyerDistrict', user.district);
        const res = await fetch(`/api/farmers?${params.toString()}`, { cache: 'no-store' });
        if (res.ok && active) {
          const json = await res.json();
          if (Array.isArray(json.data)) {
            setVerifiedFarmers(json.data);
          }
        }
      } catch (err) {
        console.warn('Failed to fetch verified farmers:', err);
      } finally {
        if (active) setFarmersLoading(false);
      }
    }
    loadVerifiedFarmers();
    return () => {
      active = false;
    };
  }, [user?.state, user?.district, currentLocation]);

  const availableProducts = useMemo(
    () => products.filter((p) => p.isAvailable !== false && p.availableQty > 0),
    [products]
  );

  // Active categories only (hide categories with 0 available harvest lots)
  const activeCategories = useMemo(() => {
    return CATEGORIES.map((cat) => ({
      ...cat,
      count: availableProducts.filter(
        (p) => p.category.toLowerCase() === cat.name.toLowerCase()
      ).length,
    })).filter((c) => c.count > 0);
  }, [availableProducts]);

  // Recommended ordering: available -> verified farmer -> recorded harvest date -> genuine rating -> newest
  const recommended = useMemo(() => {
    return [...availableProducts]
      .sort((a, b) => {
        if (a.isVerifiedFarmer !== b.isVerifiedFarmer) return a.isVerifiedFarmer ? -1 : 1;
        if (Boolean(a.harvestDate) !== Boolean(b.harvestDate)) return a.harvestDate ? -1 : 1;
        if ((b.harvestDate || '') !== (a.harvestDate || '')) {
          return (b.harvestDate || '').localeCompare(a.harvestDate || '');
        }
        if (b.farmerRating !== a.farmerRating) return b.farmerRating - a.farmerRating;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      })
      .slice(0, 4);
  }, [availableProducts]);

  // Fresh Morning Harvest: ONLY genuine recently harvested products with actual DB harvestDate
  const recentHarvests = useMemo(() => {
    return availableProducts
      .filter((p) => Boolean(p.harvestDate))
      .sort((a, b) => (b.harvestDate || '').localeCompare(a.harvestDate || ''))
      .slice(0, 3);
  }, [availableProducts]);

  // Recently Added Products (latest listings from real DB)
  const recentlyAdded = useMemo(() => {
    return [...availableProducts]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 4);
  }, [availableProducts]);

  // Seasonal Produce Highlights (Fruits & Spices & Rabi/Kharif highlights in stock)
  const seasonalProduce = useMemo(() => {
    return availableProducts
      .filter((p) => ['Fruits', 'Spices', 'Vegetables', 'Pulses'].includes(p.category))
      .slice(0, 4);
  }, [availableProducts]);

  return (
    <div className="space-y-8 animate-in fade-in duration-300 min-h-screen -m-4 sm:-m-8 p-4 sm:p-8 bg-gradient-to-b from-emerald-50/50 via-teal-50/20 to-slate-50">
      {/* 1. Header Greeting & Location */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-200/60">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-300 font-mono tracking-wider">
              {tt('buyerHome.badge')}
            </span>
            <span className="text-xs text-slate-500 font-medium flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-emerald-600" />
              <span>{currentLocation || 'India'}</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 tracking-tight">
            {tt('buyerHome.heading')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            {tt('buyerHome.subheading')}
          </p>
        </div>

        {/* Quick Search Shortcut */}
        <div className="flex items-center gap-2">
          <Link
            href="/buyer/search"
            className="sm:w-80 flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-white border border-emerald-200 text-xs text-slate-500 hover:border-emerald-600 transition-all shadow-xs group"
          >
            <Search className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 transition-colors" />
            <span className="truncate">{tt('buyerHome.searchShortcut')}</span>
          </Link>
        </div>
      </div>

      {/* Admin Maintenance Notice / Site Announcement */}
      {platformCfg.maintenance_mode?.enabled && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-center gap-2.5 shadow-xs">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>{platformCfg.maintenance_mode.title || 'Maintenance Notice'}:</strong>{' '}
            {platformCfg.maintenance_mode.message}
          </span>
        </div>
      )}

      {platformCfg.homepage_content?.announcementEnabled && platformCfg.homepage_content?.announcementText && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2 shadow-xs">
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{platformCfg.homepage_content.announcementText}</span>
        </div>
      )}

      {/* 2. Hero Promotion Banner */}
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white p-6 sm:p-10 shadow-xl border border-emerald-700/50">
        <div className="relative z-10 max-w-xl space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-700/80 text-emerald-200 text-xs font-mono font-bold tracking-wider border border-emerald-500/40">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{platformCfg.homepage_content?.heroBadge || tt('buyerHome.heroBadge')}</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-black tracking-tight leading-tight">
            {platformCfg.homepage_content?.heroTitle || tt('buyerHome.heroTitle')}
          </h2>
          <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
            {platformCfg.homepage_content?.heroSubtitle || tt('buyerHome.heroSubtitle', { code: 'FRESH100', amount: 100 })}
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <Link
              href="/buyer/search?organic=true"
              className="px-5 py-2.5 rounded-xl bg-white text-emerald-950 font-black text-xs shadow-md hover:bg-emerald-50 transition-colors flex items-center gap-1.5"
            >
              <Leaf className="w-4 h-4 text-emerald-700" />
              <span>{tt('buyerHome.heroShopOrganic')}</span>
            </Link>
            <Link
              href="/buyer/categories"
              className="px-4 py-2.5 rounded-xl bg-emerald-800/80 hover:bg-emerald-700 text-xs font-bold text-white border border-emerald-600/60 flex items-center gap-1 transition-colors"
            >
              <span>{tt('buyerHome.heroExploreCategories')}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
        <div className="absolute -right-8 -bottom-10 w-80 h-80 opacity-20 pointer-events-none rounded-full bg-emerald-300 blur-3xl" />
      </div>

      {/* 3. Produce Categories (Active DB Counts Only) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
              {tt('buyerHome.categoriesTitle')}
            </h2>
            <p className="text-xs text-slate-500">
              Browse active harvest categories with available stock
            </p>
          </div>
          <Link
            href="/buyer/categories"
            className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1"
          >
            <span>{tt('buyerHome.viewAll')}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {!productsLoaded ? (
          <div className="p-6 rounded-2xl bg-white border border-emerald-100 text-xs text-slate-400">
            Loading categories from database...
          </div>
        ) : activeCategories.length === 0 ? (
          <div className="p-6 rounded-2xl bg-white border border-emerald-100 text-xs text-slate-500">
            No active product categories available right now.
          </div>
        ) : (
          <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none">
            {activeCategories.map((cat) => (
              <Link
                key={cat.name}
                href={`/buyer/search?category=${encodeURIComponent(cat.name)}`}
                className="shrink-0 flex flex-col items-center gap-2 p-3 rounded-2xl bg-white border border-emerald-100 hover:border-emerald-500 transition-all hover:shadow-md hover:-translate-y-0.5 w-24 text-center group shadow-2xs"
              >
                <div className="w-12 h-12 rounded-xl bg-emerald-50 text-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
                  {cat.icon}
                </div>
                <span className="text-[11px] font-bold text-slate-800 group-hover:text-emerald-800 transition-colors truncate w-full">
                  {cat.name}
                </span>
                <span className="text-[9px] font-mono text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.2 rounded-full border border-emerald-200/50">
                  {cat.count} {cat.count === 1 ? 'lot' : 'lots'}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* 4. Recommended Farm Lots (DB-Driven) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
              {tt('buyerHome.recommendedTitle')}
            </h2>
            <p className="text-xs text-slate-500">
              {tt('buyerHome.recommendedSubtitle')}
            </p>
          </div>
          <Link
            href="/buyer/search"
            className="text-xs font-bold text-emerald-700 hover:underline"
          >
            {tt('buyerHome.seeMore')}
          </Link>
        </div>

        {!productsLoaded ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-72 rounded-3xl bg-white border border-emerald-100 animate-pulse" />
            ))}
          </div>
        ) : recommended.length === 0 ? (
          <div className="p-10 rounded-3xl bg-white border border-emerald-100 text-center space-y-2">
            <Sprout className="w-8 h-8 text-emerald-500 mx-auto" />
            <h3 className="font-bold text-sm text-slate-900">No Farm Produce Available Yet</h3>
            <p className="text-xs text-slate-500">
              Registered farmers have not listed in-stock produce yet. Check back soon.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recommended.map((prod) => {
              const wishlisted = isWishlisted(prod.id);
              const outOfStock = prod.availableQty <= 0 || prod.isAvailable === false;
              const imgUrl = prod.images?.[0];

              return (
                <div
                  key={prod.id}
                  className="group rounded-3xl bg-white border border-emerald-100 hover:border-emerald-500 transition-all duration-200 overflow-hidden shadow-xs hover:shadow-xl flex flex-col justify-between"
                >
                  <div className="relative aspect-4/3 overflow-hidden bg-slate-100">
                    <Link href={`/buyer/products/${prod.id}`} className="block w-full h-full">
                      <SafeProductImage
                        src={imgUrl}
                        alt={prod.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        fallbackLabel={prod.category}
                      />
                    </Link>

                    <div className="absolute top-3 left-3 flex flex-col gap-1">
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-900/80 backdrop-blur-xs text-white text-[10px] font-mono font-bold">
                        Grade {prod.qualityGrade}
                      </span>
                      {prod.isOrganic && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-bold flex items-center gap-1 shadow-xs">
                          <Leaf className="w-2.5 h-2.5" />
                          {tt('buyerHome.organic')}
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() => toggleWishlist(prod.id)}
                      className="absolute top-3 right-3 p-2 rounded-full bg-white/90 backdrop-blur-xs text-slate-600 hover:text-rose-600 shadow-md transition-colors"
                    >
                      <Heart
                        className={`w-4 h-4 ${wishlisted ? 'fill-rose-500 text-rose-500' : ''}`}
                      />
                    </button>

                    {prod.harvestDate && (
                      <div className="absolute bottom-2 left-2 bg-white/90 backdrop-blur-xs px-2.5 py-0.5 rounded-md text-[10px] text-emerald-800 font-semibold border border-emerald-200/50">
                        Harvested: {prod.harvestDate}
                      </div>
                    )}
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                        <span className="font-mono text-emerald-700 font-semibold">{prod.category}</span>
                        {prod.reviewsCount > 0 ? (
                          <span className="flex items-center gap-1 text-amber-600 font-bold">
                            <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                            {prod.farmerRating} ({prod.reviewsCount})
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-medium">
                            {tt('buyerHome.noReviews')}
                          </span>
                        )}
                      </div>

                      <Link href={`/buyer/products/${prod.id}`}>
                        <h3 className="font-extrabold text-sm text-slate-900 group-hover:text-emerald-700 transition-colors line-clamp-1">
                          {prod.name}
                        </h3>
                      </Link>

                      <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-1">
                        <Link
                          href={`/farms/${prod.farmerId}`}
                          className="hover:text-emerald-700 hover:underline truncate max-w-[140px]"
                        >
                          {prod.farmName || prod.farmerName}
                        </Link>
                        {prod.isVerifiedFarmer ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                        ) : prod.isDemoFarmer ? (
                          <span className="text-[9px] font-mono bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.2 rounded-full">
                            {tt('buyerHome.demoSample')}
                          </span>
                        ) : (
                          <span className="text-[9px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded-full">
                            {tt('buyerHome.unverified')}
                          </span>
                        )}
                      </div>

                      {(prod.farmerLocation.district || prod.farmerLocation.state) && (
                        <p className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1">
                          <MapPin className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">
                            {[prod.farmerLocation.district, prod.farmerLocation.state].filter(Boolean).join(', ')}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 space-y-2.5">
                      {prod.mandiReference && (
                        <div className="text-[10px] text-amber-900 bg-amber-50/90 border border-amber-200/70 rounded-lg px-2 py-1 flex items-center justify-between gap-1">
                          <span className="flex items-center gap-1 font-semibold truncate">
                            <TrendingUp className="w-3 h-3 text-amber-700 shrink-0" />
                            Mandi Ref ({prod.mandiReference.market.split(' ')[0]}):
                          </span>
                          <span className="font-mono font-bold shrink-0">
                            ₹{prod.mandiReference.modalPriceKg}/kg
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-base font-black text-slate-900">
                            ₹{prod.price}
                            <span className="text-xs font-normal text-slate-500 font-mono">/{prod.unit}</span>
                          </div>
                          <div className={`text-[10px] font-medium ${outOfStock ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {outOfStock
                              ? tt('buyerHome.outOfStock')
                              : `${prod.availableQty} ${prod.unit} available`}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Link
                            href={`/buyer/chat?farmer=${encodeURIComponent(prod.farmerName)}&farmerId=${encodeURIComponent(prod.farmerId)}`}
                            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                            title="Contact Farmer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </Link>
                          <button
                            disabled={outOfStock}
                            onClick={() => addToCart(prod, 1)}
                            className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 disabled:opacity-40 transition-colors"
                            title={tt('buyerHome.addToCart')}
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                          <button
                            disabled={outOfStock}
                            onClick={() => {
                              addToCart(prod, 1);
                              router.push('/buyer/cart');
                            }}
                            className="px-2.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-[11px] font-bold shadow-sm transition-colors"
                          >
                            Buy Now
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. Recent Recorded Harvests (Only when real DB harvestDate exists) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <span>{tt('buyerHome.freshTitle')}</span>
              {recentHarvests.length > 0 && (
                <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full font-mono border border-emerald-300">
                  DATE VERIFIED
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500">
              {tt('buyerHome.freshSubtitle')}
            </p>
          </div>
          <Link
            href="/buyer/search?sort=freshest"
            className="text-xs font-bold text-emerald-700 hover:underline"
          >
            {tt('buyerHome.viewFreshest')}
          </Link>
        </div>

        {recentHarvests.length === 0 ? (
          <div className="p-6 rounded-2xl bg-white border border-emerald-100 flex items-center gap-3 text-xs text-slate-500">
            <Clock className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{tt('buyerHome.noHarvestDates')}</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {recentHarvests.map((prod) => (
              <div
                key={prod.id}
                className="p-3.5 rounded-2xl bg-white border border-emerald-100 hover:border-emerald-500 transition-all flex items-center gap-3.5 shadow-xs hover:shadow-md"
              >
                <div className="w-20 h-20 rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-200 flex items-center justify-center">
                  <SafeProductImage src={prod.images[0]} alt={prod.name} fallbackLabel={prod.category} />
                </div>

                <div className="flex-1 min-w-0">
                  <span className="text-[10px] font-mono text-emerald-800 font-bold uppercase tracking-wider">
                    Harvested {prod.harvestDate}
                  </span>
                  <Link href={`/buyer/products/${prod.id}`}>
                    <h4 className="text-xs font-bold text-slate-900 truncate hover:text-emerald-700">
                      {prod.name}
                    </h4>
                  </Link>
                  <div className="text-xs font-black text-slate-900 mt-1">
                    ₹{prod.price}/{prod.unit}
                  </div>
                  {(prod.farmerLocation.district || prod.farmerLocation.state) && (
                    <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                      {[prod.farmerLocation.district, prod.farmerLocation.state].filter(Boolean).join(', ')}
                    </div>
                  )}
                </div>

                <button
                  disabled={prod.availableQty <= 0 || prod.isAvailable === false}
                  onClick={() => addToCart(prod, 1)}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-emerald-700 hover:text-white disabled:opacity-40 text-slate-700 transition-colors"
                  title={tt('buyerHome.addToCart')}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 6. Recently Added & Seasonal Produce */}
      {(recentlyAdded.length > 0 || seasonalProduce.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-3xl bg-white border border-emerald-100 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">Recently Added Products</h2>
              <Link href="/buyer/search?sort=newest" className="text-xs font-bold text-emerald-700 hover:underline">
                View All
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {recentlyAdded.map((prod) => (
                <Link
                  key={`recent-${prod.id}`}
                  href={`/buyer/products/${prod.id}`}
                  className="p-3 rounded-2xl bg-emerald-50/40 border border-emerald-100 hover:border-emerald-400 flex items-center gap-3 transition-all"
                >
                  <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0">
                    <SafeProductImage src={prod.images[0]} alt={prod.name} fallbackLabel={prod.category} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-slate-900 truncate">{prod.name}</div>
                    <div className="text-[11px] font-black text-emerald-800">₹{prod.price}/{prod.unit}</div>
                    <div className="text-[10px] text-slate-500 truncate">{prod.farmName || prod.farmerName}</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="p-5 rounded-3xl bg-gradient-to-br from-amber-50/70 via-white to-emerald-50/50 border border-amber-200/70 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">Seasonal Harvest Picks</h2>
              <Link href="/buyer/categories" className="text-xs font-bold text-amber-800 hover:underline">
                Explore Categories
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {seasonalProduce.map((prod) => (
                <Link
                  key={`seasonal-${prod.id}`}
                  href={`/buyer/products/${prod.id}`}
                  className="p-3 rounded-2xl bg-white border border-amber-100 hover:border-amber-400 flex items-center gap-3 transition-all"
                >
                  <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0">
                    <SafeProductImage src={prod.images[0]} alt={prod.name} fallbackLabel={prod.category} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-slate-900 truncate">{prod.name}</div>
                    <div className="text-[11px] font-black text-emerald-800">₹{prod.price}/{prod.unit}</div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {prod.availableQty} {prod.unit} in stock
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 7. Nearby Verified Farmers (100% Database-Driven) */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
              {tt('buyerHome.farmersTitle')}
            </h2>
            <p className="text-xs text-slate-500">{tt('buyerHome.farmersSubtitle')}</p>
          </div>
          <Link
            href="/farms"
            className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1"
          >
            <span>View All Farmers &amp; Estates</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {farmersLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 rounded-3xl bg-white border border-emerald-100 animate-pulse" />
            ))}
          </div>
        ) : verifiedFarmers.length === 0 ? (
          <div className="p-8 rounded-3xl bg-white border border-emerald-100 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-extrabold text-sm text-slate-900">{tt('buyerHome.noFarmersTitle')}</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {tt('buyerHome.noFarmersDesc')}
              </p>
            </div>
            <Link
              href="/farms"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold transition-colors"
            >
              <span>Browse Producer Directory</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {verifiedFarmers.slice(0, 3).map((farmer) => {
              const locParts = [farmer.location.district, farmer.location.state].filter(Boolean).join(', ');
              return (
                <div
                  key={farmer.id}
                  className="p-5 rounded-3xl bg-white border border-emerald-100 shadow-xs hover:shadow-md hover:border-emerald-400 transition-all space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-3.5">
                      <div className="w-14 h-14 rounded-2xl overflow-hidden bg-emerald-100 border-2 border-emerald-500 shrink-0 flex items-center justify-center text-emerald-800 font-black text-sm">
                        {farmer.avatarUrl ? (
                          <img src={farmer.avatarUrl} alt={farmer.name} className="w-full h-full object-cover" />
                        ) : (
                          <span>{getInitials(farmer.name)}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Link href={`/farms/${farmer.id}`} className="font-extrabold text-sm text-slate-900 hover:text-emerald-700 truncate">
                            {farmer.name}
                          </Link>
                          {farmer.isVerified && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                        </div>
                        {farmer.farmName && (
                          <div className="text-xs text-emerald-800 font-semibold truncate">{farmer.farmName}</div>
                        )}
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {locParts || 'Location recorded'}
                            {farmer.proximityLabel ? ` • ${farmer.proximityLabel}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    {farmer.products.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {farmer.products.slice(0, 4).map((p) => (
                          <Link
                            key={p.id}
                            href={`/buyer/products/${p.id}`}
                            className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-900 border border-emerald-200/50 font-medium hover:bg-emerald-100"
                          >
                            {p.name}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    {farmer.reviewsCount > 0 && farmer.rating != null ? (
                      <div className="flex items-center gap-1 text-xs text-amber-600 font-bold">
                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                        <span>{farmer.rating} ({farmer.reviewsCount})</span>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400 font-medium">{tt('buyerHome.noReviews')}</span>
                    )}

                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/farms/${farmer.id}`}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
                      >
                        Profile
                      </Link>
                      <Link
                        href={`/buyer/chat?farmer=${encodeURIComponent(farmer.name)}&farmerId=${encodeURIComponent(farmer.id)}`}
                        className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold transition-colors"
                      >
                        {tt('buyerHome.contactFarmer')}
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, Star, Leaf, Plus, Heart, CheckCircle2, MapPin, MessageSquare, TrendingUp } from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { SafeProductImage } from '@/components/ui/SafeProductImage';

const FILTER_CATEGORIES = [
  'All',
  'Vegetables',
  'Fruits',
  'Grains',
  'Pulses',
  'Spices',
  'Dairy',
  'Seeds',
  'Fertilizers',
  'Farming Tools',
  'Organic Products',
  'Other',
];

const SORT_OPTIONS = [
  { value: 'popularity', label: 'buyerSearch.popularity' },
  { value: 'freshest', label: 'buyerSearch.freshest' },
  { value: 'price_low', label: 'buyerSearch.priceLow' },
  { value: 'price_high', label: 'buyerSearch.priceHigh' },
  { value: 'rating', label: 'buyerSearch.rating' },
];

function BuyerSearchPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t: tt } = useTranslation();
  const { products, addToCart, toggleWishlist, isWishlisted } = useMarketplace();

  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') || 'All');
  const [maxPrice, setMaxPrice] = useState<string>(searchParams.get('maxPrice') || '');
  const [organicOnly, setOrganicOnly] = useState(searchParams.get('organic') === 'true');
  const [qualityGrade, setQualityGrade] = useState<string>(searchParams.get('grade') || 'All');
  const [farmerRating, setFarmerRating] = useState<string>(searchParams.get('rating') || 'All');
  const [inStockOnly, setInStockOnly] = useState(searchParams.get('inStock') === 'true');
  const [sortBy, setSortBy] = useState<string>(searchParams.get('sort') || 'popularity');

  useEffect(() => {
    setSelectedCategory(searchParams.get('category') || 'All');
    setOrganicOnly(searchParams.get('organic') === 'true');
    setSearchQuery(searchParams.get('q') || '');
    if (searchParams.get('sort')) setSortBy(searchParams.get('sort') || 'popularity');
  }, [searchParams]);

  const filteredProducts = products
    .filter((p) => {
      if (selectedCategory !== 'All' && p.category.toLowerCase() !== selectedCategory.toLowerCase()) return false;
      if (maxPrice && Number(p.price) > Number(maxPrice)) return false;
      if (organicOnly && !p.isOrganic) return false;
      if (qualityGrade !== 'All' && p.qualityGrade !== qualityGrade) return false;
      if (farmerRating !== 'All' && p.farmerRating < Number(farmerRating)) return false;
      if (inStockOnly && (p.availableQty <= 0 || p.isAvailable === false)) return false;
      if (
        searchQuery &&
        !p.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !p.category.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !(p.farmName || p.farmerName).toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'price_low') return Number(a.price) - Number(b.price);
      if (sortBy === 'price_high') return Number(b.price) - Number(a.price);
      if (sortBy === 'rating') return b.farmerRating - a.farmerRating;
      if (sortBy === 'freshest') return (b.harvestDate || '').localeCompare(a.harvestDate || '');
      return b.soldQty - a.soldQty;
    });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery) params.set('q', searchQuery);
    if (selectedCategory && selectedCategory !== 'All') params.set('category', selectedCategory);
    if (maxPrice) params.set('maxPrice', maxPrice);
    if (organicOnly) params.set('organic', 'true');
    if (qualityGrade && qualityGrade !== 'All') params.set('grade', qualityGrade);
    if (farmerRating && farmerRating !== 'All') params.set('rating', farmerRating);
    if (inStockOnly) params.set('inStock', 'true');
    params.set('sort', sortBy);
    router.push(`/buyer/search?${params.toString()}`);
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('All');
    setMaxPrice('');
    setOrganicOnly(false);
    setQualityGrade('All');
    setFarmerRating('All');
    setInStockOnly(false);
    setSortBy('popularity');
    router.push('/buyer/search');
  };

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300 min-h-screen -m-4 sm:-m-8 p-4 sm:p-8 bg-gradient-to-b from-emerald-50/50 via-teal-50/20 to-slate-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-200/60">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            {tt('buyerSearch.heading')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Filter available farm listings by category, grade, organic status, and price
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex w-full sm:w-[360px] gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tt('buyerSearch.placeholder')}
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-emerald-600 bg-white"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
          >
            <Search className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Category & Quick Filter Strip */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-3.5 rounded-2xl border border-emerald-100 shadow-xs">
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50"
        >
          {FILTER_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={qualityGrade}
          onChange={(e) => setQualityGrade(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50"
        >
          <option value="All">All Grades</option>
          <option value="A+">Grade A+</option>
          <option value="A">Grade A</option>
          <option value="B">Grade B</option>
        </select>

        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer bg-slate-50">
          <input
            type="checkbox"
            checked={organicOnly}
            onChange={(e) => setOrganicOnly(e.target.checked)}
            className="accent-emerald-600"
          />
          <span>{tt('buyerSearch.organicOnly')}</span>
        </label>

        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer bg-slate-50">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => setInStockOnly(e.target.checked)}
            className="accent-emerald-600"
          />
          <span>{tt('buyerSearch.inStock')}</span>
        </label>

        <button
          type="button"
          onClick={resetFilters}
          className="ml-auto text-xs font-bold text-emerald-700 hover:underline px-2"
        >
          {tt('buyerSearch.reset')}
        </button>
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 uppercase font-bold">
        <span>{tt('buyerSearch.resultsCount', { count: filteredProducts.length })}</span>
        <div className="flex items-center gap-1">
          <span className="text-slate-400">Sort:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="bg-transparent border-none text-xs text-slate-700 font-medium focus:outline-none"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {tt(opt.label as any)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* No Results State */}
      {filteredProducts.length === 0 && (
        <div className="max-w-md mx-auto py-20 text-center space-y-4">
          <div className="w-16 h-16 rounded-3xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Search className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-slate-900">{tt('buyerSearch.noProduceTitle')}</h3>
            <p className="text-xs text-slate-500">{tt('buyerSearch.noProduceDesc')}</p>
          </div>
          <button
            onClick={resetFilters}
            className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors"
          >
            {tt('buyerSearch.resetFilters')}
          </button>
        </div>
      )}

      {/* Results Grid */}
      {filteredProducts.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProducts.map((prod) => {
            const wishlisted = isWishlisted(prod.id);
            const outOfStock = prod.availableQty <= 0 || prod.isAvailable === false;
            return (
              <div
                key={prod.id}
                className="group rounded-3xl bg-white border border-slate-200/80 hover:border-emerald-500/80 transition-all duration-200 overflow-hidden shadow-xs hover:shadow-xl flex flex-col justify-between"
              >
                <div className="relative aspect-4/3 overflow-hidden bg-slate-100">
                  <Link href={`/buyer/products/${prod.id}`} className="block w-full h-full">
                    <SafeProductImage
                      src={prod.images[0]}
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
                      <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-bold flex items-center gap-1">
                        <Leaf className="w-2.5 h-2.5" />
                        {tt('buyerHome.organic')}
                      </span>
                    )}
                  </div>

                  <button
                    onClick={() => toggleWishlist(prod.id)}
                    className="absolute top-3 right-3 p-2 rounded-full bg-white/90 backdrop-blur-xs text-slate-600 hover:text-rose-600 shadow-md transition-colors"
                  >
                    <Heart className={`w-4 h-4 ${wishlisted ? 'fill-rose-500 text-rose-500' : ''}`} />
                  </button>

                  {prod.harvestDate && (
                    <div className="absolute bottom-2 left-2 bg-white/90 backdrop-blur-xs px-2 py-0.5 rounded-md text-[10px] text-emerald-800 font-semibold">
                      Harvested: {prod.harvestDate}
                    </div>
                  )}

                  {outOfStock && (
                    <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center">
                      <span className="text-xs font-bold text-white bg-rose-600 px-3 py-1 rounded-full">
                        {tt('buyerHome.outOfStock')}
                      </span>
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
                        <span className="text-[10px] text-slate-400">{tt('buyerHome.noReviews')}</span>
                      )}
                    </div>

                    <Link href={`/buyer/products/${prod.id}`}>
                      <h3 className="font-extrabold text-sm text-slate-900 group-hover:text-emerald-700 transition-colors line-clamp-1">
                        {prod.name}
                      </h3>
                    </Link>

                    <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                      <span>{prod.farmName || prod.farmerName}</span>
                      {prod.isVerifiedFarmer && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                    </p>
                    {(prod.farmerLocation.district || prod.farmerLocation.state) && (
                      <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-2.5 h-2.5" />
                        <span>{[prod.farmerLocation.district, prod.farmerLocation.state].filter(Boolean).join(', ')}</span>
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
                          {outOfStock ? tt('buyerHome.outOfStock') : `${prod.availableQty} ${prod.unit} available`}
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
                          className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-1 transition-colors shadow-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{outOfStock ? tt('buyerHome.outOfStock') : tt('buyerSearch.addToCart')}</span>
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
  );
}

export default function SearchPageWrapper() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-slate-400 text-xs">Loading search...</div>
      }
    >
      <BuyerSearchPage />
    </Suspense>
  );
}

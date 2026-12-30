'use client';

import React from 'react';
import Link from 'next/link';
import { Sprout, ArrowRight } from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { ProductCategory } from '@/lib/types/marketplace';

const CATEGORY_DETAILS: {
  category: ProductCategory;
  title: string;
  icon: string;
  description: string;
}[] = [
  {
    category: 'Vegetables',
    title: 'Farm Fresh Vegetables',
    icon: '🥕',
    description: 'Direct-harvest tomatoes, onions, potatoes, carrots, and leafy seasonal greens.',
  },
  {
    category: 'Fruits',
    title: 'Seasonal Orchard Fruits',
    icon: '🥭',
    description: 'Tree-ripened mangoes, farm bananas, orchard citrus, and seasonal fruits.',
  },
  {
    category: 'Grains',
    title: 'Paddy, Rice & Whole Wheat',
    icon: '🌾',
    description: 'Basmati rice, Sona Masoori, Sharbati wheat, barley, and regional millets.',
  },
  {
    category: 'Pulses',
    title: 'Unpolished Dals & Legumes',
    icon: '🌱',
    description: 'Unpolished toor dal, green moong, chana dal, and black urad.',
  },
  {
    category: 'Spices',
    title: 'Pure Aromatic Indian Spices',
    icon: '🌶️',
    description: 'Black pepper, Guntur chillies, turmeric, cumin, and cardamom.',
  },
  {
    category: 'Dairy',
    title: 'Farm Milk & Dairy',
    icon: '🥛',
    description: 'Fresh milk, bilona ghee, farm paneer, and natural dairy produce.',
  },
  {
    category: 'Seeds',
    title: 'Certified High-Yield Seeds',
    icon: '🌻',
    description: 'Vegetable seeds, cereal seeds, and kitchen garden packs.',
  },
  {
    category: 'Fertilizers',
    title: 'Bio-Fertilizers & Soil Health',
    icon: '🌿',
    description: 'Neem cake, vermicompost, seaweed extract, and bio-nutrients.',
  },
  {
    category: 'Farming Tools',
    title: 'Modern Agritech Tools',
    icon: '🚜',
    description: 'Drip lateral kits, soil moisture tools, and farm implements.',
  },
  {
    category: 'Organic Products',
    title: '100% Certified Organic',
    icon: '🍃',
    description: 'Certified organic produce, cold-pressed oils, and natural jaggery.',
  },
  {
    category: 'Other',
    title: 'Allied Farm Harvests',
    icon: '📦',
    description: 'Honey, jaggery blocks, and allied agricultural commodities.',
  },
];

export default function BuyerCategoriesPage() {
  const { products } = useMarketplace();
  const { t: tt } = useTranslation();

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300 min-h-screen -m-4 sm:-m-8 p-4 sm:p-8 bg-gradient-to-b from-emerald-50/50 via-teal-50/20 to-slate-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-200/60">
        <div>
          <div className="flex items-center gap-2 text-xs text-emerald-800 font-mono font-bold">
            <Sprout className="w-4 h-4 text-emerald-600" />
            <span>{tt('buyerCategories.allCatalogues')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            {tt('buyerCategories.categoriesTitle')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            {tt('buyerCategories.subtitle')}
          </p>
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {CATEGORY_DETAILS.map((cat) => {
          const matching = products.filter(
            (p) =>
              p.category.toLowerCase() === cat.category.toLowerCase() &&
              p.isAvailable !== false &&
              p.availableQty > 0
          );
          const liveCount = matching.length;
          const isUnavailable = liveCount === 0;

          return (
            <Link
              key={cat.category}
              href={`/buyer/search?category=${encodeURIComponent(cat.category)}`}
              className={`group rounded-3xl bg-white border p-5 shadow-sm transition-all duration-200 flex flex-col justify-between ${
                isUnavailable
                  ? 'border-slate-200/80 opacity-75 hover:opacity-100'
                  : 'border-emerald-100 hover:border-emerald-500 hover:shadow-xl hover:-translate-y-1'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-2xl flex items-center justify-center group-hover:scale-110 transition-transform shadow-2xs">
                    {cat.icon}
                  </div>
                  <span
                    className={`text-[11px] font-mono font-bold px-2.5 py-1 rounded-full border ${
                      liveCount > 0
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200/70'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    {liveCount > 0 ? `${liveCount} Live ${liveCount === 1 ? 'Lot' : 'Lots'}` : '0 Lots Available'}
                  </span>
                </div>

                <h3 className="text-base font-extrabold text-slate-900 group-hover:text-emerald-700 transition-colors">
                  {cat.title}
                </h3>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  {cat.description}
                </p>

                {matching.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {matching.slice(0, 4).map((item) => (
                      <span
                        key={item.id}
                        className="text-[10px] bg-slate-50 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200 font-medium"
                      >
                        {item.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-emerald-700 group-hover:translate-x-1 transition-transform">
                <span>{isUnavailable ? 'View Category' : tt('buyerCategories.viewHarvests')}</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

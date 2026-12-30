'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Heart,
  ShoppingCart,
  Trash2,
  ArrowRight,
  Star,
  CheckCircle2,
  Package,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';
import { useMarketplace } from '@/lib/context/MarketplaceContext';

export default function BuyerWishlistPage() {
  const router = useRouter();
  const { wishlist, products, addToCart, toggleWishlist } = useMarketplace();

  const { language, t: tt } = useTranslation();

  const savedProducts = products.filter((p) => wishlist.includes(p.id));

  const handleBuyNow = (prod: typeof products[0]) => {
    addToCart(prod, 1);
    router.push('/buyer/cart');
  };

  if (savedProducts.length === 0) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-rose-50 text-rose-500 flex items-center justify-center mx-auto">
          <Heart className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-slate-900">
            {tt('wishlist.emptyTitle')}
          </h2>
          <p className="text-xs text-slate-500">
            {tt('wishlist.emptyDesc')}
          </p>
        </div>
        <Link
          href="/buyer"
          className="inline-block px-5 py-2.5 bg-emerald-600 text-white text-xs font-bold rounded-xl"
        >
          {tt('wishlist.browseHarvests')}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300 min-h-screen -m-4 sm:-m-8 p-4 sm:p-8 bg-gradient-to-b from-emerald-50/50 via-teal-50/20 to-slate-50">
      <div className="pb-3 border-b border-emerald-200/60">
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          {tt('wishlist.heading', { count: savedProducts.length })}
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
          {tt('wishlist.subtitle')}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {savedProducts.map((prod) => (
          <div
            key={prod.id}
            className="p-4 rounded-3xl bg-white border border-slate-200 shadow-xs flex flex-col justify-between space-y-4 hover:border-emerald-500 transition-colors"
          >
            <div className="space-y-3">
              <div className="relative aspect-4/3 rounded-2xl overflow-hidden bg-slate-100">
                <img src={prod.images[0]} alt={prod.name} className="w-full h-full object-cover" />

                <button
                  onClick={() => toggleWishlist(prod.id)}
                  className="absolute top-3 right-3 p-2 rounded-full bg-white/90 text-rose-600 shadow-sm hover:bg-rose-50 transition-colors"
                  title={tt('wishlist.removeWishlistTitle')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <div className="absolute bottom-2 left-2 bg-slate-900/80 backdrop-blur-xs text-white text-[10px] font-mono px-2 py-0.5 rounded">
                  {prod.availableQty > 0 ? tt('wishlist.inStock', { qty: prod.availableQty, unit: prod.unit }) : tt('wishlist.outOfStock')}
                </div>
              </div>

              <div>
                <span className="text-[10px] font-mono font-bold text-emerald-700 uppercase">
                  {prod.category}
                </span>
                <Link href={`/buyer/products/${prod.id}`}>
                  <h3 className="font-extrabold text-sm text-slate-900 hover:text-emerald-700 transition-colors line-clamp-1">
                    {prod.name}
                  </h3>
                </Link>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {tt('wishlist.grownBy', { name: prod.farmerName, district: prod.farmerLocation.district })}
                </p>
                <div className="text-base font-black text-slate-900 mt-2 font-mono">
                  ₹{prod.price}
                  <span className="text-xs text-slate-400 font-normal">/{prod.unit}</span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2">
              <button
                onClick={() => addToCart(prod, 1)}
                className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-emerald-50 text-emerald-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>{tt('wishlist.addToCart')}</span>
              </button>

              <button
                onClick={() => handleBuyNow(prod)}
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
              >
                <span>{tt('wishlist.buyNow')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Grid, ShoppingBag, Package, User } from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { useTranslation } from '@/lib/locales/translate';

export default function BuyerBottomNav() {
  const pathname = usePathname();
  const { cartItemsCount } = useMarketplace();
  const { t: tt } = useTranslation();

  const NAV_ITEMS = [
    { label: tt('nav.buyerHome'), href: '/buyer', icon: Home },
    { label: tt('nav.categories'), href: '/buyer/categories', icon: Grid },
    { label: tt('nav.cart'), href: '/buyer/cart', icon: ShoppingBag, badge: cartItemsCount },
    { label: tt('nav.orders'), href: '/buyer/orders', icon: Package },
    { label: tt('nav.profile'), href: '/buyer/profile', icon: User },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-lg border-t border-slate-200 py-1.5 px-3 md:hidden shadow-lg shadow-slate-900/10">
      <div className="flex items-center justify-around">
        {NAV_ITEMS.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== '/buyer' && pathname.startsWith(item.href));
          const Icon = item.icon;

          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1 px-3 relative transition-all ${
                isActive ? 'text-emerald-700 font-bold' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 transition-transform ${isActive ? 'scale-110 stroke-[2.5]' : 'stroke-[1.8]'}`} />
                {item.badge && item.badge > 0 ? (
                  <span className="absolute -top-1 -right-2 bg-emerald-600 text-white rounded-full text-[9px] font-extrabold w-4 h-4 flex items-center justify-center">
                    {item.badge}
                  </span>
                ) : null}
              </div>
              <span className={`text-[10px] mt-0.5 tracking-tight ${isActive ? 'font-bold' : 'font-medium'}`}>
                {item.label}
              </span>
              {isActive && (
                <span className="w-1 h-1 bg-emerald-600 rounded-full mt-0.5" />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

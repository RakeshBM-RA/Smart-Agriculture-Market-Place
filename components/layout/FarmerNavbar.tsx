'use client';

import React from 'react';
import Link from 'next/link';
import {
  Sprout,
  PlusCircle,
  TrendingUp,
  Bell,
  ArrowRightLeft,
  CheckCircle2,
  Menu,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { getInitials } from '@/lib/utils';
import { useTranslation } from '@/lib/locales/translate';

interface FarmerNavbarProps {
  onMenuToggle?: () => void;
}

export default function FarmerNavbar({ onMenuToggle }: FarmerNavbarProps) {
  const { user, unreadNotificationsCount } = useMarketplace();
  const { t: tt } = useTranslation();

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-emerald-100 shadow-2xs">
      {/* Top Banner */}
      <div className="bg-slate-900 text-slate-200 text-xs py-1 px-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-md font-mono text-[10px] font-bold">
              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
              VERIFIED PRODUCER PORTAL
            </span>
            <span className="hidden sm:inline text-slate-400 text-[11px]">
              {user?.farmName || ''} • Mandya, Karnataka
            </span>
          </div>
          <Link
            href="/select-role"
            className="flex items-center gap-1 text-slate-300 hover:text-white text-[11px] font-medium transition-colors"
          >
            <ArrowRightLeft className="w-3 h-3" />
            <span>{tt('nav.switchToBuyer')}</span>
          </Link>
        </div>
      </div>

      {/* Main Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {/* Mobile hamburger */}
          <button
            onClick={onMenuToggle}
            className="lg:hidden p-2 text-slate-600 hover:text-emerald-700 rounded-lg hover:bg-slate-100"
            title="Toggle Menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <Link href="/farmer" className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-700 to-emerald-500 flex items-center justify-center shadow-md shadow-emerald-700/20 text-white">
              <Sprout className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div>
              <div className="font-extrabold text-base tracking-tight text-slate-900 leading-tight">
                FARMER<span className="text-emerald-600">COMMAND</span>
              </div>
              <div className="text-[10px] font-semibold text-emerald-700 tracking-wider uppercase font-mono">
                Direct Marketplace & IoT Hub
              </div>
            </div>
          </Link>
        </div>

        {/* Quick Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/farmer/market-prices"
            className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold border border-slate-200 transition-colors"
          >
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <span>{tt('nav.mandiRates')}</span>
          </Link>

          <Link
            href="/farmer/products/new"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all hover:scale-[1.02]"
          >
            <PlusCircle className="w-4 h-4" />
            <span className="hidden sm:inline">{tt('nav.addProduct')}</span>
          </Link>

          {/* Notifications */}
          <Link
            href="/notifications"
            className="relative p-2 text-slate-600 hover:text-emerald-600 rounded-full hover:bg-slate-100 transition-colors"
            title="Alerts"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute top-1 right-1 w-4 h-4 bg-rose-500 text-white rounded-full text-[10px] font-bold flex items-center justify-center animate-pulse">
                {unreadNotificationsCount}
              </span>
            )}
          </Link>

          {/* Profile link */}
          <Link
            href="/farmer/profile"
            className="flex items-center gap-2 pl-2 border-l border-slate-200"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-900 font-bold text-xs overflow-hidden">
              <span className="font-mono">{getInitials(user?.name)}</span>
            </div>
            <div className="hidden md:block text-left">
              <div className="text-xs font-bold text-slate-800 leading-tight">{user?.name || 'Farmer'}</div>
              <div className="text-[10px] text-emerald-600 font-medium">Verified Farmer</div>
            </div>
          </Link>
        </div>
      </div>
    </header>
  );
}

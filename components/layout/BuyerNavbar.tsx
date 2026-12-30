'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Sprout,
  MapPin,
  Search,
  ShoppingCart,
  Bell,
  Heart,
  User,
  ArrowRightLeft,
  ChevronDown,
  X,
  Check,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { useTranslation } from '@/lib/locales/translate';

export default function BuyerNavbar() {
  const pathname = usePathname();
  const { t: tt } = useTranslation();
  const {
    cartItemsCount,
    unreadNotificationsCount,
    wishlist,
    currentLocation,
    setCurrentLocation,
    user,
  } = useMarketplace();

  const [showLocationModal, setShowLocationModal] = useState(false);
  const [selectedLoc, setSelectedLoc] = useState(currentLocation);

  const LOCATIONS = [
    'Mangaluru, Karnataka',
    'Bengaluru, Karnataka',
    'Udupi, Karnataka',
    'Mysuru, Karnataka',
    'Mandya, Karnataka',
    'Kolar, Karnataka',
    'Hubballi, Karnataka',
    'Belagavi, Karnataka',
    'Pune, Maharashtra',
    'Mumbai, Maharashtra',
    'Hyderabad, Telangana',
    'Chennai, Tamil Nadu',
    'Delhi NCR',
  ];

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-emerald-100 shadow-xs">
        {/* Top Announcement & Switcher Strip */}
        <div className="bg-emerald-900 text-white text-xs py-1.5 px-4">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="bg-emerald-700/80 px-2 py-0.5 rounded-full font-semibold text-[10px] uppercase tracking-wider">
                Direct Farm Connect
              </span>
              <span className="hidden sm:inline text-emerald-100">
                100% Verified Farmers • Zero Middlemen Commission
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/select-role"
                className="flex items-center gap-1.5 text-emerald-200 hover:text-white transition-colors text-[11px] font-medium"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>{tt('nav.switchToFarmer')}</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Main Navbar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <div className="flex items-center gap-6 shrink-0">
            <Link href="/buyer" className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-emerald-500 flex items-center justify-center shadow-md shadow-emerald-600/20 text-white">
                <Sprout className="w-6 h-6 stroke-[2.5]" />
              </div>
              <div>
                <div className="font-extrabold text-base tracking-tight text-slate-900 leading-tight flex items-center gap-1">
                  SMART<span className="text-emerald-600">AGRI</span>
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 font-mono">
                  Marketplace
                </div>
              </div>
            </Link>

            {/* Location Selector Pill (Accessible on Mobile & Desktop) */}
            <button
              onClick={() => {
                setSelectedLoc(currentLocation);
                setShowLocationModal(true);
              }}
              className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-700 hover:text-emerald-700 bg-emerald-50/80 hover:bg-emerald-100/70 border border-emerald-200/70 px-2.5 sm:px-3 py-1.5 rounded-full transition-colors font-medium"
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate max-w-[85px] sm:max-w-[140px]">{currentLocation}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>

          {/* Quick Search Bar (Desktop) */}
          <div className="hidden lg:block flex-1 max-w-md mx-4">
            <Link
              href="/buyer/search"
              className="w-full flex items-center gap-2.5 px-4 py-2 bg-slate-100/80 hover:bg-slate-100 border border-slate-200 rounded-full text-xs text-slate-500 transition-all shadow-2xs group"
            >
              <Search className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 transition-colors" />
              <span>Search fresh tomatoes, onions, grains, spices...</span>
              <kbd className="ml-auto text-[10px] bg-white border border-slate-200 px-1.5 py-0.5 rounded text-slate-400">
                /
              </kbd>
            </Link>
          </div>

          {/* Right Action Icons */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Search Icon (Mobile) */}
            <Link
              href="/buyer/search"
              className="lg:hidden p-2 text-slate-600 hover:text-emerald-600 rounded-full hover:bg-slate-100 transition-colors"
              title="Search"
            >
              <Search className="w-5 h-5" />
            </Link>

            {/* Wishlist */}
            <Link
              href="/buyer/wishlist"
              className="relative p-2 text-slate-600 hover:text-emerald-600 rounded-full hover:bg-emerald-50 transition-colors"
              title="Wishlist"
            >
              <Heart className="w-5 h-5" />
              {wishlist.length > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-emerald-600 text-white rounded-full text-[10px] font-bold flex items-center justify-center">
                  {wishlist.length}
                </span>
              )}
            </Link>

            {/* Notifications */}
            <Link
              href="/notifications"
              className="relative p-2 text-slate-600 hover:text-emerald-600 rounded-full hover:bg-emerald-50 transition-colors"
              title="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-rose-500 text-white rounded-full text-[10px] font-bold flex items-center justify-center animate-pulse">
                  {unreadNotificationsCount}
                </span>
              )}
            </Link>

            {/* Cart Button */}
            <Link
              href="/buyer/cart"
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 transition-all hover:scale-[1.02]"
            >
              <ShoppingCart className="w-4 h-4" />
              <span className="hidden sm:inline">{tt('nav.cart')}</span>
              {cartItemsCount > 0 && (
                <span className="bg-white text-emerald-800 text-[11px] font-extrabold px-1.5 py-0.2 rounded-full">
                  {cartItemsCount}
                </span>
              )}
            </Link>

            {/* Profile Avatar */}
            <Link
              href="/buyer/profile"
              className="flex items-center gap-2 pl-2 border-l border-slate-200"
              title="My Account"
            >
              <div className="w-9 h-9 rounded-xl bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-800 font-bold text-xs overflow-hidden">
                {user?.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.avatarUrl} alt={user.name} className="w-full h-full object-cover" />
                ) : (
                  <User className="w-4 h-4" />
                )}
              </div>
            </Link>
          </div>
        </div>
      </header>

      {/* Location Selector Modal */}
      {showLocationModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-emerald-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-base text-slate-900">Select Your Location</h3>
              </div>
              <button
                onClick={() => setShowLocationModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mt-2 mb-3">
              Choose or enter your city and state to prioritize nearby verified farmers and local APMC market prices.
            </p>

            <input
              type="text"
              value={selectedLoc}
              onChange={(e) => setSelectedLoc(e.target.value)}
              placeholder="City, State (e.g. Mangaluru, Karnataka)"
              className="w-full mb-3 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  onClick={() => setSelectedLoc(loc)}
                  className={`w-full flex items-center justify-between p-3 rounded-xl text-xs font-medium text-left border transition-all ${
                    selectedLoc === loc
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-500 font-bold'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{loc}</span>
                  {selectedLoc === loc && <Check className="w-4 h-4 text-emerald-600" />}
                </button>
              ))}
            </div>

            <button
              onClick={() => {
                setCurrentLocation(selectedLoc);
                setShowLocationModal(false);
              }}
              className="w-full mt-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md transition-colors"
            >
              Confirm Location
            </button>
          </div>
        </div>
      )}
    </>
  );
}

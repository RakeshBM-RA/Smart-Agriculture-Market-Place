'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  User,
  ShoppingBag,
  Heart,
  MapPin,
  CreditCard,
  Bell,
  MessageSquare,
  Star,
  Settings,
  HelpCircle,
  LogOut,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
  ArrowRightLeft,
  Edit3,
  ShoppingCart,
  Plus,
  Trash2,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { DeliveryAddress } from '@/lib/types/marketplace';

export default function BuyerProfilePage() {
  const router = useRouter();
  const {
    user,
    authLoaded,
    logout,
    setRole,
    updateProfile,
    orders,
    wishlist,
    cart,
    savedAddresses,
  } = useMarketplace();

  const { t: tt } = useTranslation();

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    email: user?.email || '',
    villageOrCity: user?.villageOrCity || '',
    district: user?.district || '',
    state: user?.state || '',
    pincode: user?.pincode || '',
  });

  React.useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || '',
        phone: user.phone || '',
        email: user.email || '',
        villageOrCity: user.villageOrCity || '',
        district: user.district || '',
        state: user.state || '',
        pincode: user.pincode || '',
      });
    }
  }, [user]);

  const handleLogout = async () => {
    if (confirm('Are you sure you want to sign out?')) {
      await logout();
      router.push('/login');
    }
  };

  const handleSwitchToFarmer = async () => {
    const ok = await setRole('FARMER');
    if (ok) router.push('/farmer');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await updateProfile({
      name: formData.name,
      phone: formData.phone,
      villageOrCity: formData.villageOrCity,
      district: formData.district,
      state: formData.state,
      pincode: formData.pincode,
    });
    if (updated) {
      setEditModalOpen(false);
      alert('Buyer profile updated in database!');
    } else {
      alert('Could not save profile changes.');
    }
  };

  if (authLoaded && !user) {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-4">
        <User className="w-10 h-10 text-emerald-600 mx-auto" />
        <h2 className="text-xl font-black text-slate-900">Sign In to View Your Profile</h2>
        <p className="text-xs text-slate-500">
          Access your personal account details, saved delivery addresses, wishlist, and order history.
        </p>
        <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">
          Sign In
        </Link>
      </div>
    );
  }

  const activeOrdersCount = orders.filter((o) => o.orderStatus !== 'DELIVERED' && o.orderStatus !== 'CANCELLED').length;

  const MENU_ITEMS = [
    {
      label: tt('profile.myOrders'),
      href: '/buyer/orders',
      icon: ShoppingBag,
      desc: tt('profile.trackDeliveries'),
      badge: `${orders.length} orders`,
    },
    {
      label: tt('profile.savedWishlist'),
      href: '/buyer/wishlist',
      icon: Heart,
      desc: tt('profile.bookmarkedProduce'),
      badge: `${wishlist.length} items`,
    },
    {
      label: 'Shopping Cart',
      href: '/buyer/cart',
      icon: ShoppingCart,
      desc: 'Items queued for direct farm dispatch',
      badge: `${cart.length} lots`,
    },
    {
      label: tt('profile.farmerConversations'),
      href: '/buyer/chat',
      icon: MessageSquare,
      desc: tt('profile.directChats'),
    },
    {
      label: tt('profile.notificationsCenter'),
      href: '/notifications',
      icon: Bell,
      desc: tt('profile.orderAlerts'),
    },
    {
      label: tt('profile.myReviewsRatings'),
      href: '/buyer/reviews',
      icon: Star,
      desc: tt('profile.feedbackOrders'),
    },
    {
      label: tt('profile.helpSupport'),
      href: '/help',
      icon: HelpCircle,
      desc: tt('profile.faqs'),
    },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6 sm:space-y-8 animate-in fade-in duration-300 min-h-screen -m-4 sm:-m-8 p-4 sm:p-8 bg-gradient-to-br from-emerald-50/50 via-teal-50/20 to-amber-50/30">
      {/* Header Profile Hero Card (Master Prompt Section 17) */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white border border-emerald-100 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row items-center sm:items-start justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
            <div className="w-24 h-24 rounded-3xl bg-emerald-100 border-2 border-emerald-400 flex items-center justify-center text-emerald-800 font-bold text-2xl overflow-hidden shrink-0 shadow-md">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.name} className="w-full h-full object-cover" />
              ) : (
                <User className="w-12 h-12 text-emerald-700" />
              )}
            </div>

            <div className="space-y-1.5 flex-1">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                  {user?.name || 'Buyer Account'}
                </h1>
                {user?.isVerified && (
                  <span className="text-[11px] font-mono bg-emerald-100 text-emerald-800 border border-emerald-300 px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1 shadow-2xs">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Verified Buyer</span>
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-600 font-mono flex items-center justify-center sm:justify-start gap-2">
                <span>{user?.phone || 'No phone added'}</span>
                <span>•</span>
                <span>{user?.email || ''}</span>
              </p>

              <div className="text-xs text-slate-700 font-medium flex items-center justify-center sm:justify-start gap-1 pt-0.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>
                  {[user?.villageOrCity, user?.district, user?.state].filter(Boolean).join(', ') || 'Location not set'}
                  {user?.pincode ? ` - ${user.pincode}` : ''}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={() => setEditModalOpen(true)}
            className="px-4 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs shrink-0 self-center sm:self-start"
          >
            <Edit3 className="w-3.5 h-3.5 text-slate-500" />
            <span>Edit Profile</span>
          </button>
        </div>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <Link
            href="/buyer/orders"
            className="p-3.5 rounded-2xl bg-teal-50/70 border border-teal-100 hover:border-teal-300 transition-all text-center group"
          >
            <span className="text-[10px] font-mono text-teal-700 uppercase block font-semibold">Active Orders</span>
            <span className="text-xl font-mono font-black text-teal-900 mt-0.5 block group-hover:scale-105 transition-transform">
              {activeOrdersCount}
            </span>
          </Link>

          <Link
            href="/buyer/orders"
            className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100 hover:border-emerald-300 transition-all text-center group"
          >
            <span className="text-[10px] font-mono text-emerald-700 uppercase block font-semibold">Total Purchases</span>
            <span className="text-xl font-mono font-black text-emerald-900 mt-0.5 block group-hover:scale-105 transition-transform">
              {orders.length}
            </span>
          </Link>

          <Link
            href="/buyer/wishlist"
            className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-100 hover:border-rose-300 transition-all text-center group"
          >
            <span className="text-[10px] font-mono text-rose-700 uppercase block font-semibold">Saved Wishlist</span>
            <span className="text-xl font-mono font-black text-rose-900 mt-0.5 block group-hover:scale-105 transition-transform">
              {wishlist.length}
            </span>
          </Link>

          <Link
            href="/buyer/cart"
            className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-100 hover:border-amber-300 transition-all text-center group"
          >
            <span className="text-[10px] font-mono text-amber-700 uppercase block font-semibold">Cart Items</span>
            <span className="text-xl font-mono font-black text-amber-900 mt-0.5 block group-hover:scale-105 transition-transform">
              {cart.length}
            </span>
          </Link>
        </div>

        {/* Switch to Farmer Mode Banner */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-100/80 via-teal-100/50 to-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>Are you also an Agricultural Producer or Farmer?</span>
            </div>
            <p className="text-[11px] text-emerald-800 mt-0.5">
              Access the Farmer Console to manage crop inventory, live APMC mandis, IoT telemetry &amp; Gemini AI agronomist.
            </p>
          </div>
          <button
            onClick={handleSwitchToFarmer}
            className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-sm shrink-0 self-start sm:self-auto"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Switch to Farmer Console</span>
          </button>
        </div>
      </div>

      {/* Saved Addresses Section */}
      <div className="p-6 rounded-3xl bg-white border border-emerald-100 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-600" />
            <span>Saved Delivery Addresses</span>
          </h2>
          <span className="text-xs font-mono text-slate-400">{savedAddresses.length} Addresses</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {savedAddresses.map((addr) => (
            <div
              key={addr.id}
              className={`p-4 rounded-2xl border text-xs space-y-2 relative transition-all ${
                addr.isDefault
                  ? 'bg-emerald-50/50 border-emerald-300 ring-1 ring-emerald-400/20'
                  : 'bg-slate-50/60 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-sm">{addr.fullName}</span>
                {addr.isDefault && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900 text-[10px] font-mono font-bold">
                    DEFAULT
                  </span>
                )}
              </div>
              <p className="text-slate-600 leading-relaxed">
                {addr.addressLine}, {addr.villageOrCity}, {addr.district}, {addr.state} - {addr.pincode}
              </p>
              <p className="text-slate-500 font-mono text-[11px]">Phone: {addr.phone}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Menu Navigation Card */}
      <div className="bg-white rounded-3xl border border-emerald-100 shadow-sm divide-y divide-slate-100 overflow-hidden">
        {MENU_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className="p-4 sm:p-5 flex items-center justify-between hover:bg-emerald-50/40 transition-colors group"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-100 text-slate-600 flex items-center justify-center group-hover:bg-emerald-100 group-hover:text-emerald-800 transition-colors">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-emerald-800 transition-colors">
                    {item.label}
                  </div>
                  <div className="text-[11px] text-slate-400">{item.desc}</div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {item.badge && (
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {item.badge}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all" />
              </div>
            </Link>
          );
        })}

        {/* Logout Row */}
        <div className="p-4 sm:p-5 flex items-center justify-between">
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 text-xs font-bold text-rose-600 hover:text-rose-700 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out of AgriSmart</span>
          </button>
          <span className="text-[10px] text-slate-400 font-mono">AgriSmart v2.4 Precision Web</span>
        </div>
      </div>

      {/* Edit Profile Modal */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900">Edit Buyer Profile</h3>
              <button
                onClick={() => setEditModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  required
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">City / Village</label>
                  <input
                    type="text"
                    value={formData.villageOrCity}
                    onChange={(e) => setFormData({ ...formData, villageOrCity: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">District</label>
                  <input
                    type="text"
                    value={formData.district}
                    onChange={(e) => setFormData({ ...formData, district: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">State</label>
                  <input
                    type="text"
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">PIN Code</label>
                  <input
                    type="text"
                    value={formData.pincode}
                    onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs"
                >
                  Save Profile
                </button>
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

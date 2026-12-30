'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Sprout,
  ShoppingBag,
  ArrowRight,
  ChevronLeft,
  Wheat,
  Truck,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';

export default function SelectRolePage() {
  const router = useRouter();
  const { setRole, user } = useMarketplace();
  const [switchingRole, setSwitchingRole] = useState<'FARMER' | 'BUYER' | null>(null);
  const [roleError, setRoleError] = useState('');

  const handleSelect = async (selectedRole: 'FARMER' | 'BUYER') => {
    if (switchingRole) return;
    setSwitchingRole(selectedRole);
    setRoleError('');
    const ok = await setRole(selectedRole);
    if (!ok) {
      setRoleError('Your authenticated session could not be switched. Please sign in again.');
      setSwitchingRole(null);
      return;
    }
    if (selectedRole === 'FARMER') {
      router.push('/farmer');
    } else {
      router.push('/buyer');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col relative overflow-hidden">
      {/* Background accents */}
      <div className="absolute -top-40 -left-40 w-96 h-96 rounded-full bg-emerald-500/10 blur-[100px] pointer-events-none" />
      <div className="absolute top-1/2 -right-40 w-96 h-96 rounded-full bg-blue-500/10 blur-[100px] pointer-events-none" />

      {/* Top Section */}
      <div className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 relative z-10">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-600/25 mx-auto mb-3 text-white">
            <Sprout className="w-8 h-8 stroke-[2.5]" />
          </div>
          <h1 className="text-lg font-black text-slate-900 tracking-tight">
            Smart Agriculture Marketplace
          </h1>
        </div>

        {/* Heading */}
        <div className="text-center mb-8">
          <h2 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
            How would you like to use the app?
          </h2>
          <p className="text-sm text-slate-500 mt-3 max-w-md mx-auto leading-relaxed">
            {user?.name ? `Welcome back, ${user.name}!` : 'Welcome back!'} Select your role to get started with personalized features.
          </p>
          {roleError ? <p className="mt-3 text-sm font-semibold text-red-600">{roleError}</p> : null}
          {switchingRole ? <p className="mt-3 text-sm text-slate-500">Switching to {switchingRole === 'FARMER' ? 'Farmer' : 'Buyer'}...</p> : null}
        </div>

        {/* 2 Large Role Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
          {/* Farmer Card */}
          <article
            onClick={() => handleSelect('FARMER')}
            className="group cursor-pointer relative rounded-3xl border-2 border-emerald-200 hover:border-emerald-500 overflow-hidden transition-all duration-300 flex flex-col hover:shadow-2xl hover:-translate-y-1 bg-white"
          >
            {/* Image */}
            <div className="relative h-48 sm:h-56 overflow-hidden">
              <img
                src="https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=800&q=80"
                alt="Farmer in agricultural field"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-emerald-900/80 via-emerald-900/20 to-transparent" />
              <div className="absolute bottom-3 left-4 right-4">
                <span className="inline-block px-3 py-1 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold uppercase tracking-wider">
                  Farmer / Producer
                </span>
              </div>
            </div>

            <div className="flex-1 p-5 sm:p-6">
              <h3 className="text-xl font-extrabold text-emerald-900 group-hover:text-emerald-700 transition-colors flex items-center gap-2">
                <Wheat className="w-5 h-5 text-emerald-600" />
                Farmer Console
              </h3>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                List fresh crops, monitor field IoT sensors, check live APMC mandi prices, and receive direct buyer payments.
              </p>

              {/* Arrow button */}
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-emerald-100">
                <div className="flex items-center gap-2 text-xs text-emerald-700 font-semibold">
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  <span>Enter Farmer Console</span>
                </div>
                <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                  <ArrowRight className="w-5 h-5" />
                </div>
              </div>
            </div>
          </article>

          {/* Buyer Card */}
          <article
            onClick={() => handleSelect('BUYER')}
            className="group cursor-pointer relative rounded-3xl border-2 border-blue-200 hover:border-blue-400 overflow-hidden transition-all duration-300 flex flex-col hover:shadow-2xl hover:-translate-y-1 bg-white"
          >
            {/* Image */}
            <div className="relative h-48 sm:h-56 overflow-hidden">
              <img
                src="https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80"
                alt="Fresh vegetables at market"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-blue-900/80 via-blue-900/20 to-transparent" />
              <div className="absolute bottom-3 left-4 right-4">
                <span className="inline-block px-3 py-1 rounded-full bg-blue-500 text-white text-[10px] font-extrabold uppercase tracking-wider">
                  Buyer / Customer
                </span>
              </div>
            </div>

            <div className="flex-1 p-5 sm:p-6">
              <h3 className="text-xl font-extrabold text-blue-900 group-hover:text-blue-700 transition-colors flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-blue-600" />
                Buyer Marketplace
              </h3>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Source direct-harvest produce from local farmers with verified quality grades, live order tracking, and digital payments.
              </p>

              {/* Arrow button */}
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-blue-100">
                <div className="flex items-center gap-2 text-xs text-blue-700 font-semibold">
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  <span>Enter Buyer Marketplace</span>
                </div>
                <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-colors">
                  <ArrowRight className="w-5 h-5" />
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>

      {/* Agricultural landscape section at bottom */}
      <div className="relative w-full h-36 sm:h-44 z-0 overflow-hidden">
        <img
          src="https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1920&q=60"
          alt="Agricultural landscape"
          className="w-full h-full object-cover object-bottom opacity-60"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-emerald-950 via-emerald-900/60 to-transparent" />

        {/* Three small benefits/icons at bottom */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="flex items-center gap-6 sm:gap-12">
            <div className="text-center">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/80 flex items-center justify-center mx-auto mb-1 backdrop-blur-sm">
                <ShieldCheck className="w-5 h-5 text-white" />
              </div>
              <span className="text-[10px] font-bold text-emerald-50">Verified Quality</span>
            </div>
            <div className="text-center">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/80 flex items-center justify-center mx-auto mb-1 backdrop-blur-sm">
                <Truck className="w-5 h-5 text-white" />
              </div>
              <span className="text-[10px] font-bold text-emerald-50">Fast Delivery</span>
            </div>
            <div className="text-center">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/80 flex items-center justify-center mx-auto mb-1 backdrop-blur-sm">
                <TrendingUp className="w-5 h-5 text-white" />
              </div>
              <span className="text-[10px] font-bold text-emerald-50">Best Prices</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="bg-emerald-950 py-3 px-4 relative z-10">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <Link
            href="/login"
            className="flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-medium text-xs transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Back to Login</span>
          </Link>
          <div className="flex items-center gap-4">
            <Link
              href="/farmer"
              className="flex items-center gap-1 text-emerald-400 hover:text-emerald-300 text-[10px] font-medium transition-colors"
            >
              <Wheat className="w-3 h-3" />
              <span>Farmer</span>
            </Link>
            <Link
              href="/buyer"
              className="flex items-center gap-1 text-blue-400 hover:text-blue-300 text-[10px] font-medium transition-colors"
            >
              <ShoppingBag className="w-3 h-3" />
              <span>Buyer</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

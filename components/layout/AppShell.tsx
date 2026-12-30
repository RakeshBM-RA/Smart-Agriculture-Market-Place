'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import BuyerNavbar from './BuyerNavbar';
import BuyerBottomNav from './BuyerBottomNav';
import FarmerNavbar from './FarmerNavbar';
import FarmerBottomNav from './FarmerBottomNav';
import FarmerSidebar from './FarmerSidebar';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [farmerMobileOpen, setFarmerMobileOpen] = useState(false);

  // 1. Auth routes: clean full-page experience
  const isAuthRoute =
    pathname === '/splash' ||
    pathname === '/onboarding' ||
    pathname === '/login' ||
    pathname === '/login-success' ||
    pathname === '/register' ||
    pathname === '/select-role';

  if (isAuthRoute) {
    return <main className="min-h-screen bg-slate-50">{children}</main>;
  }

  // 2. Admin routes: rendered via dedicated Super Admin layout & /admin/login
  const isAdminRoute = pathname.startsWith('/admin');
  if (isAdminRoute) {
    return <>{children}</>;
  }

  // 3. Farmer routes (including existing smart agriculture operational pages)
  const isFarmerRoute =
    pathname.startsWith('/farmer') ||
    pathname === '/crops' ||
    pathname.startsWith('/crops/') ||
    pathname === '/fields' ||
    pathname === '/farms' ||
    pathname.startsWith('/farms/') ||
    pathname === '/iot' ||
    pathname.startsWith('/iot/') ||
    pathname === '/sensors' ||
    pathname === '/ai' ||
    pathname === '/disease' ||
    pathname === '/crop-health' ||
    pathname === '/analytics' ||
    pathname === '/soil' ||
    pathname === '/harvest' ||
    pathname === '/finance' ||
    pathname === '/tasks';

  if (isFarmerRoute) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col pb-20 lg:pb-8">
        <FarmerNavbar onMenuToggle={() => setFarmerMobileOpen(true)} />
        <div className="flex-1 flex">
          <FarmerSidebar mobileOpen={farmerMobileOpen} setMobileOpen={setFarmerMobileOpen} />
          <main className="flex-1 min-w-0 lg:pl-64 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
        <FarmerBottomNav />
      </div>
    );
  }

  // 4. Default to Buyer routes (/buyer/*, /cart, /checkout, /notifications, /help, etc.)
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col pb-20 md:pb-8">
      <BuyerNavbar />
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {children}
      </main>
      <BuyerBottomNav />
    </div>
  );
}

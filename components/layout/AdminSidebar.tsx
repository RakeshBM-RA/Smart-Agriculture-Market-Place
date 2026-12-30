'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Package,
  ShoppingBag,
  BarChart3,
  AlertCircle,
  X,
  ShieldAlert,
  Layers,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';

interface AdminSidebarProps {
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}

export default function AdminSidebar({ mobileOpen, setMobileOpen }: AdminSidebarProps) {
  const pathname = usePathname();
  const { t: tt } = useTranslation();

  const NAV_ITEMS = [
    { label: tt('nav.adminOverview'), href: '/admin', icon: LayoutDashboard },
    { label: tt('nav.adminUsers'), href: '/admin/users', icon: Users, badge: 'Farmers & Buyers' },
    { label: tt('nav.adminProducts'), href: '/admin/products', icon: Package, badge: 'Review' },
    { label: tt('nav.adminOrders'), href: '/admin/orders', icon: ShoppingBag },
    { label: tt('nav.blockchainLedger'), href: '/admin/blockchain', icon: Layers, badge: 'Polygon' },
    { label: tt('nav.adminReports'), href: '/admin/reports', icon: BarChart3 },
    { label: tt('nav.adminComplaints'), href: '/admin/complaints', icon: AlertCircle, badge: 'Desk' },
  ];

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 flex flex-col w-64 bg-slate-900 border-r border-slate-800 transition-all duration-300 ease-in-out
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        <div className="flex items-center justify-between h-16 px-4 border-b border-slate-800 bg-slate-950">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-emerald-400" />
            <span className="font-bold text-sm text-white font-mono">ADMIN CONTROL</span>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-emerald-600 text-white font-bold shadow-md shadow-emerald-600/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded font-mono ${
                      isActive ? 'bg-white/20 text-white font-bold' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        <div className="p-3 border-t border-slate-800 bg-slate-950/60 text-[11px] text-slate-500">
          <div className="flex items-center gap-2 text-emerald-400 font-semibold mb-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Audit Trail Active</span>
          </div>
          <p className="text-[10px]">Security verified access session.</p>
        </div>
      </aside>
    </>
  );
}

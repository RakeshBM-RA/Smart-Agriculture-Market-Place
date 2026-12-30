'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Building2,
  Layers,
  Sprout,
  Cpu,
  Activity,
  FlaskConical,
  Bot,
  HeartPulse,
  Bug,
  LineChart,
  Wheat,
  DollarSign,
  CheckSquare,
  Bell,
  Settings,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  badge?: string;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Command Center',
    items: [
      { label: 'Dashboard', href: '/', icon: LayoutDashboard },
      { label: 'Farms', href: '/farms', icon: Building2 },
    ],
  },
  {
    title: 'Field Operations',
    items: [
      { label: 'Fields', href: '/fields', icon: Layers },
      { label: 'Crops', href: '/crops', icon: Sprout },
      { label: 'Harvest', href: '/harvest', icon: Wheat },
    ],
  },
  {
    title: 'IoT & Telemetry',
    items: [
      { label: 'IoT Devices', href: '/iot', icon: Cpu, badge: '24' },
      { label: 'Live Sensors', href: '/sensors', icon: Activity },
      { label: 'Soil Health', href: '/soil', icon: FlaskConical },
    ],
  },
  {
    title: 'Intelligence & Analytics',
    items: [
      { label: 'AI Assistant', href: '/ai', icon: Bot, badge: 'Active' },
      { label: 'Crop Health', href: '/crop-health', icon: HeartPulse },
      { label: 'Disease & Pest', href: '/disease', icon: Bug, badge: 'Alert' },
      { label: 'Analytics', href: '/analytics', icon: LineChart },
    ],
  },
  {
    title: 'Management',
    items: [
      { label: 'Tasks', href: '/tasks', icon: CheckSquare, badge: '5' },
      { label: 'Finance', href: '/finance', icon: DollarSign },
      { label: 'Notifications', href: '/notifications', icon: Bell, badge: '3' },
      { label: 'Settings', href: '/settings', icon: Settings },
    ],
  },
];

interface SidebarProps {
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}

export default function Sidebar({ mobileOpen, setMobileOpen }: SidebarProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 flex flex-col bg-[#0d131f] border-r border-white/8 transition-all duration-300 ease-in-out
          ${collapsed ? 'w-20' : 'w-64'}
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-white/8 bg-[#0b101b]">
          <Link href="/" className="flex items-center gap-3 overflow-hidden">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/20 shrink-0">
              <Sprout className="w-6 h-6 text-slate-950 stroke-[2.5]" />
            </div>
            {!collapsed && (
              <div className="flex flex-col">
                <span className="font-bold text-base tracking-wider text-white flex items-center gap-1.5">
                  SMART <span className="text-emerald-400">AGRI</span>
                </span>
                <span className="text-[10px] text-slate-400 font-mono tracking-wider uppercase">
                  Precision Cloud
                </span>
              </div>
            )}
          </Link>

          {/* Collapse toggle (Desktop only) */}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:flex items-center justify-center w-7 h-7 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation list */}
        <div className="flex-1 overflow-y-auto py-4 px-3 space-y-6">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title} className="space-y-1">
              {!collapsed && (
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 font-mono">
                  {section.title}
                </p>
              )}
              {section.items.map((item) => {
                const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 relative ${
                      isActive
                        ? 'bg-emerald-500/10 text-emerald-400 font-semibold border border-emerald-500/20 shadow-sm'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                    }`}
                    title={collapsed ? item.label : undefined}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 bg-emerald-400 rounded-r" />
                    )}
                    <Icon
                      className={`w-5 h-5 shrink-0 transition-transform duration-150 group-hover:scale-110 ${
                        isActive ? 'text-emerald-400' : 'text-slate-400 group-hover:text-slate-200'
                      }`}
                    />
                    {!collapsed && (
                      <span className="truncate flex-1">{item.label}</span>
                    )}
                    {!collapsed && item.badge && (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-medium ${
                          item.badge === 'Alert'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : item.badge === 'AI Auto'
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                            : 'bg-slate-800 text-slate-300 border border-white/10'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>

        {/* Footer Security Badge */}
        {!collapsed && (
          <div className="p-3 mx-3 mb-3 rounded-xl bg-slate-900/80 border border-white/6 text-xs text-slate-400">
            <div className="flex items-center gap-2 text-emerald-400 font-medium mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>IoT Mesh Encrypted</span>
            </div>
            <p className="text-[11px] text-slate-500 leading-tight">
              24 Nodes synced • TLS v1.3
            </p>
          </div>
        )}
      </aside>
    </>
  );
}

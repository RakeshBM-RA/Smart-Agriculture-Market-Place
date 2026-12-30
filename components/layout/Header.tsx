'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Menu,
  Bell,
  Radio,
  ChevronDown,
  Building2,
  UserCheck,
  CheckCircle2,
  AlertTriangle,
  Info,
  ExternalLink,
} from 'lucide-react';
import { farmRepository } from '@/lib/db/repository';
import { Farm, FarmNotification } from '@/lib/types';

interface HeaderProps {
  onMenuClick: () => void;
}

export default function Header({ onMenuClick }: HeaderProps) {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [activeFarm, setActiveFarm] = useState<Farm | null>(null);
  const [farmDropdownOpen, setFarmDropdownOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const [notifications, setNotifications] = useState<FarmNotification[]>([]);
  const [timeStr, setTimeStr] = useState<string>('');

  useEffect(() => {
    async function loadData() {
      const allFarms = await farmRepository.getFarms();
      const current = await farmRepository.getActiveFarm();
      const notifs = await farmRepository.getNotifications();
      setFarms(allFarms);
      setActiveFarm(current);
      setNotifications(notifs);
    }
    loadData();

    // Clock
    const updateTime = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleSelectFarm = async (farm: Farm) => {
    await farmRepository.setActiveFarmId(farm.id);
    setActiveFarm(farm);
    setFarmDropdownOpen(false);
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <header className="sticky top-0 z-30 h-16 bg-[#0b101b]/95 backdrop-blur-md border-b border-white/8 px-4 lg:px-6 flex items-center justify-between">
      {/* Left side: Hamburger & Farm Selector */}
      <div className="flex items-center gap-3">
        {/* Mobile menu toggle */}
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          aria-label="Open Navigation Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Farm Selector Dropdown */}
        <div className="relative">
          <button
            onClick={() => setFarmDropdownOpen(!farmDropdownOpen)}
            className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800/90 border border-white/10 text-left transition-all group"
          >
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] text-slate-400 font-mono leading-none">ACTIVE FARM</span>
              <span className="text-sm font-semibold text-white tracking-wide max-w-[140px] sm:max-w-[200px] truncate">
                {activeFarm?.name || 'Verdant Horizon Estate'}
              </span>
            </div>
            <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-slate-200 transition-transform" />
          </button>

          {/* Dropdown Menu */}
          {farmDropdownOpen && (
            <div className="absolute left-0 mt-2 w-72 rounded-xl bg-[#0f172a] border border-white/10 shadow-2xl p-2 z-50 animate-in fade-in slide-in-from-top-2">
              <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider font-mono">
                Select Operating Facility
              </div>
              {farms.map((f) => (
                <button
                  key={f.id}
                  onClick={() => handleSelectFarm(f)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm text-left transition-colors ${
                    activeFarm?.id === f.id
                      ? 'bg-emerald-500/10 text-emerald-400 font-medium'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  <div className="flex flex-col">
                    <span className="font-medium truncate">{f.name}</span>
                    <span className="text-xs text-slate-500">{f.location} • {f.totalArea} ac</span>
                  </div>
                  {activeFarm?.id === f.id && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                </button>
              ))}
              <div className="pt-1.5 mt-1 border-t border-white/8">
                <Link
                  href="/farms"
                  onClick={() => setFarmDropdownOpen(false)}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 text-xs text-emerald-400 hover:text-emerald-300 font-medium"
                >
                  <span>Manage All Farms</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right side: Live Telemetry, Weather, Alerts & Profile */}
      <div className="flex items-center gap-2.5 sm:gap-4">
        {/* System Online Badge */}
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/80 border border-white/8 text-xs">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <Radio className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-slate-300 font-mono text-[11px]">24/24 SENSORS ONLINE</span>
        </div>

        {/* Live Clock */}
        <div className="hidden xl:block font-mono text-xs text-slate-400 px-2.5 py-1 rounded-lg bg-slate-900/50 border border-white/6">
          {timeStr || '12:00:00'}
        </div>

        {/* Notification Bell with Popover */}
        <div className="relative">
          <button
            onClick={() => setNotifDropdownOpen(!notifDropdownOpen)}
            className="relative p-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white border border-white/8 transition-colors"
            title="Alerts & Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex items-center justify-center w-5 h-5 rounded-full bg-rose-500 text-white text-[10px] font-bold shadow-md shadow-rose-500/50">
                {unreadCount}
              </span>
            )}
          </button>

          {/* Notifications Dropdown */}
          {notifDropdownOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-[#0f172a] border border-white/10 shadow-2xl p-3 z-50 animate-in fade-in slide-in-from-top-2">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/8">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-white">Alerts & System Events</span>
                  {unreadCount > 0 && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-mono font-medium">
                      {unreadCount} New
                    </span>
                  )}
                </div>
                <Link
                  href="/notifications"
                  onClick={() => setNotifDropdownOpen(false)}
                  className="text-xs text-emerald-400 hover:text-emerald-300 font-medium"
                >
                  View All
                </Link>
              </div>

              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {notifications.slice(0, 4).map((n) => (
                  <div
                    key={n.id}
                    className={`p-2.5 rounded-xl border text-xs transition-colors ${
                      n.severity === 'CRITICAL' || n.severity === 'HIGH'
                        ? 'bg-rose-500/5 border-rose-500/20 text-slate-200'
                        : n.severity === 'MEDIUM'
                        ? 'bg-amber-500/5 border-amber-500/20 text-slate-200'
                        : 'bg-slate-800/40 border-white/6 text-slate-300'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {n.severity === 'HIGH' || n.severity === 'CRITICAL' ? (
                        <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      ) : (
                        <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-white truncate">{n.title}</p>
                        <p className="text-slate-400 text-[11px] line-clamp-2 mt-0.5">{n.message}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Pill */}
        <div className="flex items-center gap-2.5 pl-2 border-l border-white/8">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-slate-950 font-bold text-xs shadow-md">
            MV
          </div>
          <div className="hidden lg:flex flex-col">
            <span className="text-xs font-semibold text-white leading-tight">Marcus Vance</span>
            <span className="text-[10px] text-emerald-400 font-mono">Lead Agronomist</span>
          </div>
        </div>
      </div>
    </header>
  );
}

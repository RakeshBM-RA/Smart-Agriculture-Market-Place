'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { NotificationCategory, MarketNotification } from '@/lib/types/marketplace';
import {
  Bell,
  CheckCheck,
  Trash2,
  Filter,
  ShoppingBag,
  CreditCard,
  TrendingUp,
  CloudRain,
  Cpu,
  Sparkles,
  MessageSquare,
  AlertCircle,
  ExternalLink,
  ChevronRight,
  Check,
  ShieldAlert,
  Calendar,
} from 'lucide-react';

export default function NotificationsPage() {
  const {
    notifications,
    markNotificationAsRead,
    markAllNotificationsRead,
    deleteNotification,
    unreadNotificationsCount,
    harvestReminders,
  } = useMarketplace();

  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  const CATEGORIES = [
    { label: 'All Notifications', value: 'ALL' },
    { label: 'Orders & Dispatch', value: 'Orders' },
    { label: 'APMC Mandi Rates', value: 'Market' },
    { label: 'IoT Telemetry & Weather', value: 'IoT' },
    { label: 'Harvest Reminders', value: 'Harvest' },
    { label: 'AI Farm Agronomist', value: 'AI' },
    { label: 'Payments & GST', value: 'Payments' },
    { label: 'System Diagnostics', value: 'System' },
  ];

  // Synthesize genuine harvest reminders into the notification stream if scheduled
  const allNotifications = useMemo(() => {
    const list = [...notifications];
    if (Array.isArray(harvestReminders)) {
      harvestReminders.forEach((r: any) => {
        if (r.status === 'SCHEDULED' || r.status === 'PENDING' || r.status === 'TRIGGERED' || r.status === 'SENT') {
          list.push({
            id: `rem-notif-${r.id}`,
            category: 'Harvest' as any,
            title: `Harvest Reminder: ${r.cropName} (${r.scheduleType || 'Standard Schedule'})`,
            message: `Target harvest scheduled for ${new Date(r.expectedHarvestDate).toLocaleDateString('en-IN')}. Field: ${r.fieldName || r.fieldLocation || 'Zone 1'}. Notes: ${r.notes || 'Ensure moisture check before harvesting.'}`,
            timestamp: new Date(r.reminderDate).toLocaleDateString('en-IN'),
            isRead: r.status === 'SENT' || r.status === 'DISMISSED',
            linkUrl: '/farmer/harvest-reminder',
            priority: 'HIGH',
          });
        }
      });
    }
    return list;
  }, [notifications, harvestReminders]);

  const filtered = useMemo(() => {
    if (selectedCategory === 'ALL') return allNotifications;
    if (selectedCategory === 'Harvest') return allNotifications.filter((n) => n.category === ('Harvest' as any));
    return allNotifications.filter((item) => item.category === selectedCategory);
  }, [allNotifications, selectedCategory]);

  const getCategoryIcon = (cat: NotificationCategory | 'Harvest') => {
    switch (cat) {
      case 'Orders':
        return <ShoppingBag className="w-5 h-5 text-emerald-600" />;
      case 'Payments':
        return <CreditCard className="w-5 h-5 text-blue-600" />;
      case 'Market':
        return <TrendingUp className="w-5 h-5 text-amber-600" />;
      case 'Weather':
        return <CloudRain className="w-5 h-5 text-sky-600" />;
      case 'IoT':
        return <Cpu className="w-5 h-5 text-purple-600" />;
      case 'Harvest':
        return <Calendar className="w-5 h-5 text-teal-600" />;
      case 'AI':
        return <Sparkles className="w-5 h-5 text-emerald-500" />;
      case 'Messages':
        return <MessageSquare className="w-5 h-5 text-teal-600" />;
      case 'System':
      default:
        return <AlertCircle className="w-5 h-5 text-slate-600" />;
    }
  };

  const getPriorityBadge = (priority?: string) => {
    if (priority === 'URGENT') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
          Urgent Alert
        </span>
      );
    }
    if (priority === 'HIGH') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
          Priority
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
        Notice
      </span>
    );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 sm:space-y-8 animate-in fade-in duration-300 min-h-screen -m-4 sm:-m-8 p-4 sm:p-8 bg-gradient-to-b from-emerald-50/50 via-teal-50/20 to-slate-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-emerald-200/60 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <Link href="/" className="hover:text-emerald-700 transition-colors font-medium">
              AgriSmart System
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <span className="text-emerald-800 font-semibold font-mono">GLOBAL NOTIFICATIONS</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-800">
              <Bell className="w-5 h-5" />
            </div>
            <span>Notifications &amp; System Alerts</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Verified updates on buyer orders, APMC mandi rate movements, ESP32 sensor telemetry, once-only harvest reminders &amp; Gemini AI
          </p>
        </div>

        {/* Bulk Action Buttons */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {unreadNotificationsCount > 0 && (
            <button
              onClick={markAllNotificationsRead}
              className="px-3.5 py-2 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <CheckCheck className="w-4 h-4 text-emerald-600" />
              <span>Mark all as read ({unreadNotificationsCount})</span>
            </button>
          )}
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none text-xs">
        {CATEGORIES.map((cat) => {
          const count =
            cat.value === 'ALL'
              ? allNotifications.length
              : cat.value === 'Harvest'
              ? allNotifications.filter((n) => n.category === ('Harvest' as any)).length
              : allNotifications.filter((n) => n.category === cat.value).length;

          return (
            <button
              key={cat.value}
              onClick={() => setSelectedCategory(cat.value)}
              className={`px-3.5 py-2 rounded-2xl font-bold whitespace-nowrap transition-all flex items-center gap-2 shrink-0 ${
                selectedCategory === cat.value
                  ? 'bg-emerald-700 text-white shadow-md shadow-emerald-700/20'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-emerald-50/50'
              }`}
            >
              <span>{cat.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  selectedCategory === cat.value
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Notifications List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-3xl border border-emerald-100 p-8 shadow-xs space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <Bell className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-800">
                No notifications in &quot;{CATEGORIES.find((c) => c.value === selectedCategory)?.label}&quot;
              </h3>
              <p className="text-xs text-slate-500">
                You are all caught up! When live orders, mandi price swings, or ESP32 alerts occur, they will appear here.
              </p>
            </div>
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className={`p-4 sm:p-5 rounded-2xl border transition-all flex items-start gap-4 relative group ${
                !item.isRead
                  ? 'bg-white border-emerald-300 shadow-sm ring-1 ring-emerald-500/10'
                  : 'bg-white/70 border-slate-200/80'
              }`}
            >
              {/* Category Icon Container */}
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 shrink-0 shadow-2xs">
                {getCategoryIcon(item.category as any)}
              </div>

              {/* Message Content */}
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="text-[10px] font-bold font-mono text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/60 uppercase tracking-wider">
                    {item.category}
                  </span>
                  {getPriorityBadge(item.priority)}
                  {!item.isRead && (
                    <span className="inline-block w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                  )}
                  <span className="text-xs font-mono text-slate-400 ml-auto">{item.timestamp}</span>
                </div>

                <h3 className={`text-sm ${!item.isRead ? 'font-black text-slate-900' : 'font-bold text-slate-700'}`}>
                  {item.title}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.message}</p>

                {/* Footer Action Links */}
                <div className="mt-3 flex items-center gap-3">
                  {item.linkUrl && (
                    <Link
                      href={item.linkUrl}
                      onClick={() => markNotificationAsRead(item.id)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-800 transition-colors"
                    >
                      <span>Take Action</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  )}

                  {!item.isRead && (
                    <button
                      onClick={() => markNotificationAsRead(item.id)}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-1 transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark read</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Delete button */}
              <button
                onClick={() => deleteNotification(item.id)}
                className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                title="Delete notification"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

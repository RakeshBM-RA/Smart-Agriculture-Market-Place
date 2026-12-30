'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Users,
  Package,
  ShoppingBag,
  CreditCard,
  Layers,
  Cpu,
  MessageSquareWarning,
  RefreshCw,
  ArrowUpRight,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { adminFetch } from '@/lib/admin/clientFetch';
import { useAdminConsole } from '@/components/admin/SuperAdminShell';

export default function SuperAdminDashboardPage() {
  const { admin, isDark } = useAdminConsole();

  const [stats, setStats] = useState<any>({
    totalUsers: 0,
    farmersCount: 0,
    buyersCount: 0,
    adminsCount: 0,
    suspendedCount: 0,
    verifiedFarmersCount: 0,
    pendingFarmerApprovals: 0,
    totalProducts: 0,
    categoriesCount: 0,
    availableProducts: 0,
    pendingProducts: 0,
    totalOrders: 0,
    activeOrders: 0,
    cancelledOrders: 0,
    totalRevenue: 0,
    paidVolume: 0,
    pendingPaymentVolume: 0,
    refundedVolume: 0,
    totalBlockchainRecords: 0,
    onChainCount: 0,
    openComplaints: 0,
    liveReadingsCount: 0,
    iotStatus: 'OFFLINE',
  });
  const [monthlyRevenue, setMonthlyRevenue] = useState<Array<{ month: string; rev: number; ordersCount: number }>>([]);
  const [recentAudit, setRecentAudit] = useState<any[]>([]);
  const [maintenanceEnabled, setMaintenanceEnabled] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await adminFetch('/api/admin/overview');
      const d = await res.json();
      if (d?.success) {
        setStats(d.stats);
        setMonthlyRevenue(Array.isArray(d.monthlyRevenue) ? d.monthlyRevenue : []);
        setRecentAudit(Array.isArray(d.recentAudit) ? d.recentAudit : []);
        setMaintenanceEnabled(Boolean(d.maintenanceEnabled));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const cardClass = isDark
    ? 'bg-[#0d192b] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  const kpis = [
    {
      label: 'Total Users',
      value: stats.totalUsers,
      sub: `${stats.farmersCount} Farmers • ${stats.buyersCount} Buyers • ${stats.adminsCount} Admins`,
      icon: Users,
      href: '/admin/users',
      accent: 'text-emerald-400',
    },
    {
      label: 'Pending Verifications',
      value: stats.pendingFarmerApprovals,
      sub: `${stats.verifiedFarmersCount} verified • ${stats.suspendedCount} suspended`,
      icon: ShieldCheck,
      href: '/admin/users',
      accent: 'text-amber-400',
    },
    {
      label: 'Marketplace Products',
      value: stats.totalProducts,
      sub: `${stats.availableProducts} active • ${stats.pendingProducts} pending approval`,
      icon: Package,
      href: '/admin/products',
      accent: 'text-emerald-400',
    },
    {
      label: 'Orders & Volume',
      value: `₹${Number(stats.totalRevenue || 0).toLocaleString('en-IN')}`,
      sub: `${stats.totalOrders} orders (${stats.activeOrders} active)`,
      icon: ShoppingBag,
      href: '/admin/orders',
      accent: 'text-emerald-400',
    },
    {
      label: 'Payments & COD',
      value: `₹${Number(stats.paidVolume || 0).toLocaleString('en-IN')}`,
      sub: `Pending: ₹${Number(stats.pendingPaymentVolume || 0).toLocaleString('en-IN')} • Refunds: ₹${Number(stats.refundedVolume || 0).toLocaleString('en-IN')}`,
      icon: CreditCard,
      href: '/admin/payments',
      accent: 'text-teal-400',
    },
    {
      label: 'Blockchain Audit Ledger',
      value: stats.totalBlockchainRecords,
      sub: `${stats.onChainCount} on-chain • ${Math.max(0, stats.totalBlockchainRecords - stats.onChainCount)} hashed`,
      icon: Layers,
      href: '/admin/blockchain',
      accent: 'text-emerald-400',
    },
    {
      label: 'ESP32 IoT Hardware',
      value: stats.iotStatus,
      sub: `${Number(stats.liveReadingsCount || 0).toLocaleString('en-IN')} hardware readings in MySQL`,
      icon: Cpu,
      href: '/admin/iot',
      accent: stats.iotStatus === 'ONLINE' ? 'text-emerald-400' : 'text-amber-400',
    },
    {
      label: 'Open Support Tickets',
      value: stats.openComplaints,
      sub: 'Disputes & complaints queue',
      icon: MessageSquareWarning,
      href: '/admin/complaints',
      accent: stats.openComplaints > 0 ? 'text-rose-400' : 'text-emerald-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-[#081526] via-[#0c2334] to-[#0a2e26] border border-emerald-500/20 text-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-mono font-bold text-emerald-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>LIVE MYSQL CONTROL CONSOLE</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Welcome, {admin.name}
          </h1>
          <p className="text-xs text-slate-300">
            Centralized real-time governance across AgriSmart marketplace operations, security, IoT hardware, and AI services.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link
            href="/admin/security"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition-colors"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Security Centre</span>
          </Link>
        </div>
      </div>

      {maintenanceEnabled && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>Maintenance Mode is ACTIVE:</strong> Public buyers and farmers see the maintenance notice while Admin Control remains accessible.
            </span>
          </div>
          <Link href="/admin/settings" className="underline font-bold shrink-0">
            Manage →
          </Link>
        </div>
      )}

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <Link
            key={k.label}
            href={k.href}
            className={`p-5 rounded-2xl border transition-all hover:border-emerald-500/60 group ${cardClass}`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-mono font-bold uppercase ${mutedText}`}>{k.label}</span>
              <k.icon className={`w-4 h-4 ${k.accent}`} />
            </div>
            <div className="text-2xl font-black font-mono mt-2 flex items-center justify-between">
              <span>{loading ? '...' : k.value}</span>
              <ArrowUpRight className="w-4 h-4 opacity-0 group-hover:opacity-100 text-emerald-500 transition-opacity" />
            </div>
            <p className={`text-[11px] mt-1 ${mutedText}`}>{k.sub}</p>
          </Link>
        ))}
      </div>

      {/* Chart + Recent Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className={`lg:col-span-2 p-6 rounded-3xl border space-y-4 ${cardClass}`}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold">Monthly Marketplace Order Volume (₹)</h2>
              <p className={`text-xs ${mutedText}`}>
                Aggregated directly from non-cancelled MySQL orders.
              </p>
            </div>
            <Link href="/admin/reports" className="text-xs font-bold text-emerald-500 hover:underline">
              Full Analytics →
            </Link>
          </div>

          {monthlyRevenue.length === 0 ? (
            <div className={`py-16 text-center text-xs ${mutedText}`}>
              No confirmed/non-cancelled order volume recorded yet in MySQL.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyRevenue}>
                  <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1e293b' : '#e2e8f0'} />
                  <XAxis dataKey="month" stroke={isDark ? '#94a3b8' : '#64748b'} fontSize={11} />
                  <YAxis stroke={isDark ? '#94a3b8' : '#64748b'} fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0f172a' : '#ffffff',
                      borderColor: isDark ? '#334155' : '#cbd5e1',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="rev" name="Revenue (₹)" fill="#10b981" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className={`p-6 rounded-3xl border space-y-4 ${cardClass}`}>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold">Recent Audit Activity</h2>
            <Link href="/admin/security" className="text-xs font-bold text-emerald-500 hover:underline">
              View All →
            </Link>
          </div>

          <div className="space-y-2.5 max-h-64 overflow-y-auto">
            {recentAudit.length === 0 ? (
              <p className={`text-xs ${mutedText}`}>No audit logs recorded yet.</p>
            ) : (
              recentAudit.map((a: any) => (
                <div
                  key={a.id}
                  className={`p-2.5 rounded-xl border text-xs ${
                    isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-emerald-500 truncate">{a.action}</span>
                    <span className={`text-[10px] shrink-0 ${mutedText}`}>
                      {a.created_at ? new Date(a.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                    </span>
                  </div>
                  <div className={`text-[11px] truncate mt-0.5 ${mutedText}`}>
                    {a.admin_email || 'System'} • {a.ip_address || '127.0.0.1'}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

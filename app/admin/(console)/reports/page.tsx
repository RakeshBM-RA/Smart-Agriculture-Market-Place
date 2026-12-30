'use client';

import React, { useState, useEffect } from 'react';
import { BarChart3, Download, Printer } from 'lucide-react';
import { adminFetch } from '@/lib/admin/clientFetch';
import { useAdminConsole } from '@/components/admin/SuperAdminShell';

export default function AdminReportsPage() {
  const { isDark } = useAdminConsole();

  const [timeframe, setTimeframe] = useState<'7d' | '30d' | 'quarter' | 'year'>('30d');
  const [data, setData] = useState<any>({
    metrics: { gmv: 0, orders: 0, aov: 0, payouts: 0, platformRev: 0, farmersActive: 0 },
    categoryBreakdown: [],
    inventoryByCategory: [],
    topFarmers: [],
    paymentBreakdown: [],
    mandiSpread: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    adminFetch(`/api/admin/reports?timeframe=${timeframe}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success) setData(d);
      })
      .finally(() => setLoading(false));
  }, [timeframe]);

  const exportCsv = () => {
    const lines = ['Section,Name,Value1,Value2'];
    lines.push(`Summary,GMV,${data.metrics.gmv},${data.metrics.orders} orders`);
    for (const f of data.topFarmers || []) {
      lines.push(`Farmer,"${f.name}",${f.sales},${f.volume}`);
    }
    for (const m of data.mandiSpread || []) {
      lines.push(`PriceComparison,"${m.crop}",${m.platformPrice},${m.mandiModalKg ?? 'N/A'}`);
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agrismart-analytics-${timeframe}-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const cardClass = isDark
    ? 'bg-[#0d192b] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-emerald-500" />
            <span>Revenue, Sales &amp; Marketplace Analytics</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            100% real MySQL aggregations across orders, settlements, active producers, and AGMARKNET spreads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as any)}
            className={`p-2 rounded-xl border text-xs font-bold ${
              isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="quarter">Last 90 Days</option>
            <option value="year">Last 12 Months</option>
          </select>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 text-xs font-bold"
          >
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Gross Volume', value: `₹${Number(data.metrics.gmv || 0).toLocaleString('en-IN')}` },
          { label: 'Orders Count', value: data.metrics.orders },
          { label: 'Avg Order Value', value: `₹${Number(data.metrics.aov || 0).toLocaleString('en-IN')}` },
          { label: 'Farmer Payouts', value: `₹${Number(data.metrics.payouts || 0).toLocaleString('en-IN')}` },
          { label: 'Platform Fees', value: `₹${Number(data.metrics.platformRev || 0).toLocaleString('en-IN')}` },
          { label: 'Active Producers', value: data.metrics.farmersActive },
        ].map((k) => (
          <div key={k.label} className={`p-4 rounded-2xl border ${cardClass}`}>
            <div className="text-[10px] font-mono uppercase text-slate-400">{k.label}</div>
            <div className="text-xl font-black font-mono mt-1 text-emerald-400">
              {loading ? '...' : k.value}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Inventory & Sales by Category */}
        <div className={`p-5 rounded-3xl border space-y-3 ${cardClass}`}>
          <h2 className="font-extrabold text-sm">Category Performance &amp; Stock Depth</h2>
          {(data.inventoryByCategory || []).length === 0 ? (
            <p className="text-xs text-slate-400">No product categories available.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {data.inventoryByCategory.map((c: any) => (
                <div key={c.category} className="p-3 rounded-2xl border border-slate-800/40 flex items-center justify-between">
                  <div>
                    <div className="font-bold">{c.category}</div>
                    <div className="text-[11px] text-slate-400">{c.productCount} active listings</div>
                  </div>
                  <div className="font-mono font-bold text-emerald-400">
                    {c.stockQty.toLocaleString('en-IN')} units
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Registered Farmers Revenue */}
        <div className={`p-5 rounded-3xl border space-y-3 ${cardClass}`}>
          <h2 className="font-extrabold text-sm">Registered Producers Leaderboard (Real DB)</h2>
          {(data.topFarmers || []).length === 0 ? (
            <p className="text-xs text-slate-400">No farmers registered yet.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {data.topFarmers.map((f: any) => (
                <div key={f.id} className="p-3 rounded-2xl border border-slate-800/40 flex items-center justify-between">
                  <div>
                    <div className="font-bold">{f.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {f.location} • {f.ordersCount} orders
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-bold text-emerald-400">₹{Number(f.sales).toLocaleString('en-IN')}</div>
                    <div className="text-[10px] text-slate-400">
                      {f.rating ? `★ ${f.rating}` : 'No reviews yet'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Live AGMARKNET vs Platform Selling Price */}
      <div className={`p-5 rounded-3xl border overflow-x-auto space-y-3 ${cardClass}`}>
        <h2 className="font-extrabold text-sm">Farmgate Selling Price vs Official AGMARKNET Modal Price</h2>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-700/40 text-slate-400 font-mono uppercase text-[10px]">
              <th className="py-2.5">Product</th>
              <th className="py-2.5">APMC Mandi Reference</th>
              <th className="py-2.5 text-center">Farmer Price</th>
              <th className="py-2.5 text-center">Mandi Modal</th>
              <th className="py-2.5 text-right">Spread</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/40 font-mono">
            {(data.mandiSpread || []).map((m: any, idx: number) => (
              <tr key={idx}>
                <td className="py-2.5 font-sans font-bold">{m.crop}</td>
                <td className="py-2.5 text-slate-400 font-sans">{m.mandiName}</td>
                <td className="py-2.5 text-center">₹{m.platformPrice}/{m.unit}</td>
                <td className="py-2.5 text-center">
                  {m.mandiModalKg != null ? `₹${m.mandiModalKg}/kg` : 'Unavailable'}
                </td>
                <td className="py-2.5 text-right">
                  {m.diffPct != null ? `${m.diffPct > 0 ? '+' : ''}${m.diffPct}%` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

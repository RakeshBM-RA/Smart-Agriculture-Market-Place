'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  IndianRupee,
  CreditCard,
  CheckCircle2,
  Layers,
  RefreshCw,
  Filter,
  Banknote,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { BankSettlementSettings } from '@/components/farmer/BankSettlementSettings';

export default function FarmerSalesPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [settlements, setSettlements] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [reconcilingId, setReconcilingId] = useState<number | null>(null);

  // Filters requested in Section 8
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [productFilter, setProductFilter] = useState('ALL');
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('ALL');
  const [settlementStatusFilter, setSettlementStatusFilter] = useState('ALL');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ordRes, setRes] = await Promise.all([
        fetch('/api/farmer/orders', { cache: 'no-store' }),
        fetch('/api/farmer/settlements', { cache: 'no-store' }),
      ]);
      if (ordRes.ok) {
        const oj = await ordRes.json();
        setOrders(Array.isArray(oj.data) ? oj.data : []);
      }
      if (setRes.ok) {
        const sj = await setRes.json();
        setSettlements(Array.isArray(sj.settlements) ? sj.settlements : []);
        setSummary(sj.summary || null);
      }
    } catch (err) {
      console.error('Error loading sales & settlements:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleConfirmDirectUpi = async (settlementId: number) => {
    setReconcilingId(settlementId);
    try {
      const res = await fetch('/api/farmer/settlements', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settlementId, action: 'CONFIRM_DIRECT_UPI' }),
      });
      if (res.ok) await loadAll();
    } finally {
      setReconcilingId(null);
    }
  };

  const uniqueProducts = useMemo(() => {
    const names = new Set<string>();
    for (const o of orders) {
      for (const it of o.items || []) {
        if (it.productName) names.add(it.productName);
      }
    }
    return ['ALL', ...Array.from(names).sort()];
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const created = o.createdAt ? String(o.createdAt).slice(0, 10) : '';
      if (dateFrom && created && created < dateFrom) return false;
      if (dateTo && created && created > dateTo) return false;
      if (orderStatusFilter !== 'ALL' && String(o.status || '').toUpperCase() !== orderStatusFilter) return false;
      if (paymentMethodFilter !== 'ALL' && String(o.paymentMethod || '').toUpperCase() !== paymentMethodFilter) return false;
      if (
        productFilter !== 'ALL' &&
        !(o.items || []).some((it: any) => it.productName === productFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [orders, dateFrom, dateTo, productFilter, orderStatusFilter, paymentMethodFilter]);

  const filteredSettlements = useMemo(() => {
    return settlements.filter((s) => {
      if (settlementStatusFilter !== 'ALL' && s.status !== settlementStatusFilter) return false;
      if (paymentMethodFilter !== 'ALL' && String(s.payoutMethod || '').toUpperCase() !== paymentMethodFilter) return false;
      return true;
    });
  }, [settlements, settlementStatusFilter, paymentMethodFilter]);

  // Real metrics computed strictly from MySQL records
  const totalGrossSales = filteredOrders
    .filter((o) => String(o.status).toLowerCase() !== 'cancelled')
    .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

  const completedOrders = filteredOrders.filter((o) => String(o.status).toLowerCase() === 'delivered');
  const completedSales = completedOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

  const pendingPaymentsTotal = filteredOrders
    .filter((o) => String(o.status).toLowerCase() !== 'cancelled' && String(o.paymentStatus).toUpperCase() !== 'PAID')
    .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

  const cropSalesList = useMemo(() => {
    const map: Record<string, { qty: number; revenue: number; unit: string }> = {};
    for (const o of filteredOrders) {
      if (String(o.status).toLowerCase() === 'cancelled') continue;
      for (const it of o.items || []) {
        const name = it.productName || 'Produce';
        if (!map[name]) map[name] = { qty: 0, revenue: 0, unit: it.unit || 'kg' };
        map[name].qty += Number(it.quantity) || 0;
        map[name].revenue += (Number(it.quantity) || 0) * (Number(it.price) || 0);
      }
    }
    return Object.entries(map).map(([crop, val]) => ({ crop, ...val }));
  }, [filteredOrders]);

  return (
    <div className="space-y-6 min-h-screen bg-gradient-to-br from-emerald-50/70 via-teal-50/30 to-amber-50/20 p-4 sm:p-6 lg:p-8 rounded-3xl border border-emerald-100/60 shadow-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-200/60 bg-white/80 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div>
          <span className="text-xs font-mono font-bold text-emerald-900 bg-emerald-100 px-3 py-1 rounded-full inline-flex items-center gap-1.5 border border-emerald-200">
            <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
            <span>Direct Bank Settlement • Zero Middlemen Commission</span>
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Sales, Earnings & Settlements
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Real database revenue, COD collections, settlement status, and verified farmer payout accounts.
          </p>
        </div>

        <Link
          href="/farmer/transactions"
          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold font-mono flex items-center gap-1.5 shadow-sm self-start sm:self-auto"
        >
          <Layers className="w-4 h-4" />
          <span>Blockchain Ledger</span>
        </Link>
      </div>

      {/* Shared Farmer Bank, IFSC & UPI QR Management Card */}
      <BankSettlementSettings />

      {/* Real KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
        <div className="p-4 rounded-2xl bg-white border border-emerald-200 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase font-mono block">Total Gross Revenue</span>
          <div className="text-xl sm:text-2xl font-black text-slate-900 font-mono mt-1">
            ₹{totalGrossSales.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-emerald-700 font-semibold block mt-1">Excludes cancelled</span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-emerald-200 shadow-xs">
          <span className="text-[10px] font-bold text-emerald-700 uppercase font-mono block">Completed Sales</span>
          <div className="text-xl sm:text-2xl font-black text-emerald-800 font-mono mt-1">
            ₹{completedSales.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-emerald-700 font-semibold block mt-1">
            {completedOrders.length} delivered
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-amber-200 shadow-xs">
          <span className="text-[10px] font-bold text-amber-700 uppercase font-mono block">Pending Payments</span>
          <div className="text-xl sm:text-2xl font-black text-amber-800 font-mono mt-1">
            ₹{pendingPaymentsTotal.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-amber-700 font-semibold block mt-1">Awaiting payment/POD</span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-orange-200 shadow-xs">
          <span className="text-[10px] font-bold text-orange-700 uppercase font-mono block">Pending COD Collections</span>
          <div className="text-xl sm:text-2xl font-black text-orange-800 font-mono mt-1">
            ₹{(summary?.pendingCodCollectionsTotal ?? 0).toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-orange-700 font-semibold block mt-1">Cash on Delivery</span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-teal-200 shadow-xs">
          <span className="text-[10px] font-bold text-teal-700 uppercase font-mono block">Completed Settlements</span>
          <div className="text-xl sm:text-2xl font-black text-teal-800 font-mono mt-1">
            ₹{(summary?.completedSettlementsTotal ?? 0).toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-teal-700 font-semibold block mt-1">
            Payable: ₹{(summary?.farmerPayablePendingTotal ?? 0).toLocaleString('en-IN')}
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-sky-200 shadow-xs">
          <span className="text-[10px] font-bold text-sky-700 uppercase font-mono block">Platform Fees</span>
          <div className="text-xl sm:text-2xl font-black text-sky-800 font-mono mt-1">₹0 (0%)</div>
          <span className="text-[10px] text-sky-700 font-semibold block mt-1">100% Farm-Gate Direct</span>
        </div>
      </div>

      {/* Filters */}
      <div className="p-4 rounded-2xl bg-white border border-emerald-200/70 shadow-xs space-y-3">
        <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
          <Filter className="w-4 h-4 text-emerald-600" />
          <span>Filter Sales, Invoices & Settlements</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="p-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
            title="From Date"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="p-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold"
            title="To Date"
          />
          <select
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            className="p-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
          >
            {uniqueProducts.map((p) => (
              <option key={p} value={p}>{p === 'ALL' ? 'All Products' : p}</option>
            ))}
          </select>
          <select
            value={orderStatusFilter}
            onChange={(e) => setOrderStatusFilter(e.target.value)}
            className="p-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
          >
            <option value="ALL">All Order Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="SHIPPED">Shipped</option>
            <option value="DELIVERED">Delivered</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <select
            value={paymentMethodFilter}
            onChange={(e) => setPaymentMethodFilter(e.target.value)}
            className="p-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
          >
            <option value="ALL">All Payment Methods</option>
            <option value="COD">COD</option>
            <option value="FARMER_DIRECT_UPI">Direct UPI</option>
            <option value="UPI">Razorpay UPI</option>
            <option value="CARD">Card</option>
            <option value="NET_BANKING">NetBanking</option>
          </select>
          <select
            value={settlementStatusFilter}
            onChange={(e) => setSettlementStatusFilter(e.target.value)}
            className="p-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
          >
            <option value="ALL">All Settlement Statuses</option>
            <option value="PENDING_COD_COLLECTION">Pending COD Collection</option>
            <option value="PENDING_DELIVERY">Pending Delivery</option>
            <option value="READY_FOR_SETTLEMENT">Ready for Settlement</option>
            <option value="SETTLED">Settled</option>
          </select>
        </div>
      </div>

      {/* Crop-Wise Revenue Breakdown */}
      <div className="rounded-3xl bg-white border border-emerald-200/80 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-emerald-600" />
            <h2 className="font-extrabold text-base text-slate-900">Crop-Wise Revenue Breakdown</h2>
          </div>
          <span className="text-xs text-slate-500 font-mono">MySQL Order Items</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
            Loading sales data...
          </div>
        ) : cropSalesList.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs">
            No crop sales match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-mono uppercase text-[10px] border-b border-slate-100">
                <tr>
                  <th className="py-3 px-5">Crop Name</th>
                  <th className="py-3 px-4">Quantity Sold</th>
                  <th className="py-3 px-4">Gross Revenue</th>
                  <th className="py-3 px-4">Avg Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cropSalesList.map((cs) => (
                  <tr key={cs.crop} className="hover:bg-emerald-50/40">
                    <td className="py-3.5 px-5 font-bold text-slate-900">{cs.crop}</td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-700">
                      {cs.qty.toLocaleString('en-IN')} {cs.unit}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-black text-emerald-800">
                      ₹{cs.revenue.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-600">
                      ₹{cs.qty > 0 ? (cs.revenue / cs.qty).toFixed(2) : 0}/{cs.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Settlement History & Order Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Settlements Ledger */}
        <div className="p-5 rounded-3xl bg-white border border-emerald-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Banknote className="w-5 h-5 text-teal-600" />
              <h2 className="font-extrabold text-base text-slate-900">Settlement History</h2>
            </div>
            <span className="text-[11px] font-mono text-slate-500">{filteredSettlements.length} record(s)</span>
          </div>

          {filteredSettlements.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">No settlement records yet.</div>
          ) : (
            <div className="space-y-3">
              {filteredSettlements.map((s) => (
                <div key={s.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-slate-900">Order #{s.orderNumber}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-mono font-bold">
                      {s.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Net Payout (₹0 commission): <strong className="text-slate-900">₹{s.netPayout}</strong></span>
                    <span className="font-mono">{s.payoutMethod}</span>
                  </div>
                  {s.payoutReference && (
                    <div className="text-[10px] font-mono text-slate-500">Ref/UTR: {s.payoutReference}</div>
                  )}
                  {s.paymentStatus === 'PENDING_VERIFICATION' && (
                    <button
                      type="button"
                      disabled={reconcilingId === s.id}
                      onClick={() => handleConfirmDirectUpi(s.id)}
                      className="mt-1 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{reconcilingId === s.id ? 'Confirming...' : 'Verify Direct UPI Receipt & Mark Paid'}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Order Invoices & Payment History */}
        <div className="p-5 rounded-3xl bg-white border border-emerald-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-emerald-600" />
              <h2 className="font-extrabold text-base text-slate-900">Verified Order Invoices & Payments</h2>
            </div>
            <span className="text-[11px] font-mono text-slate-500">{filteredOrders.length} invoice(s)</span>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">No order invoices recorded yet.</div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                      {String(ord.paymentStatus).toUpperCase() === 'PAID' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-600" />
                      )}
                    </div>
                    <div>
                      <span className="font-extrabold text-slate-900 block">
                        #{ord.orderNumber} • {ord.buyerName}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {ord.paymentMethod} • Payment: {ord.paymentStatus} • Order: {String(ord.status).toUpperCase()}
                      </span>
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <span className="text-base font-black text-slate-900 font-mono block">
                      ₹{Number(ord.totalAmount).toLocaleString('en-IN')}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {ord.createdAt ? new Date(ord.createdAt).toLocaleDateString('en-IN') : '-'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

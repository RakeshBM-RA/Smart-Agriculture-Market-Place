'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Boxes,
  AlertTriangle,
  ArrowUpRight,
  TrendingDown,
  Clock,
  CheckCircle2,
  Plus,
  Minus,
  Edit2,
  RefreshCw,
  Package,
  ArrowDownLeft,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';

export default function FarmerInventoryPage() {
  const { t: tt } = useTranslation();

  const [products, setProducts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadInventory() {
      try {
        const [prodRes, ordRes] = await Promise.all([
          fetch('/api/farmer/products?mine=true&includeUnavailable=true&limit=100').then((r) => (r.ok ? r.json() : null)),
          fetch('/api/farmer/orders').then((r) => (r.ok ? r.json() : null)),
        ]);
        if (prodRes?.data) setProducts(prodRes.data);
        if (ordRes?.data) setOrders(ordRes.data);
      } catch (err) {
        console.error('Failed to load inventory data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadInventory();
  }, []);

  const totalAvailableStock = products.reduce((acc, p) => acc + (Number(p.availableQty) || 0), 0);
  const totalSoldStock = products.reduce((acc, p) => acc + (Number(p.soldQty) || 0), 0);
  const totalReservedStock = products.reduce((acc, p) => acc + (Number(p.reservedQty) || 0), 0);
  const grandTotalStock = totalAvailableStock + totalSoldStock + totalReservedStock;

  const lowStockItems = products.filter((p) => (Number(p.availableQty) || 0) < 100);

  // Generate verified audit logs from real database orders and product additions
  const orderLogs = orders.flatMap((o) =>
    (o.items || []).map((item: any) => ({
      id: `ord-log-${o.id}-${item.id}`,
      crop: item.productName,
      change: `-${item.quantity} ${item.unit || 'kg'}`,
      isNegative: true,
      reason: `Buyer Order Fulfillment #${o.orderNumber || o.id}`,
      timestamp: o.createdAt ? new Date(o.createdAt).toLocaleDateString() : 'Recent Order',
    }))
  );

  return (
    <div className="space-y-6 min-h-screen bg-gradient-to-br from-emerald-50/70 via-teal-50/30 to-amber-50/20 p-4 sm:p-6 lg:p-8 rounded-3xl border border-emerald-100/60 shadow-xs">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-200/60 bg-white/80 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-emerald-900 bg-emerald-100 px-3 py-1 rounded-full flex items-center gap-1.5 border border-emerald-200">
              <Boxes className="w-3.5 h-3.5 text-emerald-600" />
              <span>Real-Time Warehouse & Farm Gate Inventory</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Smart Crop Inventory Management
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track available, reserved, and dispatched stock quantities with automated threshold alerts.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/farmer/products"
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-xs transition-colors flex items-center gap-1.5"
          >
            <Package className="w-4 h-4" />
            <span>Manage Listings</span>
          </Link>
        </div>
      </div>

      {/* Aggregate Stock Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white border border-emerald-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase font-mono block">
            Total Inventory
          </span>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 font-mono mt-1">
            {grandTotalStock.toLocaleString()} kg
          </div>
          <span className="text-[11px] text-slate-500 block mt-1">All managed produce</span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-emerald-200 shadow-xs">
          <span className="text-[11px] font-bold text-emerald-700 uppercase font-mono block">
            Available Stock
          </span>
          <div className="text-2xl sm:text-3xl font-black text-emerald-800 font-mono mt-1">
            {totalAvailableStock.toLocaleString()} kg
          </div>
          <span className="text-[11px] text-emerald-700 font-semibold block mt-1">
            Ready for dispatch
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-sky-200 shadow-xs">
          <span className="text-[11px] font-bold text-sky-700 uppercase font-mono block">
            Reserved / Transit
          </span>
          <div className="text-2xl sm:text-3xl font-black text-sky-800 font-mono mt-1">
            {totalReservedStock.toLocaleString()} kg
          </div>
          <span className="text-[11px] text-sky-700 font-semibold block mt-1">
            Allocated to active carts
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase font-mono block">
            Sold & Dispatched
          </span>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 font-mono mt-1">
            {totalSoldStock.toLocaleString()} kg
          </div>
          <span className="text-[11px] text-slate-500 font-semibold block mt-1">
            Fulfilled buyer orders
          </span>
        </div>
      </div>

      {/* Low-Stock Warning Alert */}
      {lowStockItems.length > 0 && (
        <div className="p-5 rounded-2xl bg-amber-50/90 border border-amber-300 text-amber-900 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-200/80 text-amber-900 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-700" />
            </div>
            <div>
              <div className="font-extrabold text-sm text-slate-900">
                Low Stock Warning: {lowStockItems.map((p) => p.name).join(', ')}
              </div>
              <p className="text-xs text-amber-800 mt-0.5">
                Current available quantity is below the 100 kg threshold. Update or harvest new batches to avoid stockouts.
              </p>
            </div>
          </div>
          <Link
            href="/farmer/products"
            className="px-4 py-2 bg-amber-800 hover:bg-amber-900 text-white rounded-xl text-xs font-bold shrink-0 shadow-xs transition-colors"
          >
            Replenish Stock
          </Link>
        </div>
      )}

      {/* Produce Stock Table */}
      <div className="rounded-3xl bg-white border border-emerald-200/80 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-extrabold text-base text-slate-900">Crop Stock Breakdown</h2>
          <span className="text-xs text-slate-500 font-mono">{products.length} Products Tracked</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-mono uppercase text-[10px] border-b border-slate-100">
              <tr>
                <th className="py-3 px-5">Produce</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Available</th>
                <th className="py-3 px-4">Quality Grade</th>
                <th className="py-3 px-4">Price / Unit</th>
                <th className="py-3 px-4">Harvest Freshness</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((p) => {
                const isLow = (Number(p.availableQty) || 0) < 100;
                return (
                  <tr key={p.id} className="hover:bg-emerald-50/40 transition-colors">
                    <td className="py-3.5 px-5 font-bold text-slate-900">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          className="w-9 h-9 rounded-lg object-cover"
                        />
                        <div>
                          <span>{p.name}</span>
                          <span className="text-[10px] text-slate-400 block font-normal font-mono">
                            {p.variety || 'Standard'}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-600">{p.category}</td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                      <span className={isLow ? 'text-amber-700' : 'text-emerald-800'}>
                        {Number(p.availableQty).toLocaleString()} {p.unit}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded font-bold font-mono text-[10px] bg-slate-100 text-slate-800">
                        Grade {p.qualityGrade || 'A'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                      ₹{p.price}/{p.unit}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">
                      {p.harvestDate || 'Recently Harvested'}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase font-mono ${
                          isLow
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {isLow ? 'Low Stock' : 'Optimal'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inventory Movement History (Audit Logs) */}
      <div className="p-6 rounded-3xl bg-white border border-emerald-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-emerald-600" />
            <h2 className="font-extrabold text-base text-slate-900">
              Inventory Movement & Dispatch Log
            </h2>
          </div>
          <span className="text-[11px] text-slate-500 font-mono">Verified Order Deductions</span>
        </div>

        {orderLogs.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs">
            No stock movement recorded yet. Stock movements are logged automatically upon buyer order placement.
          </div>
        ) : (
          <div className="space-y-3">
            {orderLogs.map((log) => (
              <div
                key={log.id}
                className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                    <ArrowDownLeft className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-extrabold text-slate-900 block">{log.crop}</span>
                    <span className="text-[11px] text-slate-500">{log.reason}</span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="font-black text-red-700 font-mono block">{log.change}</span>
                  <span className="text-[10px] text-slate-400 font-mono">{log.timestamp}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

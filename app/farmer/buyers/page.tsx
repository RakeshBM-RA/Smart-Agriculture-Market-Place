'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Users,
  CheckCircle2,
  Package,
  RefreshCw,
  AlertCircle,
  MapPin,
  ShoppingBag,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export default function FarmerBuyersPage() {
  const [buyers, setBuyers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    async function loadBuyers() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/farmer/buyers', { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Please sign in as a registered farmer to view your buyers.');
          setBuyers([]);
        } else {
          setBuyers(Array.isArray(json.buyers) ? json.buyers : []);
        }
      } catch {
        setError('Unable to load registered buyers right now.');
      } finally {
        setLoading(false);
      }
    }
    loadBuyers();
  }, []);

  return (
    <div className="space-y-6 min-h-screen bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/40 p-4 sm:p-6 lg:p-8 rounded-3xl border border-emerald-100/60 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-200/60 bg-white/80 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div>
          <span className="text-xs font-mono font-bold text-emerald-900 bg-emerald-100 px-3 py-1 rounded-full inline-flex items-center gap-1.5 border border-emerald-200">
            <Users className="w-3.5 h-3.5 text-emerald-600" />
            <span>Direct Buyer Relationships • {buyers.length} Buyer(s)</span>
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Registered Buyers & Purchase History
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Verified buyers who have ordered your farm produce, showing order status, payment status, and item quantities.
          </p>
        </div>

        <Link
          href="/farmer/orders"
          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-2 self-start sm:self-auto"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Manage Orders</span>
        </Link>
      </div>

      {error ? (
        <div className="p-8 text-center bg-amber-50 rounded-3xl border border-amber-200 space-y-3">
          <AlertCircle className="w-10 h-10 mx-auto text-amber-600" />
          <p className="text-xs font-bold text-amber-950">{error}</p>
        </div>
      ) : loading ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-emerald-200/50">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-600 mb-2" />
          <p className="text-xs text-slate-500">Loading real buyer order history...</p>
        </div>
      ) : buyers.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-emerald-200/50 space-y-2">
          <Users className="w-12 h-12 mx-auto text-slate-300" />
          <h3 className="font-extrabold text-sm text-slate-800">No buyers yet</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            As registered buyers purchase your produce, their verified profile summary and order line-items will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {buyers.map((b) => {
            const open = expandedId === b.buyerId;
            return (
              <div
                key={b.buyerId}
                className="rounded-3xl bg-white border border-emerald-200/80 shadow-xs overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(open ? null : b.buyerId)}
                  className="w-full p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left hover:bg-emerald-50/40 transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 font-black flex items-center justify-center text-base shrink-0">
                      {b.buyerName.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-base text-slate-900">{b.buyerName}</span>
                        {b.isVerified && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" /> Verified Buyer
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{b.location}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-6 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[10px] font-mono uppercase">Total Orders</span>
                      <span className="font-black text-slate-900 text-sm">{b.totalOrders}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] font-mono uppercase">Total Purchased</span>
                      <span className="font-black text-emerald-800 text-sm font-mono">₹{Number(b.totalSpent).toLocaleString('en-IN')}</span>
                    </div>
                    {open ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                  </div>
                </button>

                {open && (
                  <div className="px-5 pb-5 pt-2 border-t border-slate-100 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="text-[10px] font-mono uppercase text-slate-500 border-b border-slate-100">
                          <th className="py-2 pr-3">Order</th>
                          <th className="py-2 pr-3">Product</th>
                          <th className="py-2 pr-3">Qty</th>
                          <th className="py-2 pr-3">Amount</th>
                          <th className="py-2 pr-3">Payment</th>
                          <th className="py-2 pr-3">Order Status</th>
                          <th className="py-2">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {b.purchases.map((p: any, idx: number) => (
                          <tr key={`${p.orderId}-${p.productId}-${idx}`}>
                            <td className="py-2.5 pr-3 font-mono font-bold text-slate-800">{p.orderNumber}</td>
                            <td className="py-2.5 pr-3 font-semibold text-slate-900">{p.productName}</td>
                            <td className="py-2.5 pr-3 font-mono">{p.quantity} {p.unit}</td>
                            <td className="py-2.5 pr-3 font-mono font-bold text-emerald-800">₹{p.lineTotal}</td>
                            <td className="py-2.5 pr-3">
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
                                {p.paymentMethod} • {p.paymentStatus}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 font-bold text-slate-700">{p.orderStatus}</td>
                            <td className="py-2.5 font-mono text-slate-500">
                              {p.orderDate ? new Date(p.orderDate).toLocaleDateString('en-IN') : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ShoppingBag,
  CheckCircle2,
  XCircle,
  Clock,
  Truck,
  MessageSquare,
  MapPin,
  FileText,
  RefreshCw,
  Phone,
  Mail,
  IndianRupee,
  Package,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';

export default function FarmerOrdersPage() {
  const { t: tt } = useTranslation();

  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<string>('ALL');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/farmer/orders');
      if (res.ok) {
        const json = await res.json();
        if (json.data) setOrders(json.data);
      }
    } catch (err) {
      console.error('Error fetching orders:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleUpdateStatus = async (orderId: string, nextStatus: string) => {
    setUpdatingId(orderId);
    try {
      const res = await fetch('/api/farmer/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: orderId, status: nextStatus }),
      });
      if (res.ok) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
        );
      } else {
        alert('Failed to update order status.');
      }
    } catch (err) {
      console.error('Update status error:', err);
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (activeTab === 'ALL') return true;
    return o.status?.toUpperCase() === activeTab;
  });

  const getStatusBadge = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'pending':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'confirmed':
        return 'bg-sky-100 text-sky-800 border-sky-300';
      case 'shipped':
        return 'bg-purple-100 text-purple-800 border-purple-300';
      case 'delivered':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'cancelled':
        return 'bg-red-100 text-red-800 border-red-300';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-300';
    }
  };

  return (
    <div className="space-y-6 min-h-screen bg-gradient-to-br from-emerald-50/70 via-sky-50/30 to-slate-50 p-4 sm:p-6 lg:p-8 rounded-3xl border border-emerald-100/60 shadow-xs">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-200/60 bg-white/80 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-sky-900 bg-sky-100 px-3 py-1 rounded-full flex items-center gap-1.5 border border-sky-200">
              <ShoppingBag className="w-3.5 h-3.5 text-sky-600" />
              <span>Real MySQL Orders • Verified Buyer Purchases</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Buyer Order Management
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Review buyer details, dispatch produce batches, update order status, and track payments.
          </p>
        </div>

        <button
          onClick={fetchOrders}
          className="p-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-2 shadow-xs transition-colors"
        >
          <RefreshCw className="w-4 h-4 text-emerald-600" />
          <span>Refresh Orders</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        {['ALL', 'PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-xl font-bold font-mono transition-all shrink-0 ${
              activeTab === tab
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 bg-white rounded-3xl border border-emerald-200/50">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-600 mb-2" />
          <span className="text-xs font-medium">Fetching buyer orders from database...</span>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-emerald-200/50 space-y-2">
          <ShoppingBag className="w-12 h-12 mx-auto text-slate-300" />
          <h3 className="font-extrabold text-sm text-slate-800">No orders found</h3>
          <p className="text-xs text-slate-500">
            No buyer orders currently match status &quot;{activeTab}&quot;.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((ord) => (
            <div
              key={ord.id}
              className="p-6 rounded-3xl bg-white border border-emerald-200/80 shadow-xs space-y-4 hover:border-emerald-500 transition-all"
            >
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono font-bold text-xs bg-slate-100 text-slate-900 px-3 py-1 rounded-xl border border-slate-200">
                    Order #{ord.orderNumber}
                  </span>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-bold text-slate-900">{ord.buyerName}</span>
                    {ord.buyerPhone && (
                      <span className="text-slate-500 flex items-center gap-1 font-mono text-[11px]">
                        <Phone className="w-3 h-3 text-emerald-600" />
                        {ord.buyerPhone}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] font-mono font-bold uppercase px-3 py-1 rounded-full border ${getStatusBadge(
                      ord.status
                    )}`}
                  >
                    STATUS: {ord.status}
                  </span>
                  <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    PAYMENT: {ord.paymentStatus}
                  </span>
                </div>
              </div>

              {/* Items Table */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider font-mono">
                  Items Purchased:
                </span>
                <div className="divide-y divide-slate-100 bg-slate-50 rounded-2xl p-3 border border-slate-200/60">
                  {ord.items && ord.items.length > 0 ? (
                    ord.items.map((item: any) => (
                      <div
                        key={item.id}
                        className="py-2 flex items-center justify-between text-xs font-medium"
                      >
                        <div className="flex items-center gap-2.5">
                          {item.imageUrl && (
                            <img
                              src={item.imageUrl}
                              alt={item.productName}
                              className="w-8 h-8 rounded-lg object-cover"
                            />
                          )}
                          <div>
                            <span className="font-bold text-slate-900">{item.productName}</span>
                            <span className="text-[10px] text-slate-500 block font-mono">
                              Category: {item.category}
                            </span>
                          </div>
                        </div>

                        <div className="text-right font-mono">
                          <span className="font-bold text-slate-900">
                            {item.quantity} {item.unit} × ₹{item.price}
                          </span>
                          <span className="text-[11px] text-emerald-800 font-bold block">
                            ₹{(item.quantity * item.price).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="py-2 text-slate-500 text-xs">
                      Direct Farm Produce Batch (Total Amount: ₹{ord.totalAmount})
                    </div>
                  )}
                </div>
              </div>

              {/* Delivery Address & Actions */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-1 text-xs">
                <div className="space-y-1">
                  <span className="text-slate-400 block text-[10px] uppercase font-mono font-bold">
                    Delivery Address
                  </span>
                  <p className="text-slate-700 flex items-start gap-1.5 max-w-md">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      {ord.deliveryAddress?.addressLine || 'Direct Farm Address'},{' '}
                      {ord.deliveryAddress?.city || 'Bengaluru'}, {ord.deliveryAddress?.state || 'Karnataka'} -{' '}
                      {ord.deliveryAddress?.pincode || '560103'}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="text-base font-black text-slate-900 font-mono mr-2">
                    Total: ₹{ord.totalAmount.toLocaleString()}
                  </span>

                  {ord.status === 'pending' && (
                    <button
                      onClick={() => handleUpdateStatus(ord.id, 'confirmed')}
                      disabled={updatingId === ord.id}
                      className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold transition-all shadow-xs"
                    >
                      Confirm Order
                    </button>
                  )}

                  {ord.status === 'confirmed' && (
                    <button
                      onClick={() => handleUpdateStatus(ord.id, 'shipped')}
                      disabled={updatingId === ord.id}
                      className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold transition-all shadow-xs flex items-center gap-1.5"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Dispatch from Farm</span>
                    </button>
                  )}

                  {ord.status === 'shipped' && (
                    <button
                      onClick={() => handleUpdateStatus(ord.id, 'delivered')}
                      disabled={updatingId === ord.id}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-all shadow-xs flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark Delivered</span>
                    </button>
                  )}

                  {ord.status !== 'cancelled' && ord.status !== 'delivered' && (
                    <button
                      onClick={() => handleUpdateStatus(ord.id, 'cancelled')}
                      disabled={updatingId === ord.id}
                      className="px-3 py-1.5 rounded-xl bg-white border border-red-200 text-red-600 hover:bg-red-50 font-bold transition-all"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

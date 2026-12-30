'use client';

import React, { useState, useEffect } from 'react';
import {
  ShoppingBag,
  Search,
  CheckCircle2,
  Clock,
  Truck,
  AlertTriangle,
  Eye,
  X,
} from 'lucide-react';
import { adminFetch } from '@/lib/admin/clientFetch';
import { useAdminConsole } from '@/components/admin/SuperAdminShell';
import ConfirmModal from '@/components/admin/ConfirmModal';

export default function AdminOrdersPage() {
  const { isDark } = useAdminConsole();

  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    orderId: string;
    nextStatus: string;
  }>({ open: false, orderId: '', nextStatus: '' });
  const [updating, setUpdating] = useState(false);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const r = await adminFetch('/api/admin/orders');
      const d = await r.json();
      if (Array.isArray(d?.orders)) setOrders(d.orders);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const filteredOrders = orders.filter((o) => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      !q ||
      String(o.orderNumber).toLowerCase().includes(q) ||
      String(o.buyerName).toLowerCase().includes(q) ||
      (o.items || []).some((i: any) => String(i.farmerName).toLowerCase().includes(q));
    const matchStatus = statusFilter === 'ALL' || o.orderStatus === statusFilter;
    const matchPay = paymentFilter === 'ALL' || o.paymentStatus === paymentFilter;
    return matchSearch && matchStatus && matchPay;
  });

  const applyOrderStatus = async (orderId: string, orderStatus: string, reason?: string) => {
    const res = await adminFetch('/api/admin/orders', {
      method: 'PATCH',
      body: JSON.stringify({ orderId, orderStatus, reason }),
    });
    const d = await res.json();
    if (d?.success) {
      setNotice(`Order ${orderId} updated to ${orderStatus}.`);
      setTimeout(() => setNotice(null), 4000);
      await loadOrders();
      if (selectedOrder?.id === orderId) {
        setSelectedOrder((prev: any) => (prev ? { ...prev, orderStatus } : null));
      }
    }
  };

  const cardClass = isDark
    ? 'bg-[#0d192b] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs';
  const inputClass = isDark
    ? 'bg-slate-950 border-slate-800 text-white'
    : 'bg-white border-slate-200 text-slate-900';

  const statusBadge = (st: string) => {
    if (st === 'DELIVERED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400">
          <CheckCircle2 className="w-3 h-3" /> Delivered
        </span>
      );
    }
    if (st === 'SHIPPED' || st === 'OUT_FOR_DELIVERY') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-400">
          <Truck className="w-3 h-3" /> Shipped
        </span>
      );
    }
    if (st === 'CANCELLED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400">
          <AlertTriangle className="w-3 h-3" /> Cancelled
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400">
        <Clock className="w-3 h-3" /> {st}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-emerald-500" />
            <span>Order Oversight, Logistics &amp; Cancellations</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Track real buyer-to-farmer orders, override fulfillment status with audit logging, and inspect delivery disputes.
          </p>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-semibold">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search order #, buyer, or farmer..."
            className={`w-full pl-10 pr-3 py-2.5 rounded-xl border text-xs ${inputClass}`}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={`p-2.5 rounded-xl border text-xs ${inputClass}`}
        >
          <option value="ALL">All Order Statuses ({orders.length})</option>
          <option value="ORDER_PLACED">Order Placed</option>
          <option value="ORDER_CONFIRMED">Confirmed</option>
          <option value="PACKED">Packed</option>
          <option value="SHIPPED">Shipped</option>
          <option value="DELIVERED">Delivered</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className={`p-2.5 rounded-xl border text-xs ${inputClass}`}
        >
          <option value="ALL">All Payment Statuses</option>
          <option value="PAID">Paid</option>
          <option value="PENDING_COD">Pending COD</option>
          <option value="PENDING">Pending</option>
          <option value="REFUNDED">Refunded</option>
        </select>
      </div>

      <div className={`p-5 rounded-3xl border overflow-x-auto ${cardClass}`}>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-700/40 text-slate-400 font-mono uppercase text-[10px]">
              <th className="py-3">Order #</th>
              <th className="py-3">Buyer</th>
              <th className="py-3">Items / Farmers</th>
              <th className="py-3 text-center">Total / Payment</th>
              <th className="py-3 text-center">Status</th>
              <th className="py-3 text-right">Admin Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/40">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  Loading orders from MySQL...
                </td>
              </tr>
            ) : filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  No orders found in database.
                </td>
              </tr>
            ) : (
              filteredOrders.map((o) => (
                <tr key={o.id} className="hover:bg-emerald-500/5">
                  <td className="py-3 pr-3 font-mono font-bold">
                    <div>{o.orderNumber}</div>
                    <div className="text-[10px] text-slate-400">
                      {o.createdAt ? new Date(o.createdAt).toLocaleDateString('en-IN') : ''}
                    </div>
                  </td>
                  <td className="py-3 pr-3">
                    <div className="font-bold">{o.buyerName}</div>
                    <div className="text-[11px] text-slate-400 font-mono">{o.buyerPhone}</div>
                  </td>
                  <td className="py-3 pr-3">
                    {(o.items || []).map((it: any, idx: number) => (
                      <div key={idx} className="text-[11px]">
                        <strong>{it.productName}</strong> ({it.quantity} {it.unit}) • {it.farmerName}
                      </div>
                    ))}
                  </td>
                  <td className="py-3 pr-3 text-center font-mono">
                    <div className="font-bold">₹{Number(o.totalAmount).toLocaleString('en-IN')}</div>
                    <div className="text-[10px] text-emerald-400">
                      {o.paymentMethod} • {o.paymentStatus}
                    </div>
                  </td>
                  <td className="py-3 pr-3 text-center">{statusBadge(o.orderStatus)}</td>
                  <td className="py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <select
                        value={o.orderStatus}
                        onChange={(e) => {
                          const next = e.target.value;
                          if (next === 'CANCELLED') {
                            setConfirmState({ open: true, orderId: o.id, nextStatus: next });
                          } else {
                            applyOrderStatus(o.id, next);
                          }
                        }}
                        className={`p-1.5 rounded-lg border text-[11px] font-mono ${inputClass}`}
                      >
                        <option value="ORDER_PLACED">ORDER_PLACED</option>
                        <option value="ORDER_CONFIRMED">ORDER_CONFIRMED</option>
                        <option value="PACKED">PACKED</option>
                        <option value="SHIPPED">SHIPPED</option>
                        <option value="DELIVERED">DELIVERED</option>
                        <option value="CANCELLED">CANCELLED</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(o)}
                        className="p-1.5 rounded-lg bg-slate-800/70 hover:bg-emerald-500/20 text-emerald-400"
                        title="View details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Order Details Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-[#0d192b] border border-slate-700 text-white p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-black text-base">{selectedOrder.orderNumber}</h3>
                <p className="text-[11px] font-mono text-emerald-400">
                  {selectedOrder.invoiceNumber} • {selectedOrder.paymentMethod} ({selectedOrder.paymentStatus})
                </p>
              </div>
              <button type="button" onClick={() => setSelectedOrder(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs space-y-2">
              <div>
                <strong>Buyer:</strong> {selectedOrder.buyerName} ({selectedOrder.buyerPhone})
              </div>
              <div>
                <strong>Delivery Address:</strong>{' '}
                {[
                  selectedOrder.deliveryAddress?.addressLine,
                  selectedOrder.deliveryAddress?.villageOrCity,
                  selectedOrder.deliveryAddress?.district,
                  selectedOrder.deliveryAddress?.state,
                  selectedOrder.deliveryAddress?.pincode,
                ]
                  .filter(Boolean)
                  .join(', ') || 'Not specified'}
              </div>
              <div className="pt-2 border-t border-slate-800 space-y-1">
                <strong>Items:</strong>
                {(selectedOrder.items || []).map((it: any, i: number) => (
                  <div key={i} className="flex justify-between">
                    <span>
                      {it.productName} ({it.quantity} {it.unit}) from {it.farmerName}
                    </span>
                    <span className="font-mono">₹{it.totalPrice}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmState.open}
        title={`Cancel order ${confirmState.orderId}?`}
        description="This marks the order CANCELLED in MySQL and logs an administrative audit trail entry."
        confirmLabel="Confirm Cancellation"
        requireReason
        loading={updating}
        onCancel={() => setConfirmState({ open: false, orderId: '', nextStatus: '' })}
        onConfirm={async (reason) => {
          setUpdating(true);
          try {
            await applyOrderStatus(confirmState.orderId, confirmState.nextStatus, reason);
          } finally {
            setUpdating(false);
            setConfirmState({ open: false, orderId: '', nextStatus: '' });
          }
        }}
      />
    </div>
  );
}

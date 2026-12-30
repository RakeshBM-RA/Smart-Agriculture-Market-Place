'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Package,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  Truck,
  RotateCcw,
  FileText,
  ChevronRight,
  ArrowRight,
  Search,
  MapPin,
  CreditCard,
  User,
  ShieldCheck,
  Eye,
  Filter,
  Layers,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { OrderStatus, Order } from '@/lib/types/marketplace';

export default function BuyerOrdersPage() {
  const { orders, products, updateOrderStatus, addToCart, user, authLoaded } = useMarketplace();
  const { t: tt } = useTranslation();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<string>('All');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  // Status mapping to Master Prompt Section 15 specifications:
  // - Pending: amber
  // - Confirmed: blue
  // - Processing: purple
  // - Dispatched: cyan
  // - Delivered: green
  // - Cancelled: red
  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'ORDER_PLACED':
        return {
          label: 'Pending',
          badgeClass: 'bg-amber-50 text-amber-800 border-amber-300 ring-amber-500/20',
          dotClass: 'bg-amber-500',
        };
      case 'ORDER_CONFIRMED':
        return {
          label: 'Confirmed',
          badgeClass: 'bg-blue-50 text-blue-800 border-blue-300 ring-blue-500/20',
          dotClass: 'bg-blue-500',
        };
      case 'PACKED':
      case 'PROCESSING' as any:
        return {
          label: 'Processing',
          badgeClass: 'bg-purple-50 text-purple-800 border-purple-300 ring-purple-500/20',
          dotClass: 'bg-purple-500',
        };
      case 'PICKED_UP':
      case 'SHIPPED':
      case 'OUT_FOR_DELIVERY':
        return {
          label: 'Dispatched',
          badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-300 ring-cyan-500/20',
          dotClass: 'bg-cyan-500',
        };
      case 'DELIVERED':
        return {
          label: 'Delivered',
          badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300 ring-emerald-500/20',
          dotClass: 'bg-emerald-500',
        };
      case 'CANCELLED':
      default:
        return {
          label: 'Cancelled',
          badgeClass: 'bg-rose-50 text-rose-800 border-rose-300 ring-rose-500/20',
          dotClass: 'bg-rose-500',
        };
    }
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      // Tab filter
      if (activeTab === 'Pending' && o.orderStatus !== 'ORDER_PLACED') return false;
      if (activeTab === 'Confirmed' && o.orderStatus !== 'ORDER_CONFIRMED') return false;
      if (activeTab === 'Processing' && o.orderStatus !== 'PACKED' && (o.orderStatus as any) !== 'PROCESSING') return false;
      if (
        activeTab === 'Dispatched' &&
        o.orderStatus !== 'PICKED_UP' &&
        o.orderStatus !== 'SHIPPED' &&
        o.orderStatus !== 'OUT_FOR_DELIVERY'
      )
        return false;
      if (activeTab === 'Delivered' && o.orderStatus !== 'DELIVERED') return false;
      if (activeTab === 'Cancelled' && o.orderStatus !== 'CANCELLED') return false;

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesId = o.orderNumber.toLowerCase().includes(q) || o.id.toLowerCase().includes(q);
        const matchesBuyer = (o.buyerName || '').toLowerCase().includes(q);
        const matchesProduct = o.items.some((i) => i.productName.toLowerCase().includes(q));
        if (!matchesId && !matchesBuyer && !matchesProduct) return false;
      }

      return true;
    });
  }, [orders, activeTab, searchQuery]);

  const handleCancelOrder = (orderId: string) => {
    if (confirm(tt('farmerOrders.removeConfirm', { name: orderId }))) {
      updateOrderStatus(orderId, 'CANCELLED');
    }
  };

  const handleReorder = (order: Order) => {
    let addedCount = 0;
    order.items.forEach((item) => {
      const liveProd = products.find((p) => p.id === String(item.productId));
      if (liveProd && liveProd.isAvailable !== false && liveProd.availableQty > 0) {
        addToCart(liveProd, Math.min(liveProd.availableQty, item.quantity));
        addedCount++;
      }
    });
    if (addedCount > 0) {
      alert(`Added ${addedCount} available item(s) to your cart.`);
    } else {
      alert('None of the items in this order are currently available in stock.');
    }
  };

  if (authLoaded && !user) {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-4">
        <Package className="w-10 h-10 text-emerald-600 mx-auto" />
        <h2 className="text-xl font-black text-slate-900">Sign In to View Your Orders</h2>
        <p className="text-xs text-slate-500">
          Your order history, tax invoices, and delivery tracking are private to your buyer account.
        </p>
        <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300 min-h-screen -m-4 sm:-m-8 p-4 sm:p-8 bg-gradient-to-b from-teal-50/40 via-emerald-50/20 to-slate-50">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-teal-200/60">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-teal-100 border border-teal-300 text-teal-800 text-xs font-mono font-bold tracking-wider">
              BUYER PURCHASE DISPATCH LEDGER
            </span>
            <span className="text-xs text-slate-500 font-semibold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Verified Farm Receipts
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Buyer Purchase History
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            View completed and in-transit produce purchases, digital APMC tax invoices, and live farm courier tracking
          </p>
        </div>

        {/* Search & Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/buyer/transactions"
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Blockchain Ledger</span>
          </Link>

          <Link
            href="/verify-transaction"
            className="px-3 py-2 rounded-xl bg-white border border-teal-200 hover:bg-teal-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Verify Ledger</span>
          </Link>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by crop, order ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-white border border-teal-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 shadow-xs"
            />
          </div>
          <div className="px-3 py-2 rounded-xl bg-white border border-teal-200 text-xs font-mono font-bold text-teal-800 shadow-xs whitespace-nowrap">
            {filteredOrders.length} Orders
          </div>
        </div>
      </div>

      {/* Filter Tabs (Master Prompt Section 15 Colors) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs scrollbar-none">
        {[
          { key: 'All', label: 'All Orders', count: orders.length, color: 'slate' },
          {
            key: 'Pending',
            label: 'Pending',
            count: orders.filter((o) => o.orderStatus === 'ORDER_PLACED').length,
            color: 'amber',
          },
          {
            key: 'Confirmed',
            label: 'Confirmed',
            count: orders.filter((o) => o.orderStatus === 'ORDER_CONFIRMED').length,
            color: 'blue',
          },
          {
            key: 'Processing',
            label: 'Processing',
            count: orders.filter((o) => o.orderStatus === 'PACKED' || (o.orderStatus as any) === 'PROCESSING').length,
            color: 'purple',
          },
          {
            key: 'Dispatched',
            label: 'Dispatched',
            count: orders.filter(
              (o) =>
                o.orderStatus === 'PICKED_UP' ||
                o.orderStatus === 'SHIPPED' ||
                o.orderStatus === 'OUT_FOR_DELIVERY'
            ).length,
            color: 'cyan',
          },
          {
            key: 'Delivered',
            label: 'Delivered',
            count: orders.filter((o) => o.orderStatus === 'DELIVERED').length,
            color: 'emerald',
          },
          {
            key: 'Cancelled',
            label: 'Cancelled',
            count: orders.filter((o) => o.orderStatus === 'CANCELLED').length,
            color: 'rose',
          },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2 rounded-2xl font-bold transition-all shrink-0 flex items-center gap-2 ${
              activeTab === tab.key
                ? 'bg-teal-700 text-white shadow-md shadow-teal-700/20'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-teal-50/50'
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                activeTab === tab.key ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Orders List */}
      {filteredOrders.length > 0 ? (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const statusInfo = getStatusBadge(order.orderStatus);
            const isProcessing =
              order.orderStatus === 'ORDER_PLACED' ||
              order.orderStatus === 'ORDER_CONFIRMED' ||
              order.orderStatus === 'PACKED';

            return (
              <div
                key={order.id}
                className="p-5 sm:p-6 rounded-3xl bg-white border border-teal-100 shadow-sm hover:shadow-md hover:border-teal-400 transition-all space-y-4"
              >
                {/* Order Top Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono font-bold text-xs text-teal-900 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-xl">
                      #{order.orderNumber}
                    </span>
                    <span className="text-xs text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {new Date(order.createdAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs text-slate-600 font-medium flex items-center gap-1">
                      <User className="w-3 h-3 text-slate-400" />
                      {order.buyerName || user?.name || 'Verified Buyer'}
                    </span>
                  </div>

                  {/* Status Badge */}
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-mono font-bold px-3 py-1 rounded-full border ring-1 flex items-center gap-2 ${statusInfo.badgeClass}`}
                    >
                      <span className={`w-2 h-2 rounded-full ${statusInfo.dotClass}`} />
                      <span>{statusInfo.label}</span>
                    </span>
                  </div>
                </div>

                {/* Items Purchased Breakdown */}
                <div className="space-y-3">
                  {order.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50/70 border border-slate-100 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-14 h-14 rounded-xl overflow-hidden bg-white border border-slate-200 shrink-0 shadow-xs">
                          <img
                            src={item.productImage || 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=400&q=80'}
                            alt={item.productName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-slate-900">{item.productName}</h4>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Cultivated by <span className="font-semibold text-emerald-800">{item.farmerName}</span>
                          </p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-mono font-semibold text-[10px]">
                              Qty: {item.quantity} {item.unit}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              @ ₹{item.unitPrice}/{item.unit}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right sm:self-center">
                        <span className="text-[10px] text-slate-400 uppercase font-mono block">Item Subtotal</span>
                        <span className="font-mono font-extrabold text-slate-900 text-sm">
                          ₹{item.totalPrice.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Delivery Location & Logistics Info */}
                <div className="p-3.5 rounded-2xl bg-teal-50/50 border border-teal-100/80 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2 text-slate-700">
                    <MapPin className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-teal-950">Delivery Address: </span>
                      <span>
                        {order.deliveryAddress
                          ? `${order.deliveryAddress.addressLine}, ${order.deliveryAddress.villageOrCity}, ${order.deliveryAddress.district}, ${order.deliveryAddress.state} - ${order.deliveryAddress.pincode}`
                          : 'Bengaluru Urban, Karnataka - 560103'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 text-slate-600 font-mono text-[11px]">
                    <span className="flex items-center gap-1">
                      <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                      {order.paymentStatus === 'PAID' ? 'UPI / Online Paid' : 'Pending Payment'}
                    </span>
                    <span>•</span>
                    <span className="text-teal-800 font-semibold">
                      {order.courierPartner || 'AgroLogistics Cold Chain'}
                    </span>
                  </div>
                </div>

                {/* Footer Action Bar */}
                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] text-slate-400 uppercase font-mono block">Total Paid (Inclusive GST)</span>
                    <div className="text-lg font-black text-slate-900 font-mono">
                      ₹{order.totalAmount.toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setSelectedOrder(order)}
                      className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5 text-slate-500" />
                      <span>Details</span>
                    </button>

                    <Link
                      href={`/buyer/orders/${order.id}/track`}
                      className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Track Transit</span>
                    </Link>

                    <Link
                      href={`/buyer/orders/${order.id}/invoice`}
                      className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Invoice</span>
                    </Link>

                    <button
                      onClick={() => handleReorder(order)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Re-order</span>
                    </button>

                    {isProcessing && (
                      <button
                        onClick={() => handleCancelOrder(order.id)}
                        className="px-3.5 py-2 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-bold transition-colors"
                      >
                        Cancel Order
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-12 text-center bg-white rounded-3xl border border-teal-100 shadow-sm space-y-4">
          <div className="w-16 h-16 rounded-full bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
            <Package className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-slate-900">
              No orders found for &quot;{activeTab}&quot;
            </h3>
            <p className="text-xs text-slate-500">
              There are no matching purchase records in this filter category.
            </p>
          </div>
          <Link
            href="/buyer"
            className="inline-block px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow-sm transition-colors"
          >
            Explore Fresh Harvests
          </Link>
        </div>
      )}

      {/* Order Details Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">Order #{selectedOrder.orderNumber}</h3>
                <span className="text-xs text-slate-400 font-mono">Invoice: {selectedOrder.invoiceNumber}</span>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Order Status:</span>
                <span className="font-bold text-teal-800">{selectedOrder.orderStatus}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Placed On:</span>
                <span className="font-medium text-slate-800">
                  {new Date(selectedOrder.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Courier Partner:</span>
                <span className="font-medium text-slate-800">{selectedOrder.courierPartner}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Subtotal:</span>
                <span className="font-mono font-bold text-slate-800">₹{selectedOrder.subtotal}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Delivery Fee:</span>
                <span className="font-mono font-bold text-slate-800">₹{selectedOrder.deliveryFee}</span>
              </div>
              <div className="flex justify-between py-1 text-sm font-bold pt-2">
                <span className="text-slate-900">Total Charged:</span>
                <span className="font-mono text-emerald-800">₹{selectedOrder.totalAmount}</span>
              </div>
            </div>

            <div className="pt-2 flex gap-2">
              <Link
                href={`/buyer/orders/${selectedOrder.id}/track`}
                className="flex-1 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold text-center"
              >
                Open Full Tracking
              </Link>
              <button
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

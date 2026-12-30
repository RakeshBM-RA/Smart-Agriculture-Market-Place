'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  CheckCircle2,
  Package,
  Calendar,
  CreditCard,
  Truck,
  ArrowRight,
  FileText,
  ShoppingBag,
  Sparkles,
  Layers,
  ExternalLink,
  Copy,
  Check,
  ShieldCheck,
  FileCheck,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';

export default function OrderConfirmationPage() {
  const params = useParams();
  const orderId = params?.id as string;

  const { orders } = useMarketplace();
  const order = orders.find((o) => o.id === orderId);

  const [copiedHash, setCopiedHash] = useState(false);

  if (!order) {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-4">
        <h2 className="text-xl font-black text-slate-900">Order Confirmation Not Found</h2>
        <p className="text-xs text-slate-500">Please sign in or view your order history.</p>
        <Link href="/buyer/orders" className="inline-block px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">
          View My Orders
        </Link>
      </div>
    );
  }

  const txRef = order.transactionReference || 'Pending recording';
  const txHash = order.blockchainTxHash || '';
  const blockNumber = order.blockNumber || 0;

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  return (
    <div className="max-w-3xl mx-auto py-8 space-y-6 animate-in fade-in zoom-in-98 duration-200">
      {/* Success Hero Header */}
      <div className="text-center space-y-3">
        <div className="w-20 h-20 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-xl shadow-emerald-500/10">
          <CheckCircle2 className="w-12 h-12 stroke-[2.5]" />
        </div>
        <div>
          <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
            ORDER ID: {order.orderNumber}
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-2">
            Order Confirmed & Logged!
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mt-1">
            Thank you for ordering fresh harvest! Your purchase has been cryptographically recorded on the immutable ledger with zero middleman markups.
          </p>
        </div>
      </div>

      {/* Order Card Overview */}
      <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
            <span className="text-slate-400 block text-[10px] uppercase font-mono">
              {order.paymentMethod === 'COD' ? 'Amount to Pay' : 'Amount Paid'}
            </span>
            <span className="text-base font-black text-slate-900 font-mono">₹{order.totalAmount}</span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
            <span className="text-slate-400 block text-[10px] uppercase font-mono">Payment</span>
            <span className={`font-bold flex items-center gap-1 mt-0.5 ${order.paymentMethod === 'COD' ? 'text-amber-700' : 'text-emerald-700'}`}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{order.paymentStatus} ({order.paymentMethod})</span>
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
            <span className="text-slate-400 block text-[10px] uppercase font-mono">Estimated Arrival</span>
            <span className="font-bold text-slate-800 block mt-0.5">{order.deliveryMethod.estimateDays}</span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
            <span className="text-slate-400 block text-[10px] uppercase font-mono">Logistics</span>
            <span className="font-bold text-slate-800 truncate block mt-0.5">{order.courierPartner || 'AgroLogistics Direct'}</span>
          </div>
        </div>

        {/* Blockchain Transaction Verification Card */}
        <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-50/70 via-teal-50/40 to-slate-50 border border-emerald-200/90 shadow-xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-emerald-200/60">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-700" />
              <h3 className="font-extrabold text-xs text-emerald-950 uppercase font-mono tracking-wide">
                Blockchain Verification & Audit Record
              </h3>
            </div>
            <span className="text-[10px] font-mono font-bold bg-emerald-100 text-emerald-900 px-2.5 py-0.5 rounded-full border border-emerald-300">
              Polygon Amoy PoS
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-[10px] font-mono uppercase text-slate-400 block">Transaction Reference</span>
              <span className="font-mono font-bold text-slate-800 select-all">{txRef}</span>
            </div>

            <div>
              <span className="text-[10px] font-mono uppercase text-slate-400 block">Block Height</span>
              <span className="font-mono font-bold text-emerald-800">#{blockNumber}</span>
            </div>

            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-mono uppercase text-slate-400 block">On-Chain Transaction Hash</span>
                <button
                  onClick={() => copyToClipboard(txHash)}
                  className="text-[11px] text-emerald-700 hover:text-emerald-900 flex items-center gap-1 font-bold"
                >
                  {copiedHash ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedHash ? 'Copied' : 'Copy Hash'}</span>
                </button>
              </div>
              <div className="font-mono text-[11px] text-slate-700 truncate bg-white/90 p-2.5 rounded-xl border border-slate-200 flex items-center justify-between">
                <span className="truncate">{txHash}</span>
                <a
                  href={`https://amoy.polygonscan.com/tx/${txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-700 hover:text-emerald-900 shrink-0 ml-2"
                  title="View on PolygonScan"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Cryptographic consensus verified • Zero PII leaked</span>
            </div>
            <Link
              href={`/verify-transaction?txRef=${encodeURIComponent(txRef)}`}
              className="text-xs font-bold text-emerald-700 hover:text-emerald-900 hover:underline flex items-center gap-1"
            >
              <span>Public Verification Certificate</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Products list */}
        <div className="pt-2 space-y-2">
          <h3 className="text-xs font-bold text-slate-900 uppercase font-mono">Harvest Ordered</h3>
          <div className="divide-y divide-slate-100">
            {order.items.map((item, idx) => (
              <div key={idx} className="py-3 flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.productImage} alt={item.productName} className="w-full h-full object-cover" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-slate-900">{item.productName}</h4>
                    <p className="text-[11px] text-slate-500">
                      Farmer: <span className="font-semibold text-slate-700">{item.farmerName}</span> • {item.quantity} {item.unit}
                    </p>
                  </div>
                </div>
                <span className="font-mono font-bold text-slate-900">₹{item.totalPrice}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Destination address */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 space-y-1">
          <div className="font-bold text-slate-900 flex items-center gap-1.5">
            <Truck className="w-4 h-4 text-emerald-600" />
            <span>Shipping Destination</span>
          </div>
          <p>{order.deliveryAddress.fullName} • {order.deliveryAddress.phone}</p>
          <p>{order.deliveryAddress.addressLine}, {order.deliveryAddress.villageOrCity}, {order.deliveryAddress.district}, {order.deliveryAddress.state} - {order.deliveryAddress.pincode}</p>
        </div>
      </div>

      {/* Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <Link
          href={`/verify-transaction?txRef=${encodeURIComponent(txRef)}`}
          className="py-3.5 px-4 rounded-2xl bg-white border-2 border-emerald-600 hover:bg-emerald-50 text-emerald-800 font-extrabold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors"
        >
          <FileCheck className="w-4 h-4 text-emerald-600" />
          <span>Verify Blockchain</span>
        </Link>

        <Link
          href={`/buyer/orders/${order.id}/track`}
          className="py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 transition-all hover:scale-[1.01]"
        >
          <Truck className="w-4 h-4" />
          <span>Track Order</span>
        </Link>

        <Link
          href={`/buyer/orders/${order.id}/invoice`}
          className="py-3.5 px-4 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 font-extrabold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors"
        >
          <FileText className="w-4 h-4 text-emerald-600" />
          <span>View Invoice</span>
        </Link>

        <Link
          href="/buyer"
          className="py-3.5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Continue Shopping</span>
        </Link>
      </div>
    </div>
  );
}

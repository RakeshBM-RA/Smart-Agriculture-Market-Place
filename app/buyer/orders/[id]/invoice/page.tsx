'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Printer,
  Share2,
  Download,
  ChevronLeft,
  Sprout,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';

export default function DigitalInvoicePage() {
  const params = useParams();
  const orderId = params?.id as string;

  const { orders } = useMarketplace();
  const order = orders.find((o) => o.id === orderId);

  if (!order) {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-4">
        <h2 className="text-xl font-black text-slate-900">Invoice Not Found</h2>
        <p className="text-xs text-slate-500">Please sign in with the buyer account that placed this order.</p>
        <Link href="/buyer/orders" className="inline-block px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">
          Back to My Orders
        </Link>
      </div>
    );
  }

  const handlePrint = () => {
    window.print();
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: `AgriMarket Invoice ${order.invoiceNumber}`,
        text: `Tax Invoice for Order ${order.orderNumber} (₹${order.totalAmount})`,
        url: window.location.href,
      });
    } else {
      navigator.clipboard.writeText(window.location.href);
      alert('Invoice URL copied to clipboard!');
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between print:hidden">
        <Link
          href={`/buyer/orders/${order.id}/track`}
          className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-emerald-700"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to Tracking</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            onClick={handleShare}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>

          <button
            onClick={handlePrint}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {/* Printable Invoice Sheet */}
      <div className="p-8 sm:p-10 rounded-3xl bg-white border border-slate-200 shadow-md space-y-6 print:border-0 print:shadow-none print:p-0">
        {/* Invoice Header */}
        <div className="flex items-start justify-between pb-6 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold">
              <Sprout className="w-7 h-7 stroke-[2.5]" />
            </div>
            <div>
              <div className="font-black text-lg text-slate-900 leading-tight">
                SMART AGRI MARKETPLACE
              </div>
              <p className="text-[11px] text-slate-500 font-mono">
                Direct Producer Settlement Platform
              </p>
              <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                GSTIN: 29AABCS1429B1Z8 • FSSAI Lic: 11224334000189
              </p>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[10px] font-mono font-bold uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
              TAX INVOICE
            </span>
            <div className="text-sm font-black text-slate-900 font-mono mt-1">
              {order.invoiceNumber}
            </div>
            <div className="text-[11px] text-slate-500">
              Date:{' '}
              {new Date(order.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </div>
          </div>
        </div>

        {/* Buyer & Farmer Parties */}
        <div className="grid grid-cols-2 gap-6 text-xs">
          <div className="space-y-1">
            <span className="text-[10px] font-mono uppercase font-bold text-slate-400">
              Billed & Delivered To
            </span>
            <div className="font-extrabold text-slate-900 text-sm">{order.deliveryAddress.fullName}</div>
            <p className="text-slate-600 leading-relaxed">
              {order.deliveryAddress.addressLine}, {order.deliveryAddress.villageOrCity},{' '}
              {order.deliveryAddress.district}, {order.deliveryAddress.state} - {order.deliveryAddress.pincode}
            </p>
            <p className="font-mono text-slate-500">Phone: {order.deliveryAddress.phone}</p>
          </div>

          <div className="space-y-1 text-right">
            <span className="text-[10px] font-mono uppercase font-bold text-slate-400">
              Producer & Dispatch Origin
            </span>
            <div className="font-extrabold text-slate-900 text-sm">
              {order.items[0]?.farmerName || 'Verified Regional Producers'}
            </div>
            <p className="text-slate-600">
              Consolidated via Mandya / Nashik APMC Hubs
            </p>
            <div className="text-emerald-700 font-bold flex items-center justify-end gap-1 text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Direct Farm Producer Gate</span>
            </div>
          </div>
        </div>

        {/* Itemized Table */}
        <div className="space-y-2">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-400 font-mono uppercase text-[10px]">
                <th className="py-2">Item Description</th>
                <th className="py-2 text-center">Unit</th>
                <th className="py-2 text-center">Qty</th>
                <th className="py-2 text-right">Rate</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {order.items.map((item, idx) => (
                <tr key={idx} className="py-2">
                  <td className="py-2.5">
                    <div className="font-bold text-slate-900">{item.productName}</div>
                    <div className="text-[10px] text-slate-400">HSN: 0702 / 1006 • Grade A+</div>
                  </td>
                  <td className="py-2.5 text-center text-slate-600 uppercase font-mono text-[11px]">
                    {item.unit}
                  </td>
                  <td className="py-2.5 text-center font-bold text-slate-900 font-mono">
                    {item.quantity}
                  </td>
                  <td className="py-2.5 text-right font-mono text-slate-700">₹{item.unitPrice}</td>
                  <td className="py-2.5 text-right font-mono font-bold text-slate-900">
                    ₹{item.totalPrice}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals Breakdown */}
        <div className="pt-4 border-t border-slate-200 flex justify-end">
          <div className="w-64 space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono font-bold">₹{order.subtotal}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Delivery Fee ({order.deliveryMethod.title})</span>
              <span className="font-mono font-bold">₹{order.deliveryFee}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Direct Farmer Subsidy / Promo</span>
                <span className="font-mono font-bold">-₹{order.discount}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-500">
              <span>GST / Mandi Taxes (0%)</span>
              <span className="font-mono">₹0.00</span>
            </div>
            <div className="pt-2 border-t border-slate-200 flex justify-between text-base font-black text-slate-900">
              <span>Total Paid</span>
              <span className="font-mono text-emerald-800">₹{order.totalAmount}</span>
            </div>
            <div className="pt-1 text-right">
              <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-bold">
                PAYMENT STATUS: {order.paymentStatus} ({order.paymentMethod})
              </span>
            </div>
          </div>
        </div>

        {/* Signatures & Declarations */}
        <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-400 gap-3">
          <div className="space-y-0.5 text-center sm:text-left">
            <div className="font-bold text-slate-700">Declaration & Disclaimer</div>
            <p>This is a computer-generated tax invoice for primary agricultural commodities.</p>
          </div>
          <div className="text-center sm:text-right font-mono text-emerald-800 font-bold flex items-center gap-1">
            <ShieldCheck className="w-4 h-4" />
            <span>Digitally Authenticated</span>
          </div>
        </div>
      </div>
    </div>
  );
}

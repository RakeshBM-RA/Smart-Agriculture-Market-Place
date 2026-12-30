'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Truck,
  MapPin,
  CheckCircle2,
  Clock,
  Navigation,
  Phone,
  ShieldCheck,
  ChevronLeft,
  Package,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';

export default function OrderTrackingPage() {
  const params = useParams();
  const orderId = params?.id as string;

  const { orders } = useMarketplace();
  const order = orders.find((o) => o.id === orderId);

  if (!order) {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-4">
        <h2 className="text-xl font-black text-slate-900">Order Tracking Unavailable</h2>
        <p className="text-xs text-slate-500">Order could not be found for your signed-in account.</p>
        <Link href="/buyer/orders" className="inline-block px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">
          Back to My Orders
        </Link>
      </div>
    );
  }

  const TIMELINE_STEPS = [
    { title: 'Order Placed', desc: 'Received & digitally logged on smart ledger' },
    { title: 'Order Confirmed', desc: 'Farmers acknowledged harvest quota' },
    { title: 'Packed', desc: 'Quality graded and packed in breathable eco-crates' },
    { title: 'Picked Up', desc: 'Collected by cold-chain vehicle at Mandya/Nashik hub' },
    { title: 'Shipped', desc: 'In transit to district distribution facility' },
    { title: 'Out for Delivery', desc: 'Direct doorstep rider assigned' },
    { title: 'Delivered', desc: 'Handover complete with OTP verification' },
  ];

  // Determine current step index based on order status
  const getStepIndex = (status: string) => {
    switch (status) {
      case 'ORDER_PLACED':
        return 0;
      case 'ORDER_CONFIRMED':
        return 1;
      case 'PACKED':
        return 2;
      case 'PICKED_UP':
        return 3;
      case 'SHIPPED':
        return 4;
      case 'OUT_FOR_DELIVERY':
        return 5;
      case 'DELIVERED':
        return 6;
      default:
        return 3;
    }
  };

  const currentStepIdx = getStepIndex(order.orderStatus);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <Link
          href="/buyer/orders"
          className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-emerald-700"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to My Orders</span>
        </Link>
        <span className="font-mono text-xs font-bold bg-slate-100 text-slate-800 px-3 py-1 rounded-full">
          ID: {order.orderNumber}
        </span>
      </div>

      {/* Main Tracking Card */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-6">
        {/* Tracking Map Mockup */}
        <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-16/7 border border-slate-200">
          {/* Map canvas background */}
          <div className="absolute inset-0 opacity-40 bg-[radial-gradient(#10b981_1px,transparent_1px)] [background-size:16px_16px]" />

          {/* Route path graphic */}
          <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg">
            <path
              d="M 60 120 Q 240 40, 420 90 T 700 80"
              fill="none"
              stroke="#10b981"
              strokeWidth="3"
              strokeDasharray="6 4"
            />
          </svg>

          {/* Origin Marker */}
          <div className="absolute left-8 bottom-6 flex items-center gap-2 bg-slate-950/90 text-white px-3 py-1.5 rounded-xl border border-emerald-500/50 shadow-lg text-[11px] font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Farm Hub (Mandya)</span>
          </div>

          {/* Live Courier Marker */}
          <div className="absolute left-1/2 top-1/3 -translate-x-1/2 -translate-y-1/2 flex items-center gap-2 bg-emerald-600 text-white px-3 py-1.5 rounded-xl shadow-xl animate-bounce text-xs font-bold">
            <Truck className="w-4 h-4" />
            <span>In Transit (KA-05-EX)</span>
          </div>

          {/* Destination Marker */}
          <div className="absolute right-8 top-6 flex items-center gap-2 bg-slate-950/90 text-white px-3 py-1.5 rounded-xl border border-white/20 shadow-lg text-[11px] font-mono">
            <MapPin className="w-3.5 h-3.5 text-rose-400" />
            <span>Buyer Destination</span>
          </div>
        </div>

        {/* Delivery Status Overview Header */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
            <span className="text-slate-400 block text-[10px] uppercase font-mono">Current Status</span>
            <span className="font-extrabold text-emerald-800 text-sm flex items-center gap-1.5 mt-0.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {order.orderStatus.replace(/_/g, ' ')}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
            <span className="text-slate-400 block text-[10px] uppercase font-mono">Estimated Arrival</span>
            <span className="font-bold text-slate-900 text-sm mt-0.5 block">
              {order.deliveryMethod.estimateDays}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
            <span className="text-slate-400 block text-[10px] uppercase font-mono">Delivery Courier</span>
            <span className="font-bold text-slate-800 text-sm truncate mt-0.5 block">
              {order.courierPartner}
            </span>
          </div>
        </div>

        {/* 7-Step Timeline */}
        <div className="space-y-3 pt-2">
          <h3 className="text-xs font-bold text-slate-900 uppercase font-mono">Fulfillment Progression</h3>

          <div className="space-y-4 relative pl-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
            {TIMELINE_STEPS.map((step, idx) => {
              const isPassed = idx < currentStepIdx;
              const isCurrent = idx === currentStepIdx;

              return (
                <div key={step.title} className="relative flex items-start gap-3 text-xs">
                  {/* Step Dot */}
                  <div
                    className={`absolute -left-6 w-5 h-5 rounded-full flex items-center justify-center text-white ${
                      isPassed
                        ? 'bg-emerald-600'
                        : isCurrent
                        ? 'bg-emerald-600 ring-4 ring-emerald-100'
                        : 'bg-slate-200 text-slate-400'
                    }`}
                  >
                    {isPassed ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : isCurrent ? (
                      <div className="w-2 h-2 rounded-full bg-white animate-ping" />
                    ) : (
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                    )}
                  </div>

                  {/* Step Details */}
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-bold ${
                          isCurrent
                            ? 'text-emerald-800 text-sm'
                            : isPassed
                            ? 'text-slate-900'
                            : 'text-slate-400'
                        }`}
                      >
                        {step.title}
                      </span>
                      {isCurrent && (
                        <span className="text-[10px] font-mono bg-emerald-100 text-emerald-800 px-2 py-0.2 rounded font-bold">
                          CURRENT
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-[11px] mt-0.5 ${
                        isCurrent ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      {step.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Shipping Destination */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-900 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-emerald-600" />
              <span>Delivery Address</span>
            </span>
            <span className="font-mono text-slate-400 text-[10px]">Recipient Verified</span>
          </div>
          <p className="font-semibold text-slate-800">{order.deliveryAddress.fullName} ({order.deliveryAddress.phone})</p>
          <p>{order.deliveryAddress.addressLine}, {order.deliveryAddress.villageOrCity}, {order.deliveryAddress.district}, {order.deliveryAddress.state} - {order.deliveryAddress.pincode}</p>
        </div>
      </div>
    </div>
  );
}

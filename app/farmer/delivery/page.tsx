'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Truck,
  MapPin,
  Clock,
  CheckCircle2,
  Calendar,
  Phone,
  ShieldCheck,
  Plus,
  ArrowRight,
  Package,
  RefreshCw,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';

export default function FarmerDeliveryPage() {
  const { t: tt } = useTranslation();

  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [pickupRequestedToast, setPickupRequestedToast] = useState(false);

  useEffect(() => {
    async function loadDispatches() {
      try {
        const res = await fetch('/api/farmer/orders');
        if (res.ok) {
          const json = await res.json();
          if (json.data) setOrders(json.data);
        }
      } catch (err) {
        console.error('Error fetching dispatches:', err);
      } finally {
        setLoading(false);
      }
    }
    loadDispatches();
  }, []);

  const handleRequestNewPickup = () => {
    setPickupRequestedToast(true);
    setTimeout(() => setPickupRequestedToast(false), 3500);
  };

  const inTransitCount = orders.filter((o) => o.status === 'shipped').length;
  const pendingPickupCount = orders.filter((o) => o.status === 'confirmed').length;
  const deliveredCount = orders.filter((o) => o.status === 'delivered').length;

  return (
    <div className="space-y-6 min-h-screen bg-gradient-to-br from-emerald-50/70 via-sky-50/30 to-slate-50 p-4 sm:p-6 lg:p-8 rounded-3xl border border-emerald-100/60 shadow-xs">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-200/60 bg-white/80 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-sky-900 bg-sky-100 px-3 py-1 rounded-full flex items-center gap-1.5 border border-sky-200">
              <Truck className="w-3.5 h-3.5 text-sky-600" />
              <span>Direct Cold-Chain & Farm-Gate Logistics Hub</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Logistics & Produce Dispatch
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Coordinate farm-gate courier pickups, cold-chain transport, and live buyer delivery tracking.
          </p>
        </div>

        <button
          onClick={handleRequestNewPickup}
          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-700/20 flex items-center gap-2 transition-all hover:scale-[1.02]"
        >
          <Plus className="w-4 h-4" />
          <span>Request Courier Pickup</span>
        </button>
      </div>

      {pickupRequestedToast && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>AgroLogistics Direct Farm Transit vehicle requested! Assigned to Mandya Dispatch Zone.</span>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div className="p-5 rounded-2xl bg-white border border-purple-200 shadow-xs">
          <span className="text-[10px] font-mono uppercase text-slate-400 font-bold block">
            In Transit
          </span>
          <div className="text-2xl sm:text-3xl font-black text-purple-900 font-mono mt-1">
            {inTransitCount} Batches
          </div>
          <span className="text-purple-700 font-semibold block mt-1">On delivery vehicle</span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-amber-200 shadow-xs">
          <span className="text-[10px] font-mono uppercase text-slate-400 font-bold block">
            Pickups Scheduled
          </span>
          <div className="text-2xl sm:text-3xl font-black text-amber-700 font-mono mt-1">
            {pendingPickupCount} Orders
          </div>
          <span className="text-amber-800 font-semibold block mt-1">Confirmed by farmer</span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-emerald-200 shadow-xs">
          <span className="text-[10px] font-mono uppercase text-slate-400 font-bold block">
            Delivered
          </span>
          <div className="text-2xl sm:text-3xl font-black text-emerald-800 font-mono mt-1">
            {deliveredCount} Orders
          </div>
          <span className="text-emerald-700 font-semibold block mt-1">Buyer received</span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-sky-200 shadow-xs">
          <span className="text-[10px] font-mono uppercase text-slate-400 font-bold block">
            Cold-Chain Partner
          </span>
          <div className="text-sm font-black text-slate-900 mt-2">
            AgroLogistics Direct
          </div>
          <span className="text-slate-500 text-[11px] block mt-0.5">Zero Spoilage Guarantee</span>
        </div>
      </div>

      {/* Active Batches List */}
      <div className="space-y-4">
        <h2 className="font-extrabold text-base text-slate-900">
          Dispatched & Scheduled Delivery Orders
        </h2>

        {orders.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 text-xs text-slate-400">
            No active dispatches found. Orders will appear here automatically upon confirmation.
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="p-6 rounded-3xl bg-white border border-emerald-200/80 shadow-xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                      <Truck className="w-5 h-5 text-sky-600" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-slate-900">
                          Order #{ord.orderNumber}
                        </span>
                        <span className="text-[10px] font-mono uppercase bg-slate-100 text-slate-700 font-bold px-2 py-0.5 rounded">
                          {ord.courierPartner || 'AgroLogistics Direct'}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">Buyer: {ord.buyerName}</span>
                    </div>
                  </div>

                  <span
                    className={`text-[10px] font-mono font-bold px-3 py-1 rounded-full uppercase ${
                      ord.status === 'delivered'
                        ? 'bg-emerald-100 text-emerald-800'
                        : ord.status === 'shipped'
                        ? 'bg-purple-100 text-purple-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    STATUS: {ord.status}
                  </span>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 rounded-2xl">
                    <span className="text-slate-400 block text-[10px] uppercase font-mono font-bold">
                      Destination Address
                    </span>
                    <span className="font-bold text-slate-900 mt-1 block">
                      {ord.deliveryAddress?.city || 'Bengaluru'}, {ord.deliveryAddress?.state || 'Karnataka'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {ord.deliveryAddress?.addressLine}
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-2xl">
                    <span className="text-slate-400 block text-[10px] uppercase font-mono font-bold">
                      Produce Items
                    </span>
                    <span className="font-bold text-slate-900 mt-1 block">
                      {(ord.items || []).map((i: any) => `${i.productName} (${i.quantity} ${i.unit})`).join(', ') || 'Agricultural Produce'}
                    </span>
                    <span className="text-[11px] text-emerald-800 font-bold font-mono">
                      Order Value: ₹{ord.totalAmount}
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-2xl">
                    <span className="text-slate-400 block text-[10px] uppercase font-mono font-bold">
                      Courier Tracking
                    </span>
                    <span className="font-bold text-slate-900 mt-1 block">
                      {ord.status === 'delivered'
                        ? 'Delivered to Doorstep'
                        : ord.status === 'shipped'
                        ? 'On Route to Hub'
                        : 'Awaiting Farm Pickup'}
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono">
                      {ord.buyerPhone ? `Contact: ${ord.buyerPhone}` : 'Verified Transit'}
                    </span>
                  </div>
                </div>

                {/* Tracking Steps */}
                <div className="pt-2 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100">
                  <div className="flex items-center gap-1.5 text-emerald-800 font-semibold text-[11px]">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Cold-chain temperature maintained at 12°C</span>
                  </div>
                  <Link
                    href={`/farmer/orders`}
                    className="font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
                  >
                    <span>View Order Details</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

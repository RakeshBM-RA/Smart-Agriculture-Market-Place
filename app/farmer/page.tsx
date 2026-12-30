'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Sprout,
  Package,
  ShoppingBag,
  IndianRupee,
  Boxes,
  PlusCircle,
  TrendingUp,
  ArrowRight,
  CheckCircle2,
  Cpu,
  AlertTriangle,
  Sparkles,
  MapPin,
  Bot,
  Truck,
  Calendar,
  BellRing,
  Droplets,
  Thermometer,
  CloudRain,
  ShieldCheck,
  Activity,
  Layers,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { REAL_MANDI_CATALOG } from '@/lib/data/mandiCatalog';

export default function FarmerHomePage() {
  const { user } = useMarketplace();
  const { t: tt } = useTranslation();

  const [dbProducts, setDbProducts] = useState<any[]>([]);
  const [dbOrders, setDbOrders] = useState<any[]>([]);
  const [dbReminders, setDbReminders] = useState<any[]>([]);
  const [liveIot, setLiveIot] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Fetch real data on mount
  useEffect(() => {
    async function loadRealData() {
      try {
        const [prodRes, ordRes, remRes, iotRes] = await Promise.all([
          fetch('/api/farmer/products').then((r) => (r.ok ? r.json() : null)),
          fetch('/api/farmer/orders').then((r) => (r.ok ? r.json() : null)),
          fetch('/api/farmer/reminders').then((r) => (r.ok ? r.json() : null)),
          fetch('/api/iot/live?deviceId=esp32-agri-01', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
        ]);

        if (prodRes?.data) setDbProducts(prodRes.data);
        if (ordRes?.data) setDbOrders(ordRes.data);
        if (remRes?.data) setDbReminders(remRes.data);
        if (iotRes?.success) setLiveIot(iotRes);
      } catch (err) {
        console.error('Error loading farmer dashboard data:', err);
      } finally {
        setLoading(false);
      }
    }

    loadRealData();
    const interval = setInterval(() => {
      fetch('/api/iot/live?deviceId=esp32-agri-01', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.success) setLiveIot(data);
        })
        .catch(() => {});
    }, 4000);

    return () => clearInterval(interval);
  }, []);

  // Compute metrics from real database records
  const totalProducts = dbProducts.length;
  const totalAvailableStockKg = dbProducts.reduce((sum, p) => sum + (Number(p.availableQty) || 0), 0);
  const lowStockCount = dbProducts.filter((p) => (Number(p.availableQty) || 0) < 100).length;

  const pendingOrders = dbOrders.filter(
    (o) => o.status === 'pending' || o.status === 'confirmed'
  ).length;
  const completedOrders = dbOrders.filter((o) => o.status === 'delivered').length;
  const totalRevenue = dbOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

  const upcomingHarvestCount = dbReminders.filter((r) => r.status === 'SCHEDULED').length;

  // Highlights from real Mandi catalog
  const mandiHighlights = REAL_MANDI_CATALOG.slice(0, 3);

  return (
    <div className="space-y-6 min-h-screen bg-gradient-to-br from-emerald-50/70 via-teal-50/30 to-amber-50/20 p-4 sm:p-6 lg:p-8 rounded-3xl border border-emerald-100/60 shadow-xs">
      {/* Top Banner & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-200/60 bg-white/80 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono font-bold text-emerald-900 bg-emerald-100 px-3 py-1 rounded-full flex items-center gap-1.5 border border-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>{user?.isVerified ? 'Verified Agricultural Producer' : 'Registered Producer Console'}</span>
            </span>
            {(user?.villageOrCity || user?.district || user?.state) && (
              <span className="text-xs text-slate-600 font-semibold flex items-center gap-1 bg-slate-100 px-2.5 py-1 rounded-full">
                <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                <span>{[user?.villageOrCity, user?.district, user?.state].filter(Boolean).join(', ')}</span>
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-2 flex items-center gap-2">
            <span>Welcome, {user?.name || 'Farmer'}</span>
            <span className="text-emerald-600">🌱</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 font-medium mt-0.5">
            {user?.farmName || 'Direct Farm Producer'} {user?.farmSizeAcres ? `• ${user.farmSizeAcres} Acres` : ''} • Precision IoT &amp; Marketplace Hub
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            href="/farmer/products/new"
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white font-extrabold text-xs flex items-center gap-2 shadow-md shadow-emerald-700/20 transition-all hover:scale-[1.02]"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Add New Produce</span>
          </Link>
          <Link
            href="/farmer/orders"
            className="px-4 py-2.5 rounded-xl bg-white border border-emerald-300 hover:bg-emerald-50 text-slate-900 font-extrabold text-xs flex items-center gap-2 shadow-xs transition-colors"
          >
            <ShoppingBag className="w-4 h-4 text-emerald-600" />
            <span>Orders ({pendingOrders})</span>
          </Link>
        </div>
      </div>

      {/* KPI 4-Card Overview (Connected to MySQL) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Active Products */}
        <Link
          href="/farmer/products"
          className="p-5 rounded-2xl bg-white border border-emerald-200/80 shadow-xs hover:border-emerald-500 hover:shadow-md transition-all group relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-50 rounded-full blur-xl -mr-6 -mt-6 pointer-events-none" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-mono">
              Listed Products
            </span>
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Package className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 font-mono">{totalProducts}</div>
          <div className="text-xs text-emerald-700 font-semibold mt-1 flex items-center gap-1">
            <span>{totalAvailableStockKg.toLocaleString()} kg available</span>
          </div>
        </Link>

        {/* Pending Orders */}
        <Link
          href="/farmer/orders"
          className="p-5 rounded-2xl bg-white border border-sky-200/80 shadow-xs hover:border-sky-500 hover:shadow-md transition-all group relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-sky-50 rounded-full blur-xl -mr-6 -mt-6 pointer-events-none" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-mono">
              Pending Orders
            </span>
            <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-800 flex items-center justify-center group-hover:scale-110 transition-transform">
              <ShoppingBag className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 font-mono">{pendingOrders}</div>
          <div className="text-xs text-sky-700 font-semibold mt-1">
            {completedOrders} delivered to buyers
          </div>
        </Link>

        {/* Total Revenue */}
        <Link
          href="/farmer/sales"
          className="p-5 rounded-2xl bg-white border border-emerald-200/80 shadow-xs hover:border-emerald-500 hover:shadow-md transition-all group relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-50 rounded-full blur-xl -mr-6 -mt-6 pointer-events-none" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-mono">
              Total Revenue
            </span>
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center group-hover:scale-110 transition-transform">
              <IndianRupee className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 font-mono">
            ₹{totalRevenue.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-emerald-700 font-semibold mt-1">
            Direct Bank Settlement
          </div>
        </Link>

        {/* Upcoming Harvests */}
        <Link
          href="/farmer/harvest-reminder"
          className="p-5 rounded-2xl bg-white border border-amber-200/80 shadow-xs hover:border-amber-500 hover:shadow-md transition-all group relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-50 rounded-full blur-xl -mr-6 -mt-6 pointer-events-none" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-mono">
              Harvest Reminders
            </span>
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center group-hover:scale-110 transition-transform">
              <BellRing className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 font-mono">{upcomingHarvestCount}</div>
          <div className="text-xs text-amber-800 font-semibold mt-1">
            Once-only automated alerts
          </div>
        </Link>
      </div>

      {/* Middle Row: Real IoT Telemetry Strip + Mandi Intelligence */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Real IoT Multi-Sensor Card */}
        <div className="lg:col-span-2 p-6 rounded-3xl bg-white border border-emerald-200/70 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-600 to-teal-500 text-white flex items-center justify-center shadow-xs">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm text-slate-900">
                  Agro Weather & Precision IoT Station
                </h3>
                <span className="text-[11px] text-slate-500 font-mono">
                  ESP32 Physical Gateway • Device: {liveIot?.deviceId || 'esp32-agri-01'} • Wi-Fi HTTP Telemetry
                </span>
              </div>
            </div>

            <span
              className={`text-[10px] font-mono font-bold px-3 py-1 rounded-full flex items-center gap-1.5 border ${
                liveIot?.connectionStatus === 'ONLINE'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : liveIot?.connectionStatus === 'DELAYED'
                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                  : 'bg-rose-50 text-rose-800 border-rose-300'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  liveIot?.connectionStatus === 'ONLINE'
                    ? 'bg-emerald-500 animate-pulse'
                    : liveIot?.connectionStatus === 'DELAYED'
                    ? 'bg-amber-500'
                    : 'bg-rose-500'
                }`}
              />
              <span>
                {liveIot?.connectionStatus === 'ONLINE'
                  ? `ONLINE (${liveIot.connectedSensorsCount ?? 0}/6 LIVE)`
                  : liveIot?.connectionStatus === 'DELAYED'
                  ? 'DELAYED (STALE)'
                  : 'OFFLINE (STALE)'}
              </span>
            </span>
          </div>

          {/* 6 Sensor Readings Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {/* Air Temp */}
            <div className="p-3.5 rounded-2xl bg-orange-50/70 border border-orange-200/80">
              <div className="flex items-center justify-between text-orange-800 text-xs font-semibold">
                <span className="flex items-center gap-1">
                  <Thermometer className="w-3.5 h-3.5 text-orange-600" />
                  Air Temp
                </span>
                <span className="text-[10px] font-mono">DHT22</span>
              </div>
              <div className="text-xl font-black text-slate-900 font-mono mt-1">
                {liveIot?.sensors?.temperature?.value != null ? `${liveIot.sensors.temperature.value}°C` : 'Unavailable'}
              </div>
              <span className="text-[10px] text-slate-500">
                {liveIot?.sensors?.temperature?.status || 'NO DATA'}
              </span>
            </div>

            {/* Air Humidity */}
            <div className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200/80">
              <div className="flex items-center justify-between text-sky-800 text-xs font-semibold">
                <span className="flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5 text-sky-600" />
                  Air Humidity
                </span>
                <span className="text-[10px] font-mono">DHT22</span>
              </div>
              <div className="text-xl font-black text-slate-900 font-mono mt-1">
                {liveIot?.sensors?.humidity?.value != null ? `${liveIot.sensors.humidity.value}%` : 'Unavailable'}
              </div>
              <span className="text-[10px] text-slate-500">
                {liveIot?.sensors?.humidity?.status || 'NO DATA'}
              </span>
            </div>

            {/* Probe Temp */}
            <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80">
              <div className="flex items-center justify-between text-amber-900 text-xs font-semibold">
                <span className="flex items-center gap-1">
                  <Activity className="w-3.5 h-3.5 text-amber-700" />
                  Probe Temp
                </span>
                <span className="text-[10px] font-mono">DS18B20</span>
              </div>
              <div className="text-base font-black text-slate-900 font-mono mt-1">
                {liveIot?.sensors?.temperatureSoil?.value != null
                  ? `${liveIot.sensors.temperatureSoil.value}°C`
                  : 'Sensor Unavailable'}
              </div>
              <span className="text-[10px] text-slate-500">
                {liveIot?.sensors?.temperatureSoil?.status || 'UNAVAILABLE'}
              </span>
            </div>

            {/* Rain Detector */}
            <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200/80">
              <div className="flex items-center justify-between text-blue-800 text-xs font-semibold">
                <span className="flex items-center gap-1">
                  <CloudRain className="w-3.5 h-3.5 text-blue-600" />
                  Rain Sensor
                </span>
                <span className="text-[10px] font-mono">FC-37</span>
              </div>
              <div className="text-sm font-black text-slate-900 font-mono mt-1.5">
                {liveIot?.sensors?.rainDetection?.rawValue != null
                  ? liveIot.sensors.rainDetection.rawValue === 1
                    ? 'Rain Detected'
                    : 'No Rain'
                  : 'Sensor Unavailable'}
              </div>
              <span className="text-[10px] text-slate-500">
                {liveIot?.sensors?.rainDetection?.rawAdc != null
                  ? `ADC: ${liveIot.sensors.rainDetection.rawAdc}`
                  : 'GPIO35'}
              </span>
            </div>

            {/* Soil Moisture */}
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80">
              <div className="flex items-center justify-between text-emerald-900 text-xs font-semibold">
                <span className="flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5 text-emerald-600" />
                  Soil Moisture
                </span>
                <span className="text-[10px] font-mono">GPIO34</span>
              </div>
              <div className="text-xl font-black text-slate-900 font-mono mt-1">
                {liveIot?.sensors?.soilMoisture?.value != null ? `${liveIot.sensors.soilMoisture.value}%` : 'Unavailable'}
              </div>
              <span className="text-[10px] text-slate-500">
                {liveIot?.sensors?.soilMoisture?.condition || liveIot?.sensors?.soilMoisture?.status || 'NO DATA'}
              </span>
            </div>

            {/* Soil pH */}
            <div className="p-3.5 rounded-2xl bg-purple-50/70 border border-purple-200/80">
              <div className="flex items-center justify-between text-purple-900 text-xs font-semibold">
                <span className="flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-purple-600" />
                  Soil pH
                </span>
                <span className="text-[10px] font-mono">GPIO32</span>
              </div>
              <div className="text-xs font-black text-purple-800 font-mono mt-2">
                {liveIot?.sensors?.phSoil?.value != null
                  ? `${liveIot.sensors.phSoil.value} pH`
                  : liveIot?.sensors?.phSoil?.phStatus === 'calibration_required'
                  ? 'Calibration Required'
                  : 'Sensor Unavailable'}
              </div>
              <span className="text-[10px] text-slate-500">
                {liveIot?.sensors?.phSoil?.rawAdc != null
                  ? `ADC: ${liveIot.sensors.phSoil.rawAdc}`
                  : 'GPIO32'}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 text-xs">
            <span className="text-slate-500 text-[11px]">
              Last verified packet: {liveIot?.lastReceivedTime ? new Date(liveIot.lastReceivedTime).toLocaleTimeString() : 'Awaiting hardware packet'}
            </span>
            <Link
              href="/farmer/iot"
              className="font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 transition-colors"
            >
              <span>View Full 6-Sensor Telemetry & Graphs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Mandi Intelligence Highlights Card */}
        <div className="p-6 rounded-3xl bg-white border border-emerald-200/70 shadow-sm space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-emerald-600" />
                <h3 className="font-extrabold text-sm text-slate-900">
                  APMC Mandi Rates
                </h3>
              </div>
              <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full font-mono">
                100% Real APMC
              </span>
            </div>

            <div className="mt-3 space-y-3">
              {mandiHighlights.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-2xl bg-slate-50/80 border border-slate-200/70 hover:bg-emerald-50/50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-xs text-slate-900 block">{m.cropName}</span>
                      <span className="text-[10px] text-slate-500">{m.apmcMarket}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-black text-emerald-800 font-mono">
                        ₹{m.modalPriceKg}/kg
                      </span>
                      <span className="text-[10px] text-slate-400 block font-mono">
                        ₹{m.modalPriceQuintal}/qtl
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[11px] text-slate-500">Official AGMARKNET data</span>
            <Link
              href="/farmer/market-prices"
              className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
            >
              <span>Explore 65+ Mandi Crops</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Operational Command Desks Grid */}
      <div className="space-y-3">
        <h2 className="text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
          <span>Farmer Operational Command Desks</span>
          <span className="text-xs font-normal text-slate-500">
            • Complete farm operations & market intelligence
          </span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href="/farmer/market-prices"
            className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-emerald-600 shadow-xs hover:shadow-md transition-all flex items-center gap-3.5 group"
          >
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 group-hover:text-emerald-700">
                Mandi Live Rates
              </h3>
              <p className="text-[11px] text-slate-500 truncate">65+ crops ₹/kg & ₹/qtl</p>
            </div>
          </Link>

          <Link
            href="/farmer/demand-analysis"
            className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-emerald-600 shadow-xs hover:shadow-md transition-all flex items-center gap-3.5 group"
          >
            <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-700 flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 group-hover:text-emerald-700">
                Demand Analysis
              </h3>
              <p className="text-[11px] text-slate-500 truncate">Why demand is high</p>
            </div>
          </Link>

          <Link
            href="/farmer/suggested-price"
            className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-emerald-600 shadow-xs hover:shadow-md transition-all flex items-center gap-3.5 group"
          >
            <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 group-hover:text-emerald-700">
                AI Suggested Price
              </h3>
              <p className="text-[11px] text-slate-500 truncate">Grade & delivery based</p>
            </div>
          </Link>

          <Link
            href="/farmer/crop-monitoring"
            className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-emerald-600 shadow-xs hover:shadow-md transition-all flex items-center gap-3.5 group"
          >
            <div className="w-11 h-11 rounded-xl bg-lime-50 text-lime-800 flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
              <Sprout className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 group-hover:text-emerald-700">
                Crop Progression
              </h3>
              <p className="text-[11px] text-slate-500 truncate">Planting to harvest cycle</p>
            </div>
          </Link>

          <Link
            href="/farmer/crop-calendar"
            className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-emerald-600 shadow-xs hover:shadow-md transition-all flex items-center gap-3.5 group"
          >
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 group-hover:text-emerald-700">
                Crop Calendar
              </h3>
              <p className="text-[11px] text-slate-500 truncate">Kharif, Rabi, Zaid schedules</p>
            </div>
          </Link>

          <Link
            href="/farmer/harvest-reminder"
            className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-emerald-600 shadow-xs hover:shadow-md transition-all flex items-center gap-3.5 group"
          >
            <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 group-hover:text-emerald-700">
                Harvest Reminders
              </h3>
              <p className="text-[11px] text-slate-500 truncate">Once-only automated alerts</p>
            </div>
          </Link>

          <Link
            href="/farmer/ai"
            className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-emerald-600 shadow-xs hover:shadow-md transition-all flex items-center gap-3.5 group"
          >
            <div className="w-11 h-11 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 group-hover:text-emerald-700">
                AI Farm Agronomist
              </h3>
              <p className="text-[11px] text-slate-500 truncate">Gemini • Farm, IoT & Mandi AI</p>
            </div>
          </Link>

          <Link
            href="/farmer/delivery"
            className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-emerald-600 shadow-xs hover:shadow-md transition-all flex items-center gap-3.5 group"
          >
            <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">
              <Truck className="w-5 h-5 text-emerald-600" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 group-hover:text-emerald-700">
                Logistics & Dispatch
              </h3>
              <p className="text-[11px] text-slate-500 truncate">Direct transit & courier</p>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}

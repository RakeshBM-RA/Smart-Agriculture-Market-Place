'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Battery,
  Wifi,
  Radio,
  ArrowRight,
  RefreshCw,
  Search,
} from 'lucide-react';
import Link from 'next/link';

interface RealDeviceRow {
  deviceId: string;
  deviceName: string;
  firmwareVersion: string | null;
  connectionStatus: string;
  connectionMode: string;
  batteryPct: number | null;
  signalRssi: number | null;
  lastUpdatedRelative: string;
  lastUpdated: string | null;
  summaryText: string;
}

export default function IoTPage() {
  const [devices, setDevices] = useState<RealDeviceRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const inFlightRef = useRef(false);

  const loadData = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const baseRes = await fetch('/api/iot/live?deviceId=esp32-agri-01', { cache: 'no-store' });
      if (!baseRes.ok) return;
      const baseJson = await baseRes.json();
      const deviceList = Array.isArray(baseJson?.availableDevices) && baseJson.availableDevices.length > 0
        ? baseJson.availableDevices
        : [{ deviceId: 'esp32-agri-01', deviceName: 'ESP32 Precision Station' }];

      const hydrated = await Promise.all(
        deviceList.map(async (dev: any) => {
          const data =
            dev.deviceId === baseJson?.deviceId
              ? baseJson
              : await fetch(`/api/iot/live?deviceId=${encodeURIComponent(dev.deviceId)}`, { cache: 'no-store' }).then((r) =>
                  r.ok ? r.json() : null
                );
          const s = data?.sensors;
          const summaryParts: string[] = [];
          if (s?.temperature?.value != null) summaryParts.push(`${s.temperature.value}°C`);
          if (s?.humidity?.value != null) summaryParts.push(`${s.humidity.value}% RH`);
          if (s?.soilMoisture?.value != null) summaryParts.push(`Soil ${s.soilMoisture.value}%`);
          if (s?.rainDetection?.rawValue != null) summaryParts.push(s.rainDetection.rawValue === 1 ? 'Rain Detected' : 'No Rain');

          return {
            deviceId: data?.deviceId || dev.deviceId,
            deviceName: data?.deviceName || dev.deviceName,
            firmwareVersion: data?.firmwareVersion || null,
            connectionStatus: data?.connectionStatus || 'OFFLINE',
            connectionMode: data?.connectionMode || 'WIFI_HTTP',
            batteryPct: data?.batteryPct ?? null,
            signalRssi: data?.signalRssi ?? null,
            lastUpdatedRelative: data?.lastUpdatedRelative || 'Never',
            lastUpdated: data?.lastUpdated || null,
            summaryText: summaryParts.length > 0 ? summaryParts.join(' • ') : 'No readings',
          } satisfies RealDeviceRow;
        })
      );

      setDevices(hydrated);
    } catch (err) {
      console.error('Failed to fetch real IoT device fleet:', err);
    } finally {
      setLoading(false);
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 4000);
    return () => clearInterval(interval);
  }, [loadData]);

  const filtered = devices.filter((d) => {
    const matchesSearch =
      d.deviceName.toLowerCase().includes(search.toLowerCase()) ||
      d.deviceId.toLowerCase().includes(search.toLowerCase()) ||
      d.connectionMode.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'ALL' || d.connectionStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const onlineCount = devices.filter((d) => d.connectionStatus === 'ONLINE').length;

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-white/8">
        <div>
          <span className="px-2.5 py-0.5 rounded-md bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-xs font-mono font-semibold">
            REAL HARDWARE TELEMETRY
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-1">
            IoT Hardware Device Registry
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Live status backed directly by MySQL `sensor_readings` hardware records (no mock devices)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={loadData}
            className="p-2 rounded-xl bg-slate-900 border border-white/10 text-slate-200 hover:bg-slate-800"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <Link
            href="/farmer/iot"
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all"
          >
            <Radio className="w-4 h-4" />
            <span>Live 6-Sensor Dashboard</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <div className="px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-right">
            <span className="text-[10px] text-emerald-400 block uppercase font-mono">Hardware Online</span>
            <span className="text-base font-bold text-emerald-400 font-mono">
              {onlineCount} / {devices.length} Online
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-2xl bg-[#111827]/80 border border-white/8">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search device ID or name..."
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-900/90 border border-white/8 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          {['ALL', 'ONLINE', 'DELAYED', 'OFFLINE'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-medium transition-all shrink-0 ${
                statusFilter === status
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'bg-slate-900/60 text-slate-400 hover:text-white border border-white/6'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-[#111827]/90 backdrop-blur-md border border-white/8 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/80 text-slate-400 uppercase font-mono text-[10px] border-b border-white/8">
              <tr>
                <th className="py-3.5 px-4">Device / ID</th>
                <th className="py-3.5 px-4">Connection Mode</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Battery</th>
                <th className="py-3.5 px-4">Signal RSSI</th>
                <th className="py-3.5 px-4">Latest Packet</th>
                <th className="py-3.5 px-4">Firmware</th>
                <th className="py-3.5 px-4">Last Seen</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6 font-mono text-slate-300">
              {loading && filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    Loading real MySQL hardware telemetry...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No matching real hardware devices found.
                  </td>
                </tr>
              ) : (
                filtered.map((device) => (
                  <tr key={device.deviceId} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-sans font-bold text-white text-sm">{device.deviceName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{device.deviceId}</div>
                    </td>
                    <td className="py-3.5 px-4">{device.connectionMode}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          device.connectionStatus === 'ONLINE'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : device.connectionStatus === 'DELAYED'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {device.connectionStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <Battery className="w-4 h-4 text-slate-400" />
                        <span>{device.batteryPct != null ? `${device.batteryPct}%` : 'Unavailable'}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1 text-slate-300">
                        <Wifi className="w-3.5 h-3.5 text-cyan-400" />
                        <span>{device.signalRssi != null ? `${device.signalRssi} dBm` : 'Unavailable'}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-cyan-300 font-bold">{device.summaryText}</td>
                    <td className="py-3.5 px-4 text-slate-400">{device.firmwareVersion || 'Unavailable'}</td>
                    <td className="py-3.5 px-4 text-slate-400">{device.lastUpdatedRelative}</td>
                    <td className="py-3.5 px-4 text-right">
                      <Link
                        href={`/iot/${encodeURIComponent(device.deviceId)}`}
                        className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-sans font-semibold text-xs"
                      >
                        <span>Logs</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import {
  Thermometer,
  Droplets,
  CloudRain,
  FlaskConical,
  Wifi,
  Clock,
  Cpu,
  RefreshCw,
  Battery,
  Activity,
} from 'lucide-react';

interface IoTDashboardSummaryProps {
  connectionStatus: 'ONLINE' | 'DELAYED' | 'STALE' | 'OFFLINE';
  isLiveHardware: boolean;
  dataSource: string;
  connectionMode?: string;
  deviceId?: string;
  deviceName?: string;
  firmwareVersion?: string | null;
  uptimeMs?: number | null;
  signalRssi?: number | null;
  batteryPct?: number | null;
  lastUpdated: string;
  lastReceivedIso?: string | null;
  connectedSensorsCount: number;
  totalSensorsCount: number;
  temperatureC: number | null;
  humidityPct: number | null;
  soilMoisturePct: number | null;
  soilCondition: string | null;
  soilPh: number | null;
  phStatus?: string | null;
  rainRawValue?: number | null;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

function formatUptime(ms?: number | null): string {
  if (ms == null || ms < 0) return 'Unavailable';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export default function IoTDashboardSummary({
  connectionStatus,
  dataSource,
  connectionMode,
  deviceId,
  deviceName,
  firmwareVersion,
  uptimeMs,
  signalRssi,
  batteryPct,
  lastUpdated,
  lastReceivedIso,
  connectedSensorsCount = 0,
  totalSensorsCount = 6,
  temperatureC,
  humidityPct,
  soilMoisturePct,
  soilCondition,
  soilPh,
  phStatus,
  rainRawValue,
  onRefresh,
  isRefreshing = false,
}: IoTDashboardSummaryProps) {
  const isOnline = connectionStatus === 'ONLINE';
  const isDelayed = connectionStatus === 'DELAYED' || connectionStatus === 'STALE';

  const statusTag = !isOnline ? (isDelayed ? 'Stale' : 'Offline') : null;
  const formattedExactTime = lastReceivedIso ? new Date(lastReceivedIso).toLocaleString() : 'Never';

  return (
    <div className="overflow-hidden p-5 sm:p-6 rounded-3xl bg-emerald-950 text-white border border-emerald-800 shadow-xl">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-black tracking-wide border ${
                isOnline
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                  : isDelayed
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-rose-500 text-white border-rose-400'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isOnline
                    ? 'bg-slate-950 animate-pulse'
                    : isDelayed
                    ? 'bg-slate-950'
                    : 'bg-white'
                }`}
              />
              <span>
                {isOnline ? 'ONLINE' : isDelayed ? 'DELAYED' : 'OFFLINE'}
              </span>
            </span>

            {connectionMode && (
              <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-cyan-900 px-2.5 py-0.5 rounded-full bg-cyan-300 border border-cyan-400">
                {connectionMode === 'WIFI_HTTP' ? (
                  <Wifi className="w-3.5 h-3.5 text-cyan-950" />
                ) : (
                  <Cpu className="w-3.5 h-3.5 text-cyan-950" />
                )}
                <span>{connectionMode}</span>
              </span>
            )}

            <span className="text-xs font-mono font-bold text-emerald-100 px-2.5 py-0.5 rounded-md bg-emerald-900 border border-emerald-700">
              {dataSource}
            </span>
          </div>

          <div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              {deviceName || 'ESP32 Precision Station'}
            </h2>
            <p className="text-xs sm:text-sm text-emerald-200 font-medium max-w-2xl mt-0.5 font-mono">
              Device ID: <strong className="text-white">{deviceId || 'esp32-agri-01'}</strong>
              {' • '}Firmware: <strong className="text-white">{firmwareVersion || 'Unavailable'}</strong>
              {' • '}Uptime: <strong className="text-white">{formatUptime(uptimeMs)}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono text-emerald-200 pt-1">
            <span className="flex items-center gap-1.5 font-bold" title={formattedExactTime}>
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                Last Packet: <strong className="text-white">{lastUpdated}</strong> ({formattedExactTime})
              </span>
            </span>
            <span className="flex items-center gap-1 font-bold">
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              <span>Wi-Fi Signal: <strong className="text-white">{signalRssi != null ? `${signalRssi} dBm` : 'Unavailable'}</strong></span>
            </span>
            <span className="flex items-center gap-1 font-bold">
              <Battery className="w-3.5 h-3.5 text-emerald-400" />
              <span><strong className="text-white">{batteryPct != null ? `${batteryPct}%` : 'Battery Data Unavailable'}</strong></span>
            </span>
            <span className="flex items-center gap-1 font-bold">
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              <span><strong className="text-white">{connectedSensorsCount}/{totalSensorsCount}</strong> Live Sensors</span>
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {/* 1. Air Temp & Hum */}
            <div className="p-3 rounded-2xl bg-emerald-900/80 border border-emerald-700/80 min-w-[115px]">
              <div className="flex items-center gap-1 text-emerald-300 text-[10px] uppercase font-mono font-bold">
                <Thermometer className="w-3.5 h-3.5" />
                <span>DHT22 Air</span>
              </div>
              <div className="text-base sm:text-lg font-black font-mono text-white mt-0.5">
                {temperatureC != null ? `${temperatureC}°C` : 'Unavailable'}
              </div>
              <div className="text-[11px] text-emerald-200 font-mono font-bold">
                {humidityPct != null ? `${humidityPct}% RH` : 'Humidity N/A'}
                {statusTag ? ` • ${statusTag}` : ''}
              </div>
            </div>

            {/* 2. Soil Moisture */}
            <div className="p-3 rounded-2xl bg-emerald-900/80 border border-emerald-700/80 min-w-[115px]">
              <div className="flex items-center gap-1 text-cyan-300 text-[10px] uppercase font-mono font-bold">
                <Droplets className="w-3.5 h-3.5" />
                <span>Moisture</span>
              </div>
              <div className="text-base sm:text-lg font-black font-mono text-white mt-0.5">
                {soilMoisturePct != null ? `${soilMoisturePct}%` : 'Unavailable'}
              </div>
              <div className="text-[11px] text-cyan-200 font-mono font-bold">
                {soilCondition || 'Condition N/A'}
                {statusTag ? ` • ${statusTag}` : ''}
              </div>
            </div>

            {/* 3. Soil pH */}
            <div className="p-3 rounded-2xl bg-emerald-900/80 border border-emerald-700/80 min-w-[115px]">
              <div className="flex items-center gap-1 text-amber-300 text-[10px] uppercase font-mono font-bold">
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Soil pH</span>
              </div>
              <div className="text-xs sm:text-sm font-black font-mono text-white mt-1">
                {soilPh != null
                  ? `${soilPh} pH`
                  : phStatus === 'calibration_required'
                  ? 'Calibration Req.'
                  : 'Unavailable'}
              </div>
              <div className="text-[10px] text-amber-200 font-mono font-bold">
                {soilPh != null
                  ? soilPh < 6.5
                    ? 'Acidic'
                    : soilPh > 7.5
                    ? 'Alkaline'
                    : 'Neutral'
                  : phStatus || 'No pH Data'}
              </div>
            </div>

            {/* 4. Rain Status */}
            <div className="p-3 rounded-2xl bg-emerald-900/80 border border-emerald-700/80 min-w-[115px]">
              <div className="flex items-center gap-1 text-blue-300 text-[10px] uppercase font-mono font-bold">
                <CloudRain className="w-3.5 h-3.5" />
                <span>Rain Sensor</span>
              </div>
              <div className="text-xs sm:text-sm font-black font-mono text-white mt-1">
                {rainRawValue == null ? 'Unavailable' : rainRawValue === 1 ? 'Rain Detected' : 'No Rain'}
              </div>
              <div className="text-[10px] text-blue-200 font-mono font-bold">
                {rainRawValue == null
                  ? 'No Signal'
                  : `${rainRawValue === 1 ? 'Wet Surface' : 'Dry Surface'}${statusTag ? ` • ${statusTag}` : ''}`}
              </div>
            </div>
          </div>

          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={isRefreshing}
              className="p-3 rounded-2xl bg-emerald-700 hover:bg-emerald-600 border border-emerald-500 text-white transition-all flex items-center justify-center shrink-0 self-center shadow-md"
              title="Refresh Telemetry"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

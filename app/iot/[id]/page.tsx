import React from 'react';
import Link from 'next/link';
import { getDbPool } from '@/lib/db/mysql';
import {
  ArrowLeft,
  Activity,
} from 'lucide-react';

export const dynamic = 'force-dynamic';

interface DeviceDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function DeviceDetailPage({ params }: DeviceDetailPageProps) {
  const { id } = await params;
  const decodedId = decodeURIComponent(id).trim();
  const pool = getDbPool();

  const [rows]: any = await pool.query(
    `SELECT * FROM sensor_readings
     WHERE device_id = ? AND is_live_hardware = 1
     ORDER BY created_at DESC, id DESC
     LIMIT 20`,
    [decodedId]
  );

  const records = Array.isArray(rows) ? rows : [];
  const latest = records.length > 0 ? records[0] : null;
  const elapsedSec = latest
    ? Math.max(0, Math.floor((Date.now() - new Date(latest.created_at).getTime()) / 1000))
    : null;
  const status =
    elapsedSec == null
      ? 'OFFLINE'
      : elapsedSec <= 25
      ? 'ONLINE'
      : elapsedSec <= 180
      ? 'DELAYED'
      : 'OFFLINE';

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      <div>
        <Link
          href="/iot"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-cyan-400 font-medium mb-3 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to IoT Device Registry</span>
        </Link>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/8">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                  status === 'ONLINE'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : status === 'DELAYED'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {status}
              </span>
              <span className="text-xs text-slate-400 font-mono">Device ID: {decodedId}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-1">
              {latest?.device_name || 'ESP32 Hardware Station'}
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Mode: {latest?.connection_mode || 'WIFI_HTTP'} • Last Received:{' '}
              {latest?.created_at ? new Date(latest.created_at).toLocaleString() : 'Never'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="px-4 py-2 rounded-xl bg-slate-900 border border-white/8 text-right">
              <span className="text-[10px] text-slate-400 block uppercase font-mono">Battery</span>
              <span className="text-sm font-bold text-white font-mono">
                {latest?.battery_pct != null ? `${latest.battery_pct}%` : 'Battery Data Unavailable'}
              </span>
            </div>
            <div className="px-4 py-2 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-right">
              <span className="text-[10px] text-cyan-400 block uppercase font-mono">Signal RSSI</span>
              <span className="text-sm font-bold text-cyan-400 font-mono">
                {latest?.signal_rssi != null ? `${latest.signal_rssi} dBm` : 'Unavailable'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-[#111827]/80 border border-white/8">
          <span className="text-[10px] text-slate-400 uppercase font-mono block">Firmware</span>
          <span className="text-sm font-bold text-white font-mono mt-0.5 block">
            {latest?.firmware_version || 'Unavailable'}
          </span>
        </div>
        <div className="p-4 rounded-xl bg-[#111827]/80 border border-white/8">
          <span className="text-[10px] text-slate-400 uppercase font-mono block">Uptime</span>
          <span className="text-sm font-bold text-white font-mono mt-0.5 block">
            {latest?.uptime_ms != null ? `${Math.floor(Number(latest.uptime_ms) / 1000)}s` : 'Unavailable'}
          </span>
        </div>
        <div className="p-4 rounded-xl bg-[#111827]/80 border border-white/8">
          <span className="text-[10px] text-slate-400 uppercase font-mono block">DHT22 Air</span>
          <span className="text-sm font-bold text-emerald-400 font-mono mt-0.5 block">
            {latest?.dht22_temp_c != null ? `${latest.dht22_temp_c}°C` : 'Unavailable'} /{' '}
            {latest?.dht22_humidity_pct != null ? `${latest.dht22_humidity_pct}%` : 'N/A'}
          </span>
        </div>
        <div className="p-4 rounded-xl bg-[#111827]/80 border border-white/8">
          <span className="text-[10px] text-slate-400 uppercase font-mono block">Soil Moisture</span>
          <span className="text-sm font-bold text-cyan-400 font-mono mt-0.5 block">
            {latest?.soil_moisture_pct != null ? `${latest.soil_moisture_pct}% (${latest.soil_condition || 'Measured'})` : 'Unavailable'}
          </span>
        </div>
      </div>

      <div className="p-6 rounded-2xl bg-[#111827]/80 border border-white/8 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-bold text-white tracking-wide">
              Recent MySQL Hardware Telemetry Log ({records.length} Latest Packets)
            </h3>
          </div>
          <Link href="/farmer/iot" className="text-xs font-mono text-emerald-400 hover:underline">
            Open Live Charts
          </Link>
        </div>

        <div className="p-4 rounded-xl bg-slate-950 font-mono text-xs text-emerald-400 border border-white/6 space-y-2 max-h-72 overflow-y-auto">
          {records.length === 0 ? (
            <div className="text-slate-400">No hardware packets stored in MySQL for device {decodedId}.</div>
          ) : (
            records.map((r: any) => (
              <div key={r.id}>
                [{new Date(r.created_at).toISOString()}] ID={r.id} TEMP={r.dht22_temp_c ?? 'null'}°C HUM=
                {r.dht22_humidity_pct ?? 'null'}% PROBE={r.probe_temp_c ?? 'null'}°C SOIL={r.soil_moisture_pct ?? 'null'}%
                ({r.soil_condition ?? 'null'}) RAIN={r.rain_detected ?? 'null'} PH={r.ph_value ?? 'null'}
                ({r.ph_status ?? 'null'}) RSSI={r.signal_rssi ?? 'null'}dBm
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

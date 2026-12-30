'use client';

import React, { useState, useEffect } from 'react';
import { Cpu, RefreshCw, Activity, Save } from 'lucide-react';
import { adminFetch } from '@/lib/admin/clientFetch';
import { useAdminConsole } from '@/components/admin/SuperAdminShell';

export default function AdminIotPage() {
  const { isDark } = useAdminConsole();

  const [totals, setTotals] = useState({ totalDevices: 0, totalReadings: 0, hardwareReadings: 0 });
  const [devices, setDevices] = useState<any[]>([]);
  const [readings, setReadings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingZone, setEditingZone] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const loadIot = async () => {
    setLoading(true);
    try {
      const r = await adminFetch('/api/admin/iot');
      const d = await r.json();
      if (d?.success) {
        setTotals(d.totals || { totalDevices: 0, totalReadings: 0, hardwareReadings: 0 });
        setDevices(d.devices || []);
        setReadings(d.recentReadings || []);
        const map: Record<string, string> = {};
        for (const dev of d.devices || []) {
          map[dev.device_id] = dev.zone_label || '';
        }
        setEditingZone(map);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIot();
  }, []);

  const updateDevice = async (deviceId: string, payload: Record<string, any>) => {
    const r = await adminFetch('/api/admin/iot', {
      method: 'PATCH',
      body: JSON.stringify({ deviceId, ...payload }),
    });
    if (r.ok) {
      setNotice(`Updated ESP32 node "${deviceId}".`);
      setTimeout(() => setNotice(null), 3500);
      loadIot();
    }
  };

  const cardClass = isDark
    ? 'bg-[#0d192b] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
            <Cpu className="w-6 h-6 text-emerald-500" />
            <span>ESP32 IoT Fleet &amp; Live Sensor Monitoring</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Real ESP32 telemetry nodes synced with MySQL sensor_readings ({totals.hardwareReadings.toLocaleString('en-IN')} live hardware packets).
          </p>
        </div>

        <button
          type="button"
          onClick={loadIot}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Telemetry</span>
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-semibold">
          {notice}
        </div>
      )}

      {/* Devices Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {devices.length === 0 && !loading ? (
          <div className={`p-6 rounded-3xl border text-xs text-slate-400 ${cardClass}`}>
            No IoT devices registered or detected in sensor_readings yet.
          </div>
        ) : (
          devices.map((dev) => (
            <div key={dev.device_id} className={`p-5 rounded-3xl border space-y-3 ${cardClass}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-black text-base flex items-center gap-2">
                    <span>{dev.device_name}</span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                        dev.health === 'ONLINE'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : dev.health === 'STALE'
                          ? 'bg-amber-500/15 text-amber-400'
                          : 'bg-rose-500/15 text-rose-400'
                      }`}
                    >
                      {dev.health}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    ID: {dev.device_id} • {dev.connection_mode} • {dev.readingCount.toLocaleString('en-IN')} readings
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => updateDevice(dev.device_id, { isActive: !dev.isActive })}
                  className={`px-3 py-1 rounded-lg text-[10px] font-bold border ${
                    dev.isActive
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  {dev.isActive ? 'ENABLED' : 'DISABLED'}
                </button>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={editingZone[dev.device_id] ?? ''}
                  onChange={(e) => setEditingZone((p) => ({ ...p, [dev.device_id]: e.target.value }))}
                  placeholder="Assign farm zone (e.g. Zone 1 - North Plot)"
                  className={`flex-1 p-2 rounded-xl border text-xs ${
                    isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => updateDevice(dev.device_id, { zoneLabel: editingZone[dev.device_id] || '' })}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs"
                >
                  <Save className="w-3.5 h-3.5" /> Save
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Latest Telemetry Table */}
      <div className={`p-5 rounded-3xl border overflow-x-auto space-y-3 ${cardClass}`}>
        <div className="flex items-center gap-2 font-extrabold text-sm">
          <Activity className="w-4 h-4 text-emerald-500" />
          <span>Recent MySQL Telemetry Packets (Latest 30)</span>
        </div>

        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-700/40 text-slate-400 font-mono uppercase text-[10px]">
              <th className="py-2.5">Device</th>
              <th className="py-2.5">Source</th>
              <th className="py-2.5 text-center">Air Temp / Hum</th>
              <th className="py-2.5 text-center">Soil Moisture</th>
              <th className="py-2.5 text-center">Rain / pH</th>
              <th className="py-2.5 text-right">Recorded At</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/40 font-mono text-[11px]">
            {readings.map((r) => (
              <tr key={r.id}>
                <td className="py-2.5">{r.device_id}</td>
                <td className="py-2.5">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] ${
                      r.is_live_hardware === 1
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {r.is_live_hardware === 1 ? 'HARDWARE' : 'SIMULATED'} ({r.connection_mode})
                  </span>
                </td>
                <td className="py-2.5 text-center">
                  {r.dht22_temp_c ?? '--'}°C / {r.dht22_humidity_pct ?? '--'}%
                </td>
                <td className="py-2.5 text-center text-emerald-400 font-bold">
                  {r.soil_moisture_pct ?? '--'}% ({r.soil_condition || '--'})
                </td>
                <td className="py-2.5 text-center">
                  {r.rain_detected ? 'RAIN' : 'DRY'} • pH {r.ph_value ?? '--'}
                </td>
                <td className="py-2.5 text-right text-slate-400">
                  {r.created_at ? new Date(r.created_at).toLocaleString('en-IN') : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

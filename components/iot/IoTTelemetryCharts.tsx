'use client';

import React, { useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ReferenceArea,
} from 'recharts';
import {
  Thermometer,
  Droplets,
  CloudRain,
  FlaskConical,
  Gauge,
  Clock,
  Layers,
  Sparkles,
} from 'lucide-react';

interface TelemetryPoint {
  timestamp: string;
  time: string;
  dht22Temp: number | null;
  dht22Humidity: number | null;
  probeTemp: number | null;
  rainDetected: number | null;
  rainRawAdc: number | null;
  phValue: number | null;
  phRawAdc?: number | null;
  phStatus: string | null;
  soilMoisture: number | null;
  soilMoistureRawAdc?: number | null;
  soilCondition: string | null;
  isLiveHardware: boolean;
}

interface IoTTelemetryChartsProps {
  data: TelemetryPoint[];
  currentRange: '1h' | '24h' | '7d' | '30d';
  onRangeChange: (range: '1h' | '24h' | '7d' | '30d') => void;
  isLoading?: boolean;
}

export default function IoTTelemetryCharts({
  data,
  currentRange,
  onRangeChange,
  isLoading = false,
}: IoTTelemetryChartsProps) {
  const [activeTab, setActiveTab] = useState<'all' | 'temp' | 'hum' | 'probe' | 'rain' | 'moisture' | 'ph'>('all');

  // Custom Dark Tooltip
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="p-3 rounded-xl bg-slate-900/95 border border-slate-700/80 shadow-2xl backdrop-blur-md text-xs font-mono">
          <div className="text-slate-400 font-bold mb-2 pb-1 border-b border-slate-800 flex items-center justify-between gap-3">
            <span>{label}</span>
            {payload[0]?.payload?.isLiveHardware && (
              <span className="text-[10px] text-emerald-400 px-1.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-800">
                LIVE HARDWARE
              </span>
            )}
          </div>
          <div className="space-y-1.5">
            {payload.map((entry: any, index: number) => (
              <div key={index} className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5" style={{ color: entry.color }}>
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                  <span>{entry.name}:</span>
                </span>
                <span className="font-bold text-white">
                  {entry.value != null ? entry.value : '--'} {entry.unit || ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      );
    }
    return null;
  };

  const hasData = data && data.length > 0;
  const hasValidTempData = hasData && data.some((d) => d.dht22Temp != null);
  const hasValidHumData = hasData && data.some((d) => d.dht22Humidity != null);
  const hasValidProbeData = hasData && data.some((d) => d.probeTemp != null);
  const hasValidRainData = hasData && data.some((d) => d.rainDetected != null || d.rainRawAdc != null);
  const hasValidMoistureData = hasData && data.some((d) => d.soilMoisture != null);
  const hasValidPhData = hasData && data.some((d) => d.phValue != null);

  return (
    <div className="space-y-6">
      {/* Historical Data Notice */}
      <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-100 border border-slate-300 text-xs text-slate-700">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded font-mono font-bold bg-slate-800 text-white text-[10px]">
            HISTORY ARCHIVE
          </span>
          <span className="font-semibold">
            Historical database records over time. Distinct from real-time live sensor telemetry.
          </span>
        </div>
        <span className="text-[11px] font-mono text-slate-500 hidden sm:inline">
          Preserved Stored Readings
        </span>
      </div>

      {/* Chart Navigation & Time Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-3xl bg-white border border-slate-200/90 shadow-xs">
        {/* Sensor Graph Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
              activeTab === 'all'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            All 6 Graphs
          </button>
          <button
            onClick={() => setActiveTab('temp')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1 ${
              activeTab === 'temp'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Thermometer className="w-3.5 h-3.5" />
            <span>Temperature</span>
          </button>
          <button
            onClick={() => setActiveTab('hum')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1 ${
              activeTab === 'hum'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Droplets className="w-3.5 h-3.5" />
            <span>Humidity</span>
          </button>
          <button
            onClick={() => setActiveTab('probe')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1 ${
              activeTab === 'probe'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>Soil Temp</span>
          </button>
          <button
            onClick={() => setActiveTab('rain')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1 ${
              activeTab === 'rain'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <CloudRain className="w-3.5 h-3.5" />
            <span>Rain Detection</span>
          </button>
          <button
            onClick={() => setActiveTab('moisture')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1 ${
              activeTab === 'moisture'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Droplets className="w-3.5 h-3.5" />
            <span>Soil Moisture</span>
          </button>
          <button
            onClick={() => setActiveTab('ph')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1 ${
              activeTab === 'ph'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>pH of the Soil</span>
          </button>
        </div>

        {/* Time Filter Buttons: 1h, 24h, 7d, 30d */}
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-100 text-xs font-bold shrink-0 self-start sm:self-auto">
          {(['1h', '24h', '7d', '30d'] as const).map((r) => (
            <button
              key={r}
              onClick={() => onRangeChange(r)}
              className={`px-3 py-1.5 rounded-xl transition-all ${
                currentRange === r
                  ? 'bg-white text-emerald-800 shadow-2xs font-extrabold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {r.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {!hasData && !isLoading && (
        <div className="p-12 text-center rounded-3xl bg-white border border-slate-200">
          <Clock className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">No Historical Telemetry In Window</h3>
          <p className="text-xs text-slate-500 mt-1">
            Data will populate as soon as your hardware or test telemetry is submitted.
          </p>
        </div>
      )}

      {/* GRAPH 1: Temperature — DHT22 */}
      {(activeTab === 'all' || activeTab === 'temp') && (
        <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  1. Temperature — DHT22 Ambient Canopy
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Canopy air thermal profile measured via digital single-wire bus
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-mono font-bold">
              <span className="flex items-center gap-1.5 text-amber-600">
                <span className="w-3 h-1 bg-amber-500 rounded" />
                <span>Ambient Air (°C)</span>
              </span>
            </div>
          </div>

          {!hasValidTempData ? (
            <div className="h-64 w-full flex flex-col items-center justify-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center">
              <Thermometer className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-xs font-bold text-slate-600">No DHT22 Air Temperature history in this time range.</p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dhtTempGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#d97706" fontSize={11} unit="°C" domain={['auto', 'auto']} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="dht22Temp"
                    name="Temperature"
                    unit="°C"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    fill="url(#dhtTempGrad)"
                    connectNulls={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* GRAPH 2: Humidity — DHT22 */}
      {(activeTab === 'all' || activeTab === 'hum') && (
        <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  2. Humidity — DHT22 Relative Atmospheric Humidity
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Capacitive substrate relative humidity sensor trend line
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-mono font-bold">
              <span className="flex items-center gap-1.5 text-cyan-600">
                <span className="w-3 h-1 bg-cyan-500 rounded" />
                <span>Relative Humidity (%)</span>
              </span>
            </div>
          </div>

          {!hasValidHumData ? (
            <div className="h-64 w-full flex flex-col items-center justify-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center">
              <Droplets className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-xs font-bold text-slate-600">No DHT22 Humidity history in this time range.</p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dhtHumGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#0891b2" fontSize={11} unit="%" domain={[0, 100]} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="dht22Humidity"
                    name="Humidity"
                    unit="%"
                    stroke="#06b6d4"
                    strokeWidth={2.5}
                    fill="url(#dhtHumGrad)"
                    connectNulls={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* GRAPH 3: Temperature in the Soil (DS18B20 1-Wire) */}
      {(activeTab === 'all' || activeTab === 'probe') && (
        <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-500" />
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  3. Probe Temperature (DS18B20 1-Wire)
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Sub-surface DS18B20 probe temperature trend line
              </p>
            </div>
            <div className="text-xs font-mono font-bold text-teal-700 bg-teal-50 px-3 py-1 rounded-xl">
              1-Wire Digital Bus • GPIO4
            </div>
          </div>

          {!hasValidProbeData ? (
            <div className="h-60 w-full flex flex-col items-center justify-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center">
              <Gauge className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-xs font-bold text-slate-600">Probe Temperature Unavailable in this window (DS18B20 readings are null).</p>
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="probeGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0d9488" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#0d9488" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#0f766e" fontSize={11} unit="°C" domain={['auto', 'auto']} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="probeTemp"
                    name="Probe Temp"
                    unit="°C"
                    stroke="#0d9488"
                    strokeWidth={2.5}
                    fill="url(#probeGrad)"
                    connectNulls={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* GRAPH 4: Rain Detection */}
      {(activeTab === 'all' || activeTab === 'rain') && (
        <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  4. Rain Detection — Precipitation Events
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Digital rain trigger (1 = Rain Detected, 0 = No Rain) & raw FC-37 ADC
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono font-bold">
              <span className="text-blue-600">Rain (0/1)</span>
              <span className="text-slate-400">|</span>
              <span className="text-indigo-600">Raw ADC (0-4095)</span>
            </div>
          </div>

          {!hasValidRainData ? (
            <div className="h-60 w-full flex flex-col items-center justify-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center">
              <CloudRain className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-xs font-bold text-slate-600">No Rain sensor readings in this time range.</p>
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis yAxisId="det" stroke="#2563eb" fontSize={11} domain={[0, 1]} ticks={[0, 1]} tickLine={false} />
                  <YAxis yAxisId="raw" orientation="right" stroke="#4f46e5" fontSize={11} domain={[0, 4095]} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar yAxisId="det" dataKey="rainDetected" name="Rain Detected" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={16} />
                  <Line yAxisId="raw" type="monotone" dataKey="rainRawAdc" name="Rain Raw ADC" stroke="#6366f1" strokeWidth={1.5} dot={false} connectNulls={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* GRAPH 6: pH of the Soil with Disconnection Empty State */}
      {(activeTab === 'all' || activeTab === 'ph') && (
        <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  6. pH of the Soil — Chemical Potential
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Calibrated electrochemical electrode potential plotted against optimal crop pH bands
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono font-bold">
              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700">Acidic (&lt;6.5)</span>
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">Optimal (6.5–7.5)</span>
              <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-700">Alkaline (&gt;7.5)</span>
            </div>
          </div>

          {!hasValidPhData ? (
            <div className="h-60 w-full flex flex-col items-center justify-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center">
              <FlaskConical className="w-10 h-10 text-slate-300 mb-2 stroke-[1.5]" />
              <h4 className="text-sm font-bold text-slate-700">Calibrated pH History Unavailable</h4>
              <p className="text-xs text-slate-500 max-w-sm mt-1">
                No calibrated pH measurements (`ph_value`) exist in this window. Calibration Required or sensor disconnected; no fabricated points are plotted.
              </p>
              <span className="mt-3 px-3 py-1 rounded-full text-[11px] font-mono font-bold bg-amber-100 text-amber-800">
                CALIBRATION REQUIRED / NO VALID PH DATA
              </span>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="phGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#059669" fontSize={11} unit=" pH" domain={[0, 14]} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  
                  {/* Reference Zones */}
                  <ReferenceArea y1={6.5} y2={7.5} fill="#10b981" fillOpacity={0.12} stroke="#10b981" strokeDasharray="3 3" />
                  <ReferenceLine y={7.0} stroke="#059669" strokeDasharray="4 4" label={{ value: 'Neutral (7.0)', fill: '#059669', fontSize: 10 }} />

                  <Area
                    type="monotone"
                    dataKey="phValue"
                    name="Soil pH"
                    unit="pH"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fill="url(#phGrad)"
                    connectNulls={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* GRAPH 5: Volumetric Soil Moisture (%) */}
      {(activeTab === 'all' || activeTab === 'moisture') && (
        <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  5. Volumetric Soil Moisture (% VWC) Over Time
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Capacitive root zone water content dynamics with irrigation trigger zones
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono font-bold">
              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700">Dry (&lt;30%)</span>
              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-700">Low (30-45%)</span>
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">Target (45-70%)</span>
            </div>
          </div>

          {!hasValidMoistureData ? (
            <div className="h-64 w-full flex flex-col items-center justify-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-6 text-center">
              <Droplets className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-xs font-bold text-slate-600">No Soil Moisture readings in this time range.</p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="moistGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#0891b2" fontSize={11} unit="%" domain={[0, 100]} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />

                  {/* Target Band */}
                  <ReferenceArea y1={45} y2={70} fill="#10b981" fillOpacity={0.12} stroke="#10b981" strokeDasharray="3 3" />
                  <ReferenceLine y={45} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: 'Low Threshold (45%)', fill: '#f59e0b', fontSize: 10 }} />
                  <ReferenceLine y={30} stroke="#ef4444" strokeDasharray="4 4" label={{ value: 'Critical Dry (30%)', fill: '#ef4444', fontSize: 10 }} />

                  <Area
                    type="monotone"
                    dataKey="soilMoisture"
                    name="Soil Moisture"
                    unit="%"
                    stroke="#0891b2"
                    strokeWidth={2.5}
                    fill="url(#moistGrad)"
                    connectNulls={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

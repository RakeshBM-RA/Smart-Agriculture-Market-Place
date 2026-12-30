'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import SensorCard from '@/components/iot/SensorCard';
import IoTDashboardSummary from '@/components/iot/IoTDashboardSummary';
import IoTTelemetryCharts from '@/components/iot/IoTTelemetryCharts';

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

export default function FarmerIoTPage() {
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('esp32-agri-01');
  const [liveData, setLiveData] = useState<any>(null);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [currentRange, setCurrentRange] = useState<'1h' | '24h' | '7d' | '30d'>('24h');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const liveInFlightRef = useRef(false);
  const historyInFlightRef = useRef(false);
  const lastSeenRecordIdRef = useRef<number | null>(null);

  const fetchHistoryData = useCallback(async (range: '1h' | '24h' | '7d' | '30d', deviceId: string) => {
    if (historyInFlightRef.current) return;
    historyInFlightRef.current = true;
    try {
      const res = await fetch(
        `/api/iot/history?deviceId=${encodeURIComponent(deviceId)}&range=${range}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          setHistoryData(json.data);
        }
      }
    } catch (err) {
      console.error('Failed to fetch history telemetry:', err);
    } finally {
      historyInFlightRef.current = false;
    }
  }, []);

  const fetchLiveData = useCallback(async () => {
    if (liveInFlightRef.current) return;
    liveInFlightRef.current = true;
    try {
      const res = await fetch(
        `/api/iot/live?deviceId=${encodeURIComponent(selectedDeviceId)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setLiveData(json);
          setFetchError(null);
          if (json.recordId != null && json.recordId !== lastSeenRecordIdRef.current) {
            lastSeenRecordIdRef.current = json.recordId;
            fetchHistoryData(currentRange, selectedDeviceId);
          }
        }
      } else {
        setFetchError(`Backend returned HTTP status ${res.status}`);
      }
    } catch (err: any) {
      console.error('Failed to fetch live telemetry:', err);
      setFetchError(err.message || 'Network error fetching live telemetry');
    } finally {
      liveInFlightRef.current = false;
    }
  }, [selectedDeviceId, currentRange, fetchHistoryData]);

  const refreshAll = async () => {
    setIsRefreshing(true);
    await Promise.all([fetchLiveData(), fetchHistoryData(currentRange, selectedDeviceId)]);
    setIsRefreshing(false);
  };

  useEffect(() => {
    setIsLoading(true);
    Promise.all([fetchLiveData(), fetchHistoryData(currentRange, selectedDeviceId)]).finally(() => {
      setIsLoading(false);
    });
  }, [fetchLiveData, fetchHistoryData, currentRange, selectedDeviceId]);

  // Reliable 4s polling loop without overlapping requests
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchLiveData();
    }, 4000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchLiveData]);

  const sensors = liveData?.sensors;

  return (
    <div className="space-y-6 min-h-screen bg-gradient-to-br from-sky-50/60 via-teal-50/30 to-emerald-50/40 p-4 sm:p-6 lg:p-8 rounded-3xl border border-sky-100/60 shadow-xs">
      {/* 1. Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-emerald-800">
            <span
              className={`w-2 h-2 rounded-full ${
                liveData?.connectionStatus === 'ONLINE'
                  ? 'bg-emerald-500 animate-pulse'
                  : liveData?.connectionStatus === 'DELAYED'
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
              }`}
            />
            <span>LIVE IOT TELEMETRY • MYSQL REAL HARDWARE RECORDS</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            IoT Multi-Sensor Monitoring Platform
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Direct ESP32 Wi-Fi HTTP telemetry: DHT22 (GPIO21), DS18B20 (GPIO4), FC-37 Rain (GPIO35), Soil Moisture (GPIO34), Soil pH (GPIO32).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {Array.isArray(liveData?.availableDevices) && liveData.availableDevices.length > 0 && (
            <select
              value={selectedDeviceId}
              onChange={(e) => {
                lastSeenRecordIdRef.current = null;
                setSelectedDeviceId(e.target.value);
              }}
              aria-label="Select Hardware Device"
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-800 text-xs font-bold shadow-2xs"
            >
              {liveData.availableDevices.map((d: any) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.deviceId} ({d.deviceName})
                </option>
              ))}
            </select>
          )}

          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
              autoRefresh
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${autoRefresh ? 'bg-emerald-500 animate-ping' : 'bg-slate-400'}`} />
            <span>Auto-Refresh: {autoRefresh ? 'ON (4s)' : 'PAUSED'}</span>
          </button>

          <button
            onClick={refreshAll}
            disabled={isRefreshing}
            className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>

          <Link
            href="/farmer/iot-alerts"
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold transition-colors"
          >
            System Alerts
          </Link>
        </div>
      </div>

      {/* 2. Error Alert Banner */}
      {fetchError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Telemetry Bus Notice: {fetchError}. Ensure server is running on port 3000.</span>
          </div>
          <button
            onClick={() => refreshAll()}
            className="px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shrink-0 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* 3. Top Summary KPI Banner */}
      <IoTDashboardSummary
        connectionStatus={liveData?.connectionStatus || 'OFFLINE'}
        isLiveHardware={Boolean(liveData?.isLiveHardware)}
        dataSource={liveData?.dataSource || 'Awaiting Hardware Telemetry'}
        connectionMode={liveData?.connectionMode}
        deviceId={liveData?.deviceId}
        deviceName={liveData?.deviceName}
        firmwareVersion={liveData?.firmwareVersion}
        uptimeMs={liveData?.uptimeMs}
        signalRssi={liveData?.signalRssi}
        batteryPct={liveData?.batteryPct}
        lastUpdated={liveData?.lastUpdatedRelative || 'Never'}
        lastReceivedIso={liveData?.lastUpdated || null}
        connectedSensorsCount={liveData?.connectedSensorsCount ?? 0}
        totalSensorsCount={liveData?.totalSensorsCount ?? 6}
        temperatureC={sensors?.temperature?.value ?? null}
        humidityPct={sensors?.humidity?.value ?? null}
        soilMoisturePct={sensors?.soilMoisture?.value ?? null}
        soilCondition={sensors?.soilMoisture?.condition ?? null}
        soilPh={sensors?.phSoil?.value ?? null}
        phStatus={sensors?.phSoil?.phStatus ?? null}
        rainRawValue={sensors?.rainDetection?.rawValue ?? null}
        onRefresh={refreshAll}
        isRefreshing={isRefreshing}
      />

      {/* 4. Six Dedicated Hardware Sensor Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3 sm:gap-4">
        {/* SENSOR 1: Air Temperature — DHT22 */}
        <SensorCard
          sensorType="temperature"
          title="Air Temperature"
          subtitle="DHT22 (GPIO21)"
          primaryValue={sensors?.temperature?.value ?? null}
          primaryUnit="°C"
          lastKnownValue={sensors?.temperature?.lastKnown ?? null}
          sensorStatus={sensors?.temperature?.status || 'NO DATA'}
          lastUpdated={sensors?.temperature?.lastTimestampRelative || liveData?.lastUpdatedRelative || 'Never'}
          calibrationNotes="dht22_temp_c"
        />

        {/* SENSOR 2: Air Humidity — DHT22 */}
        <SensorCard
          sensorType="humidity"
          title="Humidity"
          subtitle="DHT22 (GPIO21)"
          primaryValue={sensors?.humidity?.value ?? null}
          primaryUnit="%"
          lastKnownValue={sensors?.humidity?.lastKnown ?? null}
          sensorStatus={sensors?.humidity?.status || 'NO DATA'}
          lastUpdated={sensors?.humidity?.lastTimestampRelative || liveData?.lastUpdatedRelative || 'Never'}
          calibrationNotes="dht22_humidity_pct"
        />

        {/* SENSOR 3: Probe Temperature — DS18B20 */}
        <SensorCard
          sensorType="temperatureSoil"
          title="Probe Temperature"
          subtitle="DS18B20 (GPIO4)"
          primaryValue={sensors?.temperatureSoil?.value ?? null}
          primaryUnit="°C"
          lastKnownValue={sensors?.temperatureSoil?.lastKnown ?? null}
          sensorStatus={sensors?.temperatureSoil?.status || 'UNAVAILABLE'}
          lastUpdated={sensors?.temperatureSoil?.lastTimestampRelative || liveData?.lastUpdatedRelative || 'Never'}
          calibrationNotes="probe_temp_c"
        />

        {/* SENSOR 4: Rain Detection — FC-37 */}
        <SensorCard
          sensorType="rain"
          title="Rain Detection"
          subtitle="FC-37 (GPIO35)"
          primaryValue={
            sensors?.rainDetection?.rawValue != null
              ? sensors.rainDetection.rawValue === 1
                ? 'Rain Detected'
                : 'No Rain'
              : null
          }
          lastKnownValue={sensors?.rainDetection?.lastKnown ?? null}
          sensorStatus={sensors?.rainDetection?.status || 'NO DATA'}
          rawAdc={sensors?.rainDetection?.rawAdc ?? null}
          lastUpdated={sensors?.rainDetection?.lastTimestampRelative || liveData?.lastUpdatedRelative || 'Never'}
          calibrationNotes={`rain_detected=${sensors?.rainDetection?.rawValue ?? 'null'}`}
        />

        {/* SENSOR 5: Soil Moisture */}
        <SensorCard
          sensorType="soilMoisture"
          title="Soil Moisture"
          subtitle="Soil Sensor (GPIO34)"
          primaryValue={sensors?.soilMoisture?.value ?? null}
          primaryUnit="%"
          lastKnownValue={sensors?.soilMoisture?.lastKnown ?? null}
          condition={sensors?.soilMoisture?.condition ?? null}
          sensorStatus={sensors?.soilMoisture?.status || 'NO DATA'}
          rawAdc={sensors?.soilMoisture?.rawAdc ?? null}
          lastUpdated={sensors?.soilMoisture?.lastTimestampRelative || liveData?.lastUpdatedRelative || 'Never'}
          calibrationNotes="soil_moisture_pct"
        />

        {/* SENSOR 6: pH of the Soil */}
        <SensorCard
          sensorType="ph"
          title="Soil pH"
          subtitle="pH Probe (GPIO32)"
          primaryValue={sensors?.phSoil?.value ?? null}
          primaryUnit="pH"
          lastKnownValue={sensors?.phSoil?.lastKnown ?? null}
          condition={sensors?.phSoil?.phStatus ?? null}
          sensorStatus={sensors?.phSoil?.status || 'UNAVAILABLE'}
          rawAdc={sensors?.phSoil?.rawAdc ?? null}
          lastUpdated={sensors?.phSoil?.lastTimestampRelative || liveData?.lastUpdatedRelative || 'Never'}
          calibrationNotes={sensors?.phSoil?.notes || 'ph_value / ph_status'}
        />
      </div>

      {/* 5. Historical Time-Series Graphs */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-black text-slate-900 tracking-tight">
            Historical Telemetry Archive (MySQL)
          </h2>
          <span className="text-xs font-mono text-slate-500">
            {historyData.length} Real Hardware Readings in View
          </span>
        </div>

        <IoTTelemetryCharts
          data={historyData}
          currentRange={currentRange}
          onRangeChange={(range) => setCurrentRange(range)}
          isLoading={isLoading}
        />
      </div>

      {/* 6. Real Device Metadata & HTTP Endpoint Diagnostics */}
      <div className="p-6 rounded-3xl bg-slate-900 text-white border border-slate-800 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono text-xs font-bold border border-emerald-500/30">
                HARDWARE DIAGNOSTICS
              </span>
              <span className="text-xs text-slate-400 font-mono">
                {liveData?.connectionMode || 'WIFI_HTTP'} • Firmware {liveData?.firmwareVersion || 'Unavailable'}
              </span>
            </div>
            <h3 className="text-lg font-bold text-white mt-1">
              {liveData?.deviceName || 'ESP32 Precision Station'} ({liveData?.deviceId || selectedDeviceId})
            </h3>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-mono font-bold ${
              liveData?.connectionStatus === 'ONLINE'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : liveData?.connectionStatus === 'DELAYED'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
            }`}
          >
            {liveData?.connectionStatus || 'OFFLINE'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-mono">
          <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 space-y-1">
            <span className="text-slate-400 block text-[11px]">Device Signal & Uptime</span>
            <div className="text-sm font-bold text-white">
              RSSI: {liveData?.signalRssi != null ? `${liveData.signalRssi} dBm` : 'Unavailable'}
            </div>
            <div className="text-slate-300">
              Uptime: {formatUptime(liveData?.uptimeMs)}
            </div>
            <div className="text-slate-400 pt-0.5">
              {liveData?.batteryPct != null ? `Battery: ${liveData.batteryPct}%` : 'Battery Data Unavailable'}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 space-y-1">
            <span className="text-slate-400 block text-[11px]">Last Telemetry Timestamp</span>
            <div className="text-white font-bold text-sm">
              {liveData?.lastUpdatedRelative || 'Never'}
            </div>
            <p className="text-[11px] text-slate-400 pt-1">
              {liveData?.lastUpdated ? new Date(liveData.lastUpdated).toLocaleString() : 'No records found in MySQL.'}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 space-y-1">
            <span className="text-slate-400 block text-[11px]">HTTP POST Ingestion Endpoint</span>
            <div className="text-emerald-400 font-bold text-sm">/api/iot/telemetry</div>
            <p className="text-[11px] text-slate-400 pt-1">
              Accepts ESP32 JSON packets directly into MySQL `sensor_readings` table without synthetic defaults.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

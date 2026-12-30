'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import SensorCard from '@/components/iot/SensorCard';
import IoTDashboardSummary from '@/components/iot/IoTDashboardSummary';
import IoTTelemetryCharts from '@/components/iot/IoTTelemetryCharts';

export default function SensorsPage() {
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('esp32-agri-01');
  const [liveData, setLiveData] = useState<any>(null);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [currentRange, setCurrentRange] = useState<'1h' | '24h' | '7d' | '30d'>('24h');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);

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
        if (json.success && Array.isArray(json.data)) setHistoryData(json.data);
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
          if (json.recordId != null && json.recordId !== lastSeenRecordIdRef.current) {
            lastSeenRecordIdRef.current = json.recordId;
            fetchHistoryData(currentRange, selectedDeviceId);
          }
        }
      }
    } catch (err) {
      console.error('Failed to fetch live telemetry:', err);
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

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(fetchLiveData, 4000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchLiveData]);

  const sensors = liveData?.sensors;

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs font-mono font-bold">
              ESP32 WIFI_HTTP HARDWARE TELEMETRY
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
            Real-Time Agricultural Sensor Telemetry
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Precision monitoring for DHT22 (GPIO21), DS18B20 Probe (GPIO4), FC-37 Rain (GPIO35), Soil Moisture (GPIO34), and Soil pH (GPIO32).
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {Array.isArray(liveData?.availableDevices) && liveData.availableDevices.length > 0 && (
            <select
              value={selectedDeviceId}
              onChange={(e) => {
                lastSeenRecordIdRef.current = null;
                setSelectedDeviceId(e.target.value);
              }}
              aria-label="Select Hardware Device"
              className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-800 text-xs font-bold shadow-2xs"
            >
              {liveData.availableDevices.map((d: any) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.deviceId}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
              autoRefresh
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${autoRefresh ? 'bg-emerald-500 animate-ping' : 'bg-slate-400'}`} />
            <span>{autoRefresh ? 'Live Polling (4s)' : 'Polling Paused'}</span>
          </button>

          <button
            onClick={refreshAll}
            disabled={isRefreshing}
            className="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 shadow-2xs"
            title="Refresh Data"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3 sm:gap-4">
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

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-black text-slate-900 tracking-tight">
            Continuous Telemetry Graphs
          </h2>
          <span className="text-xs font-mono text-slate-500">
            {historyData.length} Stored Readings in View
          </span>
        </div>

        <IoTTelemetryCharts
          data={historyData}
          currentRange={currentRange}
          onRangeChange={(range) => setCurrentRange(range)}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
}

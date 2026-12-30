'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  Info,
  RefreshCw,
} from 'lucide-react';

interface RichSystemAlert {
  id: string;
  title: string;
  severity: 'CRITICAL' | 'WARNING' | 'NORMAL' | 'INFORMATION';
  sensorName: string;
  actualReading: string;
  configuredThreshold: string;
  fieldZone: string;
  timestamp: string;
  description: string;
  recommendedAction: string;
}

export default function IoTAlertsPage() {
  const [liveIot, setLiveIot] = useState<any>(null);
  const [severityFilter, setSeverityFilter] = useState<'ALL' | 'CRITICAL' | 'WARNING' | 'NORMAL' | 'INFORMATION'>('ALL');
  const [loading, setLoading] = useState(true);
  const inFlightRef = useRef(false);

  const fetchAlerts = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const res = await fetch('/api/iot/live?deviceId=esp32-agri-01', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data?.success) setLiveIot(data);
      }
    } catch (err) {
      console.error('Failed to load IoT alerts telemetry:', err);
    } finally {
      setLoading(false);
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 4000);
    return () => clearInterval(interval);
  }, [fetchAlerts]);

  const sensors = liveIot?.sensors;
  const packetTime = liveIot?.lastUpdated
    ? `${new Date(liveIot.lastUpdated).toLocaleString()} (${liveIot.lastUpdatedRelative})`
    : 'No packets recorded';
  const isStale = liveIot?.connectionStatus !== 'ONLINE';
  const staleNote = isStale ? ` [${liveIot?.connectionStatus || 'OFFLINE'}]` : '';

  const alerts: RichSystemAlert[] = [];

  if (!liveIot || !sensors) {
    if (!loading) {
      alerts.push({
        id: 'no-device-data',
        title: 'No Real Hardware Telemetry Recorded',
        severity: 'INFORMATION',
        sensorName: 'ESP32 Precision Station (esp32-agri-01)',
        actualReading: 'No Data',
        configuredThreshold: 'HTTP POST /api/iot/telemetry',
        fieldZone: 'Registered Device Hub',
        timestamp: 'Never',
        description: 'No live ESP32 hardware packets exist in MySQL yet. Connect your ESP32 over Wi-Fi HTTP to stream sensor metrics.',
        recommendedAction: 'Verify ESP32 Wi-Fi credentials and server LAN IPv4 address on port 3000.',
      });
    }
  } else {
    // 1. Connectivity Alert
    alerts.push({
      id: 'connectivity-status',
      title:
        liveIot.connectionStatus === 'ONLINE'
          ? 'ESP32 Wi-Fi HTTP Telemetry Online'
          : liveIot.connectionStatus === 'DELAYED'
          ? 'ESP32 Telemetry Delayed (Stale Packet)'
          : 'ESP32 Station Offline',
      severity:
        liveIot.connectionStatus === 'ONLINE'
          ? 'NORMAL'
          : liveIot.connectionStatus === 'DELAYED'
          ? 'WARNING'
          : 'CRITICAL',
      sensorName: `${liveIot.deviceName || 'ESP32 Precision Station'} (${liveIot.deviceId})`,
      actualReading: `${
        liveIot.signalRssi != null ? `RSSI ${liveIot.signalRssi} dBm` : 'RSSI Unavailable'
      } • FW ${liveIot.firmwareVersion || 'Unavailable'}`,
      configuredThreshold: 'Online <= 25s | Offline > 180s',
      fieldZone: 'Wi-Fi HTTP Gateway',
      timestamp: packetTime,
      description:
        liveIot.connectionStatus === 'ONLINE'
          ? 'Real telemetry packets are being persisted directly into MySQL.'
          : 'Last received hardware readings are preserved below as stale until the next ESP32 packet arrives.',
      recommendedAction:
        liveIot.connectionStatus === 'ONLINE'
          ? 'Telemetry communication link is healthy.'
          : 'Check ESP32 power, Wi-Fi connectivity, and target host URL on port 3000.',
    });

    // 2. Soil Moisture
    const moistVal = sensors.soilMoisture?.value;
    if (moistVal != null) {
      const moistSeverity: RichSystemAlert['severity'] =
        moistVal < 20 ? 'CRITICAL' : moistVal < 45 ? 'WARNING' : 'NORMAL';
      alerts.push({
        id: 'soil-moisture-status',
        title: moistVal < 45 ? 'Low Soil Moisture Reading' : 'Soil Moisture Within Range',
        severity: moistSeverity,
        sensorName: 'Soil Moisture Sensor (GPIO34)',
        actualReading: `${moistVal}% (${sensors.soilMoisture.condition || 'Measured'})${staleNote}`,
        configuredThreshold: 'Target >= 45%',
        fieldZone: liveIot.deviceId,
        timestamp: packetTime,
        description: `Measured soil moisture is ${moistVal}% (Raw ADC: ${sensors.soilMoisture.rawAdc ?? 'N/A'}).`,
        recommendedAction:
          moistVal < 45
            ? 'Inspect soil block moisture and schedule irrigation if dry.'
            : 'Maintain regular irrigation schedule.',
      });
    }

    // 3. Rain Detection
    const rainVal = sensors.rainDetection?.rawValue;
    if (rainVal != null) {
      alerts.push({
        id: 'rain-status',
        title: rainVal === 1 ? 'Precipitation Detected' : 'No Rain Detected',
        severity: rainVal === 1 ? 'WARNING' : 'NORMAL',
        sensorName: 'FC-37 Rain Sensor (GPIO35)',
        actualReading: `${rainVal === 1 ? 'Rain Detected' : 'No Rain'} (Raw ADC: ${sensors.rainDetection.rawAdc ?? 'N/A'})${staleNote}`,
        configuredThreshold: '0 = No Rain | 1 = Rain Detected',
        fieldZone: liveIot.deviceId,
        timestamp: packetTime,
        description:
          rainVal === 1
            ? 'Active precipitation reported by FC-37 rain module.'
            : 'FC-37 rain sensor reports dry surface conditions.',
        recommendedAction:
          rainVal === 1
            ? 'Pause automated irrigation or open-field spraying.'
            : 'Dry conditions confirmed from latest telemetry packet.',
      });
    }

    // 4. DHT22 Air Temperature & Humidity
    const tempVal = sensors.temperature?.value;
    if (tempVal != null) {
      alerts.push({
        id: 'dht22-temp-status',
        title: tempVal > 35 ? 'Elevated Ambient Air Temperature' : 'Ambient Canopy Temperature Reading',
        severity: tempVal > 35 ? 'WARNING' : 'NORMAL',
        sensorName: 'DHT22 Sensor (GPIO21)',
        actualReading: `${tempVal}°C${sensors.humidity?.value != null ? ` / ${sensors.humidity.value}% RH` : ''}${staleNote}`,
        configuredThreshold: 'Optimal 15°C – 35°C',
        fieldZone: liveIot.deviceId,
        timestamp: packetTime,
        description: `Latest DHT22 packet reports ${tempVal}°C ambient air temperature.`,
        recommendedAction:
          tempVal > 35
            ? 'Consider midday ventilation or shade net protection for sensitive crops.'
            : 'Ambient thermal conditions within normal agronomic thresholds.',
      });
    }

    // 5. DS18B20 Probe Temperature
    if (sensors.temperatureSoil?.value == null) {
      alerts.push({
        id: 'probe-temp-unavailable',
        title: 'DS18B20 Probe Temperature Unavailable',
        severity: 'INFORMATION',
        sensorName: 'DS18B20 Temperature Probe (GPIO4)',
        actualReading: `Sensor Unavailable (null)${staleNote}`,
        configuredThreshold: 'Non-null 1-Wire reading',
        fieldZone: liveIot.deviceId,
        timestamp: packetTime,
        description: 'Latest ESP32 packet reported probe_temp_c: null. No fallback value is substituted.',
        recommendedAction: 'Check DS18B20 wiring, 4.7k pull-up resistor, and GPIO4 connection.',
      });
    }

    // 6. Soil pH Probe
    if (sensors.phSoil?.value == null) {
      alerts.push({
        id: 'ph-calibration-status',
        title:
          sensors.phSoil?.phStatus === 'calibration_required'
            ? 'Soil pH Sensor Calibration Required'
            : 'Soil pH Sensor Unavailable',
        severity: 'INFORMATION',
        sensorName: 'Analog pH Probe (GPIO32)',
        actualReading: `${
          sensors.phSoil?.phStatus === 'calibration_required' ? 'Calibration Required' : 'Sensor Unavailable'
        }${sensors.phSoil?.rawAdc != null ? ` (Raw ADC: ${sensors.phSoil.rawAdc})` : ''}${staleNote}`,
        configuredThreshold: 'Calibrated pH (0.0 – 14.0 pH)',
        fieldZone: liveIot.deviceId,
        timestamp: packetTime,
        description: 'ESP32 telemetry reported raw pH ADC without calibrated pH value; uncalibrated values are not fabricated.',
        recommendedAction: 'Calibrate the pH electrode using pH 4.0 and pH 7.0 buffer solutions in firmware.',
      });
    }
  }

  const filtered = alerts.filter((a) => (severityFilter === 'ALL' ? true : a.severity === severityFilter));

  const getSeverityStyle = (sev: RichSystemAlert['severity']) => {
    switch (sev) {
      case 'CRITICAL':
        return {
          badge: 'bg-red-100 text-red-900 border-red-300',
          border: 'border-red-300 hover:border-red-500',
          icon: <AlertCircle className="w-5 h-5 text-red-600" />,
        };
      case 'WARNING':
        return {
          badge: 'bg-amber-100 text-amber-900 border-amber-300',
          border: 'border-amber-300 hover:border-amber-500',
          icon: <AlertTriangle className="w-5 h-5 text-amber-600" />,
        };
      case 'NORMAL':
        return {
          badge: 'bg-emerald-100 text-emerald-900 border-emerald-300',
          border: 'border-emerald-300 hover:border-emerald-500',
          icon: <CheckCircle2 className="w-5 h-5 text-emerald-600" />,
        };
      case 'INFORMATION':
        return {
          badge: 'bg-sky-100 text-sky-900 border-sky-300',
          border: 'border-sky-300 hover:border-sky-500',
          icon: <Info className="w-5 h-5 text-sky-600" />,
        };
    }
  };

  return (
    <div className="space-y-6 min-h-screen bg-slate-50/80 p-4 sm:p-6 lg:p-8 rounded-3xl border border-slate-200/80 shadow-xs max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 bg-white p-5 rounded-2xl shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/farmer/iot"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Agro Weather & IoT System Alerts
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Generated strictly from real ESP32 MySQL telemetry (`{liveIot?.deviceId || 'esp32-agri-01'}`).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchAlerts}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
            title="Refresh Alerts"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <Link
            href="/farmer/iot"
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors shrink-0"
          >
            Live Telemetry Hub
          </Link>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        {(['ALL', 'CRITICAL', 'WARNING', 'NORMAL', 'INFORMATION'] as const).map((sev) => (
          <button
            key={sev}
            onClick={() => setSeverityFilter(sev)}
            className={`px-4 py-2 rounded-xl font-bold font-mono transition-all shrink-0 ${
              severityFilter === sev
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {sev === 'ALL' ? 'All Alerts' : sev}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {filtered.map((item) => {
          const style = getSeverityStyle(item.severity);

          return (
            <div
              key={item.id}
              className={`p-6 rounded-3xl bg-white border ${style.border} shadow-xs space-y-4 transition-all`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200 flex items-center justify-center shrink-0 shadow-2xs">
                    {style.icon}
                  </div>
                  <div>
                    <h3 className="font-extrabold text-base text-slate-900">{item.title}</h3>
                    <span className="text-xs text-slate-500 font-mono">
                      Sensor: <strong>{item.sensorName}</strong> • Zone: {item.fieldZone}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className={`text-[10px] font-mono font-bold uppercase px-3 py-1 rounded-full border ${style.badge}`}>
                    {item.severity}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">{item.timestamp}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70">
                  <span className="text-slate-400 block text-[10px] uppercase font-mono font-bold">
                    Actual Sensor Reading
                  </span>
                  <span className="font-black text-slate-900 font-mono text-base mt-0.5 block">
                    {item.actualReading}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/70">
                  <span className="text-slate-400 block text-[10px] uppercase font-mono font-bold">
                    Configured Agronomic Threshold
                  </span>
                  <span className="font-bold text-slate-700 font-mono text-xs mt-1 block">
                    {item.configuredThreshold}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-700 leading-relaxed font-medium">
                {item.description}
              </p>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-800 flex items-center gap-2">
                <strong className="text-slate-900 font-bold shrink-0">Farmer Action:</strong>
                <span>{item.recommendedAction}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

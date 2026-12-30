/**
 * Server-side Telemetry Request Tracker & Diagnostic Logger
 * Tracks actual incoming telemetry HTTP POST requests from ESP32/Python Bridge.
 * Will NOT count client-side browser polling requests.
 */

export interface TelemetryLogEntry {
  id: number;
  timestamp: string;
  deviceId: string;
  firmwareVersion?: string | null;
  uptimeMs?: number | null;
  connectionMode: string;
  isLiveHardware: boolean;
  httpStatus: number;
  readingId?: number;
  dht22Temp?: number | null;
  dht22Humidity?: number | null;
  probeTemp?: number | null;
  rainDetected?: number | null;
  rainRawAdc?: number | null;
  phValue?: number | null;
  phRawAdc?: number | null;
  phStatus?: string | null;
  soilMoisturePct?: number | null;
  soilMoistureRawAdc?: number | null;
  soilCondition?: string | null;
  batteryPct?: number | null;
  signalRssi?: number | null;
  error?: string | null;
  rawPayloadSnippet?: string;
}

interface TelemetryTrackerState {
  totalTelemetryRequests: number;
  lastRequestAt: string | null;
  lastDeviceId: string | null;
  lastConnectionMode: string | null;
  lastHttpStatus: number | null;
  lastResponseBody: any | null;
  lastReadingId: number | null;
  lastPayload: any | null;
  lastError: string | null;
  logs: TelemetryLogEntry[];
}

// Global declaration for Next.js hot-reload persistence
declare global {
  // eslint-disable-next-line no-var
  var __telemetryTrackerState: TelemetryTrackerState | undefined;
}

if (!global.__telemetryTrackerState) {
  global.__telemetryTrackerState = {
    totalTelemetryRequests: 0,
    lastRequestAt: null,
    lastDeviceId: null,
    lastConnectionMode: null,
    lastHttpStatus: null,
    lastResponseBody: null,
    lastReadingId: null,
    lastPayload: null,
    lastError: null,
    logs: [],
  };
}

const state = global.__telemetryTrackerState;

export const telemetryTracker = {
  recordSuccess(payload: any, readingId: number, responseData: any) {
    state.totalTelemetryRequests += 1;
    const nowIso = new Date().toISOString();
    state.lastRequestAt = nowIso;
    state.lastDeviceId = payload.device_id ?? payload.deviceId ?? null;
    state.lastConnectionMode = payload.connection_mode ?? payload.connectionMode ?? 'WIFI_HTTP';
    state.lastHttpStatus = 200;
    state.lastResponseBody = responseData;
    state.lastReadingId = readingId;
    state.lastPayload = payload;
    state.lastError = null;

    const logEntry: TelemetryLogEntry = {
      id: state.totalTelemetryRequests,
      timestamp: nowIso,
      deviceId: state.lastDeviceId ?? 'unknown',
      firmwareVersion: payload.firmware_version ?? payload.firmwareVersion ?? null,
      uptimeMs: payload.uptime_ms ?? payload.uptimeMs ?? null,
      connectionMode: state.lastConnectionMode ?? 'WIFI_HTTP',
      isLiveHardware: payload.is_live_hardware !== undefined ? Boolean(Number(payload.is_live_hardware)) : true,
      httpStatus: 200,
      readingId,
      dht22Temp: payload.dht22_temp_c ?? null,
      dht22Humidity: payload.dht22_humidity_pct ?? null,
      probeTemp: payload.probe_temp_c ?? null,
      rainDetected: payload.rain_detected ?? null,
      rainRawAdc: payload.rain_raw_adc ?? null,
      phValue: payload.ph_value ?? null,
      phRawAdc: payload.ph_raw_adc ?? null,
      phStatus: payload.ph_status ?? null,
      soilMoisturePct: payload.soil_moisture_pct ?? null,
      soilMoistureRawAdc: payload.soil_moisture_raw_adc ?? null,
      soilCondition: payload.soil_condition ?? null,
      batteryPct: payload.battery_pct ?? null,
      signalRssi: payload.signal_rssi ?? null,
      rawPayloadSnippet: JSON.stringify(payload).slice(0, 220),
    };

    state.logs.unshift(logEntry);
    if (state.logs.length > 30) {
      state.logs.pop();
    }
  },

  recordError(errorMsg: string, rawBody?: any) {
    state.totalTelemetryRequests += 1;
    const nowIso = new Date().toISOString();
    state.lastRequestAt = nowIso;
    state.lastHttpStatus = 500;
    state.lastError = errorMsg;

    const logEntry: TelemetryLogEntry = {
      id: state.totalTelemetryRequests,
      timestamp: nowIso,
      deviceId: rawBody?.device_id || 'unknown',
      connectionMode: rawBody?.connection_mode || 'unknown',
      isLiveHardware: false,
      httpStatus: 500,
      error: errorMsg,
      rawPayloadSnippet: rawBody ? JSON.stringify(rawBody).slice(0, 180) : undefined,
    };

    state.logs.unshift(logEntry);
    if (state.logs.length > 30) {
      state.logs.pop();
    }
  },

  getDiagnostics() {
    let connectionStatus: 'ONLINE' | 'DELAYED' | 'OFFLINE' = 'OFFLINE';
    if (state.lastRequestAt) {
      const elapsedMs = Date.now() - new Date(state.lastRequestAt).getTime();
      if (elapsedMs < 30000) {
        connectionStatus = 'ONLINE';
      } else if (elapsedMs < 180000) {
        connectionStatus = 'DELAYED';
      } else {
        connectionStatus = 'OFFLINE';
      }
    }

    return {
      totalTelemetryRequests: state.totalTelemetryRequests,
      lastRequestAt: state.lastRequestAt,
      lastDeviceId: state.lastDeviceId,
      connectionMode: state.lastConnectionMode,
      lastHttpStatus: state.lastHttpStatus,
      lastResponseBody: state.lastResponseBody,
      lastReadingId: state.lastReadingId,
      lastPayload: state.lastPayload,
      lastError: state.lastError,
      connectionStatus,
      recentLogs: state.logs,
    };
  },
};

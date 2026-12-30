'use client';

import React from 'react';
import {
  Thermometer,
  Droplets,
  CloudRain,
  FlaskConical,
  Gauge,
  Clock,
} from 'lucide-react';

export type SensorCardStatus =
  | 'LIVE'
  | 'DELAYED'
  | 'STALE'
  | 'OFFLINE'
  | 'NO DATA'
  | 'INVALID READING'
  | 'NOT_CONNECTED'
  | 'UNAVAILABLE'
  | 'CALIBRATION_REQUIRED';

export interface SensorCardProps {
  sensorType: 'temperature' | 'humidity' | 'temperatureSoil' | 'rain' | 'ph' | 'soilMoisture' | 'dht22' | 'tempProbe';
  title: string;
  subtitle: string;
  primaryValue: string | number | null;
  primaryUnit?: string;
  lastKnownValue?: string | number | null;
  sensorStatus: SensorCardStatus;
  lastUpdated?: string;
  calibrationNotes?: string;
  rawAdc?: number | null;
  condition?: string | null;
}

export default function SensorCard({
  sensorType,
  title,
  subtitle,
  primaryValue,
  primaryUnit = '',
  lastKnownValue,
  sensorStatus,
  lastUpdated = 'Never',
  calibrationNotes,
  rawAdc,
  condition,
}: SensorCardProps) {
  const config = {
    temperature: {
      icon: Thermometer,
      accentBg: 'bg-amber-50 text-amber-700 border-amber-200/60',
    },
    humidity: {
      icon: Droplets,
      accentBg: 'bg-cyan-50 text-cyan-700 border-cyan-200/60',
    },
    temperatureSoil: {
      icon: Gauge,
      accentBg: 'bg-teal-50 text-teal-700 border-teal-200/60',
    },
    rain: {
      icon: CloudRain,
      accentBg: 'bg-blue-50 text-blue-700 border-blue-200/60',
    },
    ph: {
      icon: FlaskConical,
      accentBg: 'bg-emerald-50 text-emerald-800 border-emerald-200/60',
    },
    soilMoisture: {
      icon: Droplets,
      accentBg: 'bg-emerald-50 text-emerald-700 border-emerald-200/60',
    },
    dht22: {
      icon: Thermometer,
      accentBg: 'bg-amber-50 text-amber-700 border-amber-200/60',
    },
    tempProbe: {
      icon: Gauge,
      accentBg: 'bg-teal-50 text-teal-700 border-teal-200/60',
    },
  }[sensorType] || {
    icon: Gauge,
    accentBg: 'bg-slate-50 text-slate-700 border-slate-200/60',
  };

  const Icon = config.icon;

  const isLive = sensorStatus === 'LIVE';
  const isDelayed = sensorStatus === 'DELAYED' || sensorStatus === 'STALE';
  const isCalibrationReq = sensorStatus === 'CALIBRATION_REQUIRED';
  const isUnavailable = sensorStatus === 'UNAVAILABLE' || sensorStatus === 'NOT_CONNECTED';
  const isInvalid = sensorStatus === 'INVALID READING';
  const isOffline = sensorStatus === 'OFFLINE';

  const displayValue = primaryValue != null ? primaryValue : lastKnownValue != null ? lastKnownValue : null;

  const badgeText = isLive
    ? 'LIVE'
    : isCalibrationReq
    ? 'CALIBRATION REQUIRED'
    : isUnavailable
    ? 'UNAVAILABLE'
    : isDelayed
    ? 'DELAYED (STALE)'
    : isInvalid
    ? 'INVALID'
    : isOffline
    ? 'OFFLINE (STALE)'
    : 'NO DATA';

  const badgeStyles = isLive
    ? 'bg-emerald-600 text-white font-extrabold shadow-sm'
    : isCalibrationReq
    ? 'bg-amber-600 text-white font-bold'
    : isUnavailable
    ? 'bg-slate-700 text-white font-bold'
    : isDelayed
    ? 'bg-amber-500 text-slate-950 font-bold'
    : isInvalid
    ? 'bg-rose-600 text-white font-bold'
    : isOffline
    ? 'bg-rose-700 text-white font-bold'
    : 'bg-slate-600 text-white font-bold';

  return (
    <div className="flex flex-col justify-between p-4 sm:p-5 rounded-2xl bg-white border border-slate-300 shadow-sm hover:shadow-md transition-all min-h-[220px]">
      <div>
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${config.accentBg} shadow-2xs`}>
              <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-black text-slate-900 leading-snug truncate" title={title}>
                {title}
              </h4>
              <p className="text-[11px] text-slate-600 font-medium truncate">
                {subtitle}
              </p>
            </div>
          </div>

          <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono tracking-wide shrink-0 ${badgeStyles}`}>
            {badgeText}
          </span>
        </div>

        <div className="my-2.5">
          {isCalibrationReq ? (
            <div className="py-1.5">
              <span className="text-lg sm:text-xl font-black font-mono text-amber-700 tracking-tight block">
                Calibration Required
              </span>
              {condition && (
                <div className="text-[11px] font-mono font-semibold text-amber-800 mt-1">
                  Status: {condition}
                </div>
              )}
              {rawAdc != null && (
                <div className="text-[11px] font-mono text-slate-600 mt-1">
                  Raw ADC: <strong className="text-slate-900">{rawAdc}</strong>
                </div>
              )}
            </div>
          ) : isUnavailable ? (
            <div className="py-2">
              <span className="text-lg sm:text-xl font-black font-mono text-slate-600 tracking-tight block">
                Sensor Unavailable
              </span>
              <span className="text-xs text-slate-500 font-medium mt-0.5 block">
                {lastKnownValue != null
                  ? `Last valid: ${lastKnownValue}${primaryUnit ? ` ${primaryUnit}` : ''}`
                  : 'Measurement reported null'}
              </span>
            </div>
          ) : isInvalid ? (
            <div className="py-2">
              <span className="text-xl sm:text-2xl font-black font-mono text-rose-600 tracking-tight block">
                INVALID READING
              </span>
              <span className="text-xs text-rose-600 font-medium mt-0.5 block">
                Signal out of physical bounds
              </span>
            </div>
          ) : displayValue != null && (isLive || isDelayed || isOffline) ? (
            <div>
              <div className="flex items-baseline gap-1 font-mono flex-wrap">
                <span className={`text-3xl font-black tracking-tight ${isLive ? 'text-slate-950' : 'text-slate-700'}`}>
                  {displayValue}
                </span>
                {primaryUnit && (
                  <span className="text-sm font-black text-slate-700">
                    {primaryUnit}
                  </span>
                )}
              </div>
              {!isLive && (
                <div className="text-[11px] font-mono font-bold text-amber-700 mt-0.5">
                  {isDelayed ? 'Delayed reading (stale)' : 'Disconnected — last received reading'}
                </div>
              )}
              {condition && (
                <div className="text-xs font-mono font-bold text-emerald-800 mt-1">
                  Condition: {condition}
                </div>
              )}
              {rawAdc != null && (
                <div className="text-[11px] font-mono text-slate-600 mt-1">
                  Raw ADC: <strong className="text-slate-800">{rawAdc}</strong>
                </div>
              )}
            </div>
          ) : (
            <div className="py-2">
              <span className="text-xl sm:text-2xl font-black font-mono text-slate-500 tracking-tight block">
                {isOffline ? 'OFFLINE' : 'NO DATA'}
              </span>
              <span className="text-xs text-slate-500 font-medium mt-0.5 block">
                {lastUpdated && lastUpdated !== 'Never' ? `Last seen: ${lastUpdated}` : 'No telemetry received yet'}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between text-xs font-semibold">
        <div className="flex items-center gap-1.5">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isLive
                ? 'bg-emerald-600 animate-pulse'
                : isCalibrationReq || isDelayed
                ? 'bg-amber-500'
                : isUnavailable
                ? 'bg-slate-500'
                : isInvalid
                ? 'bg-rose-600'
                : isOffline
                ? 'bg-rose-700'
                : 'bg-slate-400'
            }`}
          />
          <span
            className={
              isLive
                ? 'text-emerald-800 font-black'
                : isCalibrationReq || isDelayed
                ? 'text-amber-800 font-bold'
                : isUnavailable
                ? 'text-slate-700 font-bold'
                : isInvalid || isOffline
                ? 'text-rose-800 font-bold'
                : 'text-slate-600 font-bold'
            }
          >
            {isLive
              ? 'LIVE'
              : isCalibrationReq
              ? 'CAL. REQ'
              : isUnavailable
              ? 'UNAVAILABLE'
              : isDelayed
              ? 'DELAYED'
              : isInvalid
              ? 'INVALID'
              : isOffline
              ? 'OFFLINE'
              : 'NO DATA'}
          </span>
        </div>

        <div className="flex items-center gap-1 text-slate-600 text-[11px] font-mono" title={`Recorded: ${lastUpdated}`}>
          <Clock className="w-3 h-3 text-slate-500 shrink-0" />
          <span className="truncate max-w-[120px]">{lastUpdated}</span>
        </div>
      </div>

      {calibrationNotes && (
        <div className="mt-2 text-[10px] text-slate-700 font-mono bg-slate-100 px-2 py-0.5 rounded truncate" title={calibrationNotes}>
          {calibrationNotes}
        </div>
      )}
    </div>
  );
}

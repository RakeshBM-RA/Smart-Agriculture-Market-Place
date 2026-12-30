'use client';

import React, { useState, useEffect } from 'react';
import { farmRepository } from '@/lib/db/repository';
import { Field } from '@/lib/types';
import {
  Layers,
  Search,
  Filter,
  Droplets,
  Sprout,
  Thermometer,
  Activity,
  CheckCircle2,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';

export default function FieldsPage() {
  const [fields, setFields] = useState<Field[]>([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');

  useEffect(() => {
    async function load() {
      const data = await farmRepository.getFields();
      setFields(data);
    }
    load();
  }, []);

  const filtered = fields.filter((f) => {
    const matchesSearch =
      f.name.toLowerCase().includes(search.toLowerCase()) ||
      (f.currentCropName && f.currentCropName.toLowerCase().includes(search.toLowerCase())) ||
      f.soilType.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filterStatus === 'ALL' || f.status === filterStatus;
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-white/8">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono font-semibold">
              PARCEL MANAGEMENT
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-1">
            Fields & Cultivation Zones
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Monitor microclimate, soil moisture profiles, and crop vigor by individual acreage
          </p>
        </div>

        {/* Total stats pill */}
        <div className="flex items-center gap-3 self-start sm:self-auto">
          <div className="px-4 py-2 rounded-xl bg-slate-900 border border-white/8 text-right">
            <span className="text-[10px] text-slate-400 block uppercase font-mono">Total Parcels</span>
            <span className="text-base font-bold text-white font-mono">{fields.length} Active</span>
          </div>
          <div className="px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-right">
            <span className="text-[10px] text-emerald-400 block uppercase font-mono">Avg Moisture</span>
            <span className="text-base font-bold text-emerald-400 font-mono">61.5%</span>
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-2xl bg-[#111827]/80 border border-white/8">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search parcel, crop, or soil type..."
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-900/90 border border-white/8 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          {['ALL', 'PLANTED', 'PREPARATION', 'FALLOW'].map((status) => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-medium transition-all shrink-0 ${
                filterStatus === status
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-slate-900/60 text-slate-400 hover:text-white border border-white/6'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Fields Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((field) => {
          const isOptimalMoisture = field.soilMoisturePct >= 45 && field.soilMoisturePct <= 70;
          return (
            <div
              key={field.id}
              className="p-5 rounded-2xl bg-[#111827]/90 backdrop-blur-md border border-white/8 hover:border-emerald-500/40 transition-all duration-200 group flex flex-col justify-between"
            >
              <div>
                {/* Top header */}
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-white/8">
                        {field.status}
                      </span>
                      <span className="text-xs text-slate-400 font-mono">{field.area} Acres</span>
                    </div>
                    <h3 className="text-base font-bold text-white mt-1 group-hover:text-emerald-400 transition-colors">
                      {field.name}
                    </h3>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-slate-400 uppercase font-mono block">Health</span>
                    <span className="text-sm font-bold text-emerald-400 font-mono">
                      {field.healthScore}%
                    </span>
                  </div>
                </div>

                {/* Crop & Soil Banner */}
                <div className="p-3 rounded-xl bg-slate-900/80 border border-white/6 space-y-1.5 mb-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Sprout className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Active Crop:</span>
                    </span>
                    <span className="font-semibold text-white">
                      {field.currentCropName || 'Fallow / Transition'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-amber-400" />
                      <span>Soil Texture:</span>
                    </span>
                    <span className="text-slate-300 text-[11px] truncate max-w-[170px]">
                      {field.soilType}
                    </span>
                  </div>
                </div>

                {/* Sensor Indicators */}
                <div className="grid grid-cols-3 gap-2 text-center text-xs mb-4">
                  <div className="p-2 rounded-lg bg-slate-900/50 border border-white/6">
                    <span className="text-[10px] text-slate-400 block">Moisture</span>
                    <span
                      className={`font-mono font-bold text-xs mt-0.5 block ${
                        isOptimalMoisture ? 'text-cyan-400' : 'text-amber-400'
                      }`}
                    >
                      {field.soilMoisturePct}%
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/50 border border-white/6">
                    <span className="text-[10px] text-slate-400 block">Temp</span>
                    <span className="font-mono font-bold text-white text-xs mt-0.5 block">
                      {field.soilTemperatureC}°C
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-900/50 border border-white/6">
                    <span className="text-[10px] text-slate-400 block">pH Level</span>
                    <span className="font-mono font-bold text-emerald-400 text-xs mt-0.5 block">
                      {field.soilPh}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card Footer */}
              <div className="flex items-center justify-between pt-3 border-t border-white/8 text-xs">
                <span className="text-[11px] text-slate-500 font-mono">
                  Zone: {field.irrigationZoneId ? 'Irrigation Linked' : 'Standard'}
                </span>
                <Link
                  href="/farmer/iot"
                  className="text-emerald-400 hover:text-emerald-300 font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform"
                >
                  <span>Irrigation Controls</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

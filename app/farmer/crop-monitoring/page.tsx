'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Sprout,
  Calendar,
  HeartPulse,
  Droplets,
  CloudSun,
  CheckCircle2,
  Clock,
  ArrowRight,
  Plus,
  X,
  Thermometer,
  CloudRain,
  Activity,
  Layers,
  MapPin,
  RefreshCw,
} from 'lucide-react';

interface CropProgressionItem {
  id: string;
  name: string;
  variety: string;
  fieldName: string;
  fieldLocation: string;
  areaCultivatedAcres: number;
  plantingDate: string;
  expectedDurationDays: number;
  expectedHarvestDate: string;
  irrigationMethod: string;
  soilType: string;
  currentStage: string;
  stageIndex: number;
  notes: string;
}

const LIFECYCLE_STAGES = [
  'Land Preparation',
  'Sowing / Planting',
  'Germination / Seedling',
  'Vegetative Growth',
  'Flowering',
  'Fruit Development',
  'Maturity',
  'Harvest',
  'Post-Harvest',
];

const INITIAL_CROPS: CropProgressionItem[] = [
  {
    id: 'crop-1',
    name: 'Hybrid Red Tomatoes',
    variety: 'Arka Rakshak',
    fieldName: 'Field Block A - West Terraces',
    fieldLocation: 'Koppa, Mandya',
    areaCultivatedAcres: 3.5,
    plantingDate: '2026-06-15',
    expectedDurationDays: 100,
    expectedHarvestDate: '2026-09-22',
    irrigationMethod: 'Drip Irrigation',
    soilType: 'Red Sandy Loam (pH 6.5)',
    currentStage: 'Fruit Development',
    stageIndex: 5,
    notes: 'Vine growth robust. Third cluster fruit set uniform with high brix projection.',
  },
  {
    id: 'crop-2',
    name: 'Ooty Sweet Red Carrots',
    variety: 'Super Red Early',
    fieldName: 'Field Block B2 - Highland Plot',
    fieldLocation: 'Koppa, Mandya',
    areaCultivatedAcres: 2.0,
    plantingDate: '2026-07-10',
    expectedDurationDays: 85,
    expectedHarvestDate: '2026-10-03',
    irrigationMethod: 'Micro-Sprinkler',
    soilType: 'Deep Friable Loam (pH 6.8)',
    currentStage: 'Vegetative Growth',
    stageIndex: 3,
    notes: 'Root swelling initiated. Soil moisture maintained at 60% via IoT sensor automation.',
  },
  {
    id: 'crop-3',
    name: 'Nashik Red Onions',
    variety: 'Garwa Summer Stock',
    fieldName: 'Field Block C - South Flat',
    fieldLocation: 'Koppa, Mandya',
    areaCultivatedAcres: 4.0,
    plantingDate: '2026-05-20',
    expectedDurationDays: 125,
    expectedHarvestDate: '2026-09-22',
    irrigationMethod: 'Furrow Irrigation',
    soilType: 'Black Clay Loam (pH 7.1)',
    currentStage: 'Maturity',
    stageIndex: 6,
    notes: 'Neck-fall stage 75% complete. Pre-harvest irrigation withholding active for curing.',
  },
];

export default function CropMonitoringPage() {
  const [crops, setCrops] = useState<CropProgressionItem[]>(INITIAL_CROPS);
  const [liveIot, setLiveIot] = useState<any>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // Form states
  const [newCropName, setNewCropName] = useState('Guntur Green Chilli');
  const [newVariety, setNewVariety] = useState('Teja Premium');
  const [newFieldName, setNewFieldName] = useState('Field Block D - East Plateau');
  const [newArea, setNewArea] = useState(2.5);
  const [newPlantingDate, setNewPlantingDate] = useState('2026-08-01');
  const [newDuration, setNewDuration] = useState(110);
  const [newIrrigation, setNewIrrigation] = useState('Precision Drip');
  const [newSoil, setNewSoil] = useState('Red Loam');
  const [newNotes, setNewNotes] = useState('Raised bed mulching with bio-fertilizer base.');

  // Fetch live ESP32 telemetry with polling & no caching
  useEffect(() => {
    const loadIot = () => {
      fetch('/api/iot/live?deviceId=esp32-agri-01', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.success) setLiveIot(data);
        })
        .catch(() => {});
    };
    loadIot();
    const timer = setInterval(loadIot, 4000);
    return () => clearInterval(timer);
  }, []);

  const calculateDays = (plantingDateStr: string, harvestDateStr: string) => {
    const today = new Date();
    const planting = new Date(plantingDateStr);
    const harvest = new Date(harvestDateStr);

    const diffElapsedMs = today.getTime() - planting.getTime();
    const daysElapsed = Math.max(0, Math.floor(diffElapsedMs / (1000 * 60 * 60 * 24)));

    const diffRemainMs = harvest.getTime() - today.getTime();
    const daysRemaining = Math.max(0, Math.ceil(diffRemainMs / (1000 * 60 * 60 * 24)));

    const totalDays = Math.max(1, Math.floor((harvest.getTime() - planting.getTime()) / (1000 * 60 * 60 * 24)));
    const pct = Math.min(100, Math.max(0, Math.round((daysElapsed / totalDays) * 100)));

    return { daysElapsed, daysRemaining, pct };
  };

  const handleAddCrop = (e: React.FormEvent) => {
    e.preventDefault();
    const pDate = new Date(newPlantingDate);
    const expHarvest = new Date(pDate);
    expHarvest.setDate(expHarvest.getDate() + Number(newDuration));
    const expHarvestStr = expHarvest.toISOString().split('T')[0];

    const newItem: CropProgressionItem = {
      id: `crop-${Date.now()}`,
      name: newCropName,
      variety: newVariety,
      fieldName: newFieldName,
      fieldLocation: 'Koppa, Mandya',
      areaCultivatedAcres: Number(newArea),
      plantingDate: newPlantingDate,
      expectedDurationDays: Number(newDuration),
      expectedHarvestDate: expHarvestStr,
      irrigationMethod: newIrrigation,
      soilType: newSoil,
      currentStage: 'Sowing / Planting',
      stageIndex: 1,
      notes: newNotes,
    };

    setCrops([newItem, ...crops]);
    setShowAddModal(false);
  };

  return (
    <div className="space-y-6 min-h-screen bg-gradient-to-br from-lime-50/40 via-emerald-50/30 to-white p-4 sm:p-6 lg:p-8 rounded-3xl border border-emerald-100/60 shadow-xs">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-200/60 bg-white/80 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-emerald-900 bg-emerald-100 px-3 py-1 rounded-full flex items-center gap-1.5 border border-emerald-200">
              <Sprout className="w-3.5 h-3.5 text-emerald-600" />
              <span>Planting to Harvest Full-Lifecycle Agronomy</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Active Crop Health & Progression Monitoring
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Stage-by-stage crop lifecycle timeline, days elapsed vs remaining, and live IoT sensor integration.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/farmer/crop-calendar"
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold shadow-xs transition-colors"
          >
            Seasonal Calendar
          </Link>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center gap-2 transition-all hover:scale-[1.02]"
          >
            <Plus className="w-4 h-4" />
            <span>Register New Crop</span>
          </button>
        </div>
      </div>

      {/* IoT Live Environmental Context Strip */}
      <div className="p-4 rounded-2xl bg-white border border-emerald-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-600" />
          <span className="font-bold text-slate-900">Live Field Sensor Overlays:</span>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono">
          <span className="flex items-center gap-1 text-slate-700">
            <Thermometer className="w-3.5 h-3.5 text-orange-600" />
            Air Temp:{' '}
            <strong>
              {liveIot?.sensors?.temperature?.value != null ? `${liveIot.sensors.temperature.value}°C` : 'Unavailable'}
            </strong>
          </span>
          <span className="flex items-center gap-1 text-slate-700">
            <Droplets className="w-3.5 h-3.5 text-sky-600" />
            Humidity:{' '}
            <strong>
              {liveIot?.sensors?.humidity?.value != null ? `${liveIot.sensors.humidity.value}%` : 'Unavailable'}
            </strong>
          </span>
          <span className="flex items-center gap-1 text-slate-700">
            <Droplets className="w-3.5 h-3.5 text-emerald-600" />
            Soil Moisture:{' '}
            <strong>
              {liveIot?.sensors?.soilMoisture?.value != null ? `${liveIot.sensors.soilMoisture.value}%` : 'Unavailable'}
            </strong>
          </span>
          <span className="flex items-center gap-1 text-slate-700">
            <CloudRain className="w-3.5 h-3.5 text-blue-600" />
            Rain:{' '}
            <strong>
              {liveIot?.sensors?.rainDetection?.rawValue != null
                ? liveIot.sensors.rainDetection.rawValue === 1
                  ? 'Rain Detected'
                  : 'No Rain'
                : 'Unavailable'}
            </strong>
          </span>
        </div>
      </div>

      {/* Crops Progression Cards */}
      <div className="space-y-6">
        {crops.map((crop) => {
          const { daysElapsed, daysRemaining, pct } = calculateDays(
            crop.plantingDate,
            crop.expectedHarvestDate
          );

          return (
            <div
              key={crop.id}
              className="p-6 sm:p-8 rounded-3xl bg-white border border-emerald-200/80 shadow-xs space-y-6 hover:border-emerald-500 transition-all"
            >
              {/* Card Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono uppercase bg-emerald-100 text-emerald-800 font-bold px-2.5 py-0.5 rounded-full">
                      {crop.fieldName} • {crop.areaCultivatedAcres} Acres
                    </span>
                    <span className="text-xs text-slate-500 font-medium flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{crop.fieldLocation}</span>
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1 flex items-center gap-2">
                    <span>{crop.name}</span>
                    <span className="text-xs text-slate-400 font-mono font-normal">
                      ({crop.variety})
                    </span>
                  </h2>
                </div>

                <div className="flex items-center gap-2 text-right">
                  <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200">
                    <span className="text-[10px] font-mono uppercase text-emerald-800 font-bold block">
                      Target Harvest
                    </span>
                    <span className="text-sm font-black text-emerald-950 font-mono">
                      {crop.expectedHarvestDate}
                    </span>
                  </div>
                </div>
              </div>

              {/* Progress Bar & Elapsed/Remaining KPIs */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="font-bold text-slate-700">
                    Growth Progression: <strong>{pct}%</strong> of {crop.expectedDurationDays} Days Cycle
                  </span>
                  <div className="flex items-center gap-3 text-slate-500">
                    <span>
                      Elapsed: <strong className="text-slate-900">{daysElapsed} days</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Remaining: <strong className="text-emerald-700">{daysRemaining} days</strong>
                    </span>
                  </div>
                </div>

                <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden p-0.5 border border-slate-200">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-emerald-600 rounded-full transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              {/* 9-Stage Visual Lifecycle Timeline */}
              <div className="space-y-2 pt-2">
                <span className="text-[11px] font-bold text-slate-400 uppercase font-mono tracking-wider block">
                  9-Stage Agricultural Progression:
                </span>
                <div className="grid grid-cols-3 sm:grid-cols-9 gap-1.5 text-center">
                  {LIFECYCLE_STAGES.map((stg, idx) => {
                    const isPassed = idx < crop.stageIndex;
                    const isCurrent = idx === crop.stageIndex;

                    return (
                      <div
                        key={stg}
                        className={`p-2.5 rounded-xl border text-[10px] font-mono transition-all flex flex-col justify-between ${
                          isCurrent
                            ? 'bg-emerald-600 text-white font-bold border-emerald-700 shadow-xs'
                            : isPassed
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold'
                            : 'bg-slate-50 text-slate-400 border-slate-200'
                        }`}
                      >
                        <span className="block text-[9px] opacity-80">0{idx + 1}</span>
                        <span className="mt-1 leading-tight line-clamp-2">{stg}</span>
                        {isCurrent && (
                          <span className="mt-1 text-[8px] bg-white text-emerald-950 px-1 py-0.5 rounded font-black uppercase">
                            CURRENT
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Agronomic Conditions Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                  <span className="text-slate-400 block text-[10px] uppercase font-mono font-bold">
                    Irrigation & Watering
                  </span>
                  <span className="font-bold text-slate-900 mt-0.5 block">{crop.irrigationMethod}</span>
                  <span className="text-[10px] text-slate-500">
                    Measured Soil Moisture:{' '}
                    {liveIot?.sensors?.soilMoisture?.value != null
                      ? `${liveIot.sensors.soilMoisture.value}%${
                          liveIot.connectionStatus !== 'ONLINE' ? ` (${liveIot.connectionStatus})` : ''
                        }`
                      : 'Unavailable'}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                  <span className="text-slate-400 block text-[10px] uppercase font-mono font-bold">
                    Soil Classification
                  </span>
                  <span className="font-bold text-slate-900 mt-0.5 block">{crop.soilType}</span>
                  <span className="text-[10px] text-slate-500">NPK Micro-Nutrient Fortified</span>
                </div>

                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                  <span className="text-slate-400 block text-[10px] uppercase font-mono font-bold">
                    Stage Observations
                  </span>
                  <p className="text-[11px] text-slate-700 mt-0.5 italic line-clamp-2">
                    &ldquo;{crop.notes}&rdquo;
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Crop Registration Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] overflow-y-auto animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900">
                Register Crop for Lifecycle Progression
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddCrop} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Crop Name</label>
                  <input
                    type="text"
                    value={newCropName}
                    onChange={(e) => setNewCropName(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-semibold focus:outline-none focus:border-emerald-600"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Variety</label>
                  <input
                    type="text"
                    value={newVariety}
                    onChange={(e) => setNewVariety(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-semibold focus:outline-none focus:border-emerald-600"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Field Block Name</label>
                  <input
                    type="text"
                    value={newFieldName}
                    onChange={(e) => setNewFieldName(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-semibold focus:outline-none focus:border-emerald-600"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Area (Acres)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={newArea}
                    onChange={(e) => setNewArea(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-mono font-semibold focus:outline-none focus:border-emerald-600"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Planting Date</label>
                  <input
                    type="date"
                    value={newPlantingDate}
                    onChange={(e) => setNewPlantingDate(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-mono font-semibold focus:outline-none focus:border-emerald-600"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Duration (Days)</label>
                  <input
                    type="number"
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-mono font-semibold focus:outline-none focus:border-emerald-600"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Irrigation Method</label>
                  <input
                    type="text"
                    value={newIrrigation}
                    onChange={(e) => setNewIrrigation(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-semibold focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Soil Type</label>
                  <input
                    type="text"
                    value={newSoil}
                    onChange={(e) => setNewSoil(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-semibold focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Agronomic Notes</label>
                <textarea
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  rows={2}
                  className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  Register Crop
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

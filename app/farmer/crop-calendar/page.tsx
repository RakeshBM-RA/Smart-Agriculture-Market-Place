'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Calendar as CalendarIcon,
  Sprout,
  Sun,
  CloudRain,
  Snowflake,
  CheckCircle2,
  ChevronLeft,
  ArrowRight,
  Filter,
  Search,
  Sparkles,
  Droplets,
  AlertTriangle,
  Info,
  TrendingUp,
} from 'lucide-react';
import { STANDARD_COMMODITIES } from '@/lib/data/commodityCatalog';

interface IndianCropCalendarItem {
  id: string;
  cropName: string;
  season: 'Kharif' | 'Rabi' | 'Zaid' | 'Perennial';
  state: string;
  sowingMonthRange: string;
  durationDays: number;
  expectedHarvestRange: string;
  growthStages: string[];
  irrigationGuideline: string;
  agronomicActivities: string[];
  seasonalPrecautions: string;
  regionalNotes: string;
}

const EXTENSIVE_CROP_CALENDAR: IndianCropCalendarItem[] = [
  {
    id: 'cal-paddy-01',
    cropName: 'Paddy / Basmati (Rice)',
    season: 'Kharif',
    state: 'Karnataka',
    sowingMonthRange: 'June – July (Monsoon Onset)',
    durationDays: 125,
    expectedHarvestRange: 'October – November',
    growthStages: ['Nursery (0-25d)', 'Tillering (25-50d)', 'Panicle Initiation (50-75d)', 'Flowering (75-95d)', 'Grain Filling & Maturity (95-125d)'],
    irrigationGuideline: 'Maintain 2-5 cm standing water layer during active tillering; drain field 10 days before final harvest.',
    agronomicActivities: [
      'Transplant 2-3 seedlings per hill at 20x15 cm spacing.',
      'Split application of Urea at tillering and panicle emergence.',
      'Monitor for stem borer and blast disease before flag leaf stage.',
    ],
    seasonalPrecautions: 'Watch for sudden August dry spells in southern Karnataka plateau; maintain secondary farm-pond pumping ready.',
    regionalNotes: 'Cauvery & Tungabhadra basin command areas; Arka Dhan variety recommended.',
  },
  {
    id: 'cal-tomato-02',
    cropName: 'Tomato (Hybrid)',
    season: 'Kharif',
    state: 'Karnataka',
    sowingMonthRange: 'May – July / August (Staggered)',
    durationDays: 105,
    expectedHarvestRange: 'August – October',
    growthStages: ['Transplanting (0-15d)', 'Vegetative (15-35d)', 'Flowering (35-55d)', 'Fruit Set (55-80d)', 'Harvest Pickings (80-105d)'],
    irrigationGuideline: 'Precision drip with 65-70% soil moisture threshold; avoid overhead sprinkling during flowering.',
    agronomicActivities: [
      'Trellising on bamboo stakes to prevent fruit contact with soil.',
      'Boron and Calcium nitrate foliar spray at fruit set to eliminate blossom end rot.',
      'Yellow sticky traps (15/acre) for whitefly and leaf miner surveillance.',
    ],
    seasonalPrecautions: 'Heavy late monsoon rains induce early blight; apply bio-fungicide (Trichoderma viride) proactively.',
    regionalNotes: 'Kolar, Chikkaballapura, Mandya belt; Arka Rakshak triple-disease resistant hybrid.',
  },
  {
    id: 'cal-wheat-03',
    cropName: 'Wheat (Sharbati / Durum)',
    season: 'Rabi',
    state: 'Madhya Pradesh',
    sowingMonthRange: 'November – December',
    durationDays: 120,
    expectedHarvestRange: 'March – April',
    growthStages: ['Crown Root Initiation (20-25d)', 'Tillering (40-45d)', 'Jointing (60-65d)', 'Flowering (80-85d)', 'Milking & Dough (95-110d)', 'Maturity (120d)'],
    irrigationGuideline: '5-6 critical irrigation turns: CRI stage (21 days) is vital for root anchoring.',
    agronomicActivities: [
      'Seed treatment with Azotobacter and Trichoderma at 10g/kg seed.',
      'Post-emergence weed control at 30 days.',
      'Zinc sulphate top-dressing in deficient black soil plains.',
    ],
    seasonalPrecautions: 'Terminal heat stress in late March reduces test grain weight; apply potassium chloride foliar spray.',
    regionalNotes: 'Sehore, Malwa Plateau; Sharbati golden luster variety.',
  },
  {
    id: 'cal-onion-04',
    cropName: 'Onion (Rabi / Summer)',
    season: 'Rabi',
    state: 'Maharashtra',
    sowingMonthRange: 'October – November (Nursery) / Dec (Transplant)',
    durationDays: 130,
    expectedHarvestRange: 'April – May',
    growthStages: ['Seedling Nursery (0-45d)', 'Transplanting (45-60d)', 'Bulb Initiation (75-95d)', 'Bulb Development (95-120d)', 'Curing & Maturity (120-135d)'],
    irrigationGuideline: 'Frequent light furrow or micro-sprinkler irrigation; withhold water 15 days before lifting.',
    agronomicActivities: [
      'Transplant sturdy 45-day seedlings at 15x10 cm on flat beds.',
      'Apply potash at bulb enlargement to build thick outer skins.',
      'Sun-curing with overlapping foliage for 4-5 days post-harvest.',
    ],
    seasonalPrecautions: 'Purple blotch fungal outbreak under winter dew; ensure adequate plant spacing and morning ventilation.',
    regionalNotes: 'Lasalgaon, Nashik district; Garwa long-storage red onion.',
  },
  {
    id: 'cal-watermelon-05',
    cropName: 'Watermelon (Commercial)',
    season: 'Zaid',
    state: 'Karnataka',
    sowingMonthRange: 'January – February (Summer)',
    durationDays: 75,
    expectedHarvestRange: 'April – May',
    growthStages: ['Germination (0-7d)', 'Vine Extension (7-25d)', 'Flowering & Pollination (25-45d)', 'Fruit Expansion (45-65d)', 'Maturity (65-75d)'],
    irrigationGuideline: 'Daily morning drip cycle with silver-black plastic mulch; reduce irrigation 5 days prior to harvest to maximize sugar brix.',
    agronomicActivities: [
      'Raised beds with drip lateral under 25-micron UV stabilized mulch.',
      'Beehive placement (2 boxes/acre) for high-efficiency fruit pollination.',
      'Sulphate of Potash fertigation during fruit swell for deep red flesh color.',
    ],
    seasonalPrecautions: 'High midday summer heat (>38°C) causes sunburn; drape light straw over exposed top fruits.',
    regionalNotes: 'Tungabhadra command & Chitradurga districts; high sugar content.',
  },
  {
    id: 'cal-arecanut-06',
    cropName: 'Arecanut (Supari)',
    season: 'Perennial',
    state: 'Karnataka',
    sowingMonthRange: 'June – September (New Planting)',
    durationDays: 365,
    expectedHarvestRange: 'October – March (Annual Picking)',
    growthStages: ['Vegetative Canopy Growth', 'Inflorescence Emergence', 'Nut Setting', 'Mature Nut Harvest (Tender or Ripe)'],
    irrigationGuideline: 'Summer basin drip irrigation (20 Liters/palm/day); drainage channels essential during high monsoon.',
    agronomicActivities: [
      'Bordeaux mixture (1%) canopy spray before southwest monsoon for fruit rot (Koleroga) prevention.',
      'Application of 100g N, 40g P2O5, 140g K2O per bearing palm twice annually.',
      'Intercropping with pepper, cocoa, and banana for estate yield optimization.',
    ],
    seasonalPrecautions: 'Heavy southwest monsoon triggers fruit-drop fungus without prophylactic Bordeaux cover.',
    regionalNotes: 'Malnad & Coastal Karnataka (Shivamogga, Chikkamagaluru, Dakshina Kannada).',
  },
];

export default function CropCalendarPage() {
  const [selectedSeason, setSelectedSeason] = useState<string>('ALL');
  const [selectedState, setSelectedState] = useState<string>('All');
  const [search, setSearch] = useState('');

  // Personalized Schedule Generator States
  const [calcCrop, setCalcCrop] = useState(EXTENSIVE_CROP_CALENDAR[1]); // Default Tomato
  const [calcPlantingDate, setCalcPlantingDate] = useState('2026-06-15');
  const [generatedSchedule, setGeneratedSchedule] = useState<any | null>(null);

  const states = useMemo(() => {
    const s = new Set<string>();
    EXTENSIVE_CROP_CALENDAR.forEach((item) => s.add(item.state));
    return ['All', ...Array.from(s)];
  }, []);

  const filtered = useMemo(() => {
    return EXTENSIVE_CROP_CALENDAR.filter((item) => {
      const matchSeason = selectedSeason === 'ALL' || item.season === selectedSeason;
      const matchState = selectedState === 'All' || item.state === selectedState;
      const matchSearch =
        !search ||
        item.cropName.toLowerCase().includes(search.toLowerCase()) ||
        item.regionalNotes.toLowerCase().includes(search.toLowerCase());
      return matchSeason && matchState && matchSearch;
    });
  }, [selectedSeason, selectedState, search]);

  const handleGenerateSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const pDate = new Date(calcPlantingDate);

    const step1 = new Date(pDate);
    step1.setDate(step1.getDate() + Math.round(calcCrop.durationDays * 0.15));

    const step2 = new Date(pDate);
    step2.setDate(step2.getDate() + Math.round(calcCrop.durationDays * 0.45));

    const step3 = new Date(pDate);
    step3.setDate(step3.getDate() + Math.round(calcCrop.durationDays * 0.75));

    const harvestDate = new Date(pDate);
    harvestDate.setDate(harvestDate.getDate() + calcCrop.durationDays);

    setGeneratedSchedule({
      crop: calcCrop.cropName,
      plantingDate: calcPlantingDate,
      harvestDate: harvestDate.toISOString().split('T')[0],
      milestones: [
        { stage: 'Sowing & Seedling Establishment', date: pDate.toISOString().split('T')[0] },
        { stage: 'Active Vegetative & Fertigation', date: step1.toISOString().split('T')[0] },
        { stage: 'Peak Flowering & Pest Protection', date: step2.toISOString().split('T')[0] },
        { stage: 'Fruit Expansion / Grain Filling', date: step3.toISOString().split('T')[0] },
        { stage: 'Full Maturity & Harvest Window', date: harvestDate.toISOString().split('T')[0] },
      ],
    });
  };

  return (
    <div className="space-y-6 min-h-screen bg-gradient-to-br from-amber-50/40 via-emerald-50/20 to-sky-50/30 p-4 sm:p-6 lg:p-8 rounded-3xl border border-emerald-100/60 shadow-xs">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-200/60 bg-white/80 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-amber-900 bg-amber-100 px-3 py-1 rounded-full flex items-center gap-1.5 border border-amber-300">
              <CalendarIcon className="w-3.5 h-3.5 text-amber-700" />
              <span>ICAR & State Agricultural Extension Scientific Guidelines</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Indian Agriculture Crop Calendar
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Regional sowing periods, agronomic stages, irrigation advisories, and seasonal precautions for Kharif, Rabi, Zaid, and Perennial crops.
          </p>
        </div>

        <Link
          href="/farmer/harvest-reminder"
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-700/20 transition-all hover:scale-[1.02] flex items-center gap-1.5 shrink-0"
        >
          <span>Automated Harvest Reminders</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Filter Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-white p-3.5 rounded-2xl border border-emerald-200/70 shadow-xs">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search crop name, variety, or regional basin..."
            className="w-full pl-10 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-medium focus:outline-none focus:border-emerald-600 focus:bg-white"
          />
        </div>

        <div>
          <select
            value={selectedSeason}
            onChange={(e) => setSelectedSeason(e.target.value)}
            className="w-full p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold focus:outline-none focus:border-emerald-600"
          >
            <option value="ALL">All Seasons (Kharif, Rabi, Zaid)</option>
            <option value="Kharif">🌧️ Kharif (Monsoon)</option>
            <option value="Rabi">❄️ Rabi (Winter / Spring)</option>
            <option value="Zaid">☀️ Zaid (Summer)</option>
            <option value="Perennial">🌴 Perennial & Plantation</option>
          </select>
        </div>

        <div>
          <select
            value={selectedState}
            onChange={(e) => setSelectedState(e.target.value)}
            className="w-full p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold focus:outline-none focus:border-emerald-600"
          >
            {states.map((s) => (
              <option key={s} value={s}>
                Region: {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Interactive Personalized Schedule Generator Box */}
      <div className="p-6 rounded-3xl bg-white border border-emerald-200 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-emerald-600" />
          <h2 className="font-extrabold text-base text-slate-900">
            Generate Personalized Crop Calendar for Your Planting Date
          </h2>
        </div>

        <form onSubmit={handleGenerateSchedule} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Select Crop</label>
            <select
              value={calcCrop.id}
              onChange={(e) => {
                const found = EXTENSIVE_CROP_CALENDAR.find((c) => c.id === e.target.value);
                if (found) setCalcCrop(found);
              }}
              className="w-full p-2 rounded-xl border border-slate-200 font-bold bg-slate-50"
            >
              {EXTENSIVE_CROP_CALENDAR.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.cropName} ({c.state})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Your Planting Date</label>
            <input
              type="date"
              value={calcPlantingDate}
              onChange={(e) => setCalcPlantingDate(e.target.value)}
              className="w-full p-2 rounded-xl border border-slate-200 font-mono font-bold bg-slate-50"
              required
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors shadow-xs"
            >
              Generate Milestones
            </button>
          </div>
        </form>

        {generatedSchedule && (
          <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-xs space-y-2 mt-3 animate-in fade-in">
            <div className="flex items-center justify-between font-bold text-slate-900">
              <span>Personalized Schedule for {generatedSchedule.crop}</span>
              <span className="text-emerald-800 font-mono">
                Harvest Target: {generatedSchedule.harvestDate}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-1">
              {generatedSchedule.milestones.map((ms: any, idx: number) => (
                <div key={idx} className="p-2.5 bg-white rounded-xl border border-emerald-200/60">
                  <span className="text-[10px] text-slate-400 font-mono block">Milestone 0{idx + 1}</span>
                  <span className="font-extrabold text-slate-900 block mt-0.5">{ms.date}</span>
                  <span className="text-[10px] text-emerald-800 font-medium block mt-0.5">{ms.stage}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Crop Calendar Cards */}
      <div className="space-y-6">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="p-6 sm:p-8 rounded-3xl bg-white border border-emerald-200/80 shadow-xs space-y-5 hover:border-emerald-500 transition-all"
          >
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] font-mono font-bold uppercase px-3 py-1 rounded-full ${
                      item.season === 'Kharif'
                        ? 'bg-blue-100 text-blue-900'
                        : item.season === 'Rabi'
                        ? 'bg-sky-100 text-sky-900'
                        : item.season === 'Zaid'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-emerald-100 text-emerald-900'
                    }`}
                  >
                    {item.season} Cycle
                  </span>
                  <span className="text-xs text-slate-500 font-medium">{item.state} Region</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                  {item.cropName}
                </h2>
              </div>

              <div className="flex items-center gap-3 text-right">
                <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200 text-xs font-mono">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Duration</span>
                  <span className="text-base font-black text-emerald-950 block">
                    {item.durationDays} Days
                  </span>
                </div>
              </div>
            </div>

            {/* Sowing vs Harvest Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70">
                <span className="text-slate-400 block text-[10px] uppercase font-mono font-bold">
                  Recommended Sowing / Planting Window
                </span>
                <span className="text-sm font-bold text-slate-900 mt-0.5 block">
                  {item.sowingMonthRange}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/70">
                <span className="text-emerald-800 block text-[10px] uppercase font-mono font-bold">
                  Expected Harvest Period
                </span>
                <span className="text-sm font-bold text-emerald-950 mt-0.5 block">
                  {item.expectedHarvestRange}
                </span>
              </div>
            </div>

            {/* Agronomic Activities & Precautions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/60 space-y-2">
                <span className="font-extrabold text-slate-900 block text-xs">
                  Key Agronomic Activities:
                </span>
                <ul className="space-y-1.5 text-slate-700 list-disc list-inside">
                  {item.agronomicActivities.map((act, i) => (
                    <li key={i}>{act}</li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/70 space-y-2">
                <div className="flex items-center gap-1.5 font-extrabold text-amber-950 text-xs">
                  <AlertTriangle className="w-4 h-4 text-amber-700" />
                  <span>Seasonal Precautions & Irrigation:</span>
                </div>
                <p className="text-amber-900 leading-relaxed font-medium">
                  {item.seasonalPrecautions}
                </p>
                <div className="text-[11px] text-slate-700 pt-1">
                  <strong>Watering:</strong> {item.irrigationGuideline}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Connected Expanded Commodity Seasonal Directory */}
      <div className="p-6 rounded-3xl bg-white border border-emerald-200/80 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-lg font-black text-slate-900">
              Full Indian Commodity Seasonal Directory ({STANDARD_COMMODITIES.length} Crops)
            </h2>
            <p className="text-xs text-slate-500">
              Connected with AGMARKNET Market Rates & AI Farm Agronomist across Vegetables, Fruits, Grains, Pulses, and Spices.
            </p>
          </div>
          <Link
            href="/farmer/market-prices"
            className="text-xs font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-1"
          >
            <TrendingUp className="w-4 h-4" />
            <span>Check Market Rates</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {STANDARD_COMMODITIES.filter(
            (c) =>
              !search ||
              c.name.toLowerCase().includes(search.toLowerCase()) ||
              c.category.toLowerCase().includes(search.toLowerCase()) ||
              c.seasonality.toLowerCase().includes(search.toLowerCase())
          )
            .slice(0, 36)
            .map((c) => (
              <div key={c.canonicalKey} className="p-3.5 rounded-2xl bg-emerald-50/40 border border-emerald-100 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-xs text-slate-900">{c.name}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-emerald-800 border border-emerald-200">
                    {c.category}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600">
                  <strong>Season:</strong> {c.seasonality}
                </div>
                <div className="text-[10px] text-slate-500">
                  States: {c.recommendedStates.join(', ')}
                </div>
                <div className="flex items-center gap-3 pt-1 text-[11px] font-bold">
                  <Link href="/farmer/market-prices" className="text-emerald-700 hover:underline">
                    Mandi Rates →
                  </Link>
                  <Link href={`/farmer/ai?q=${encodeURIComponent(`Cultivation & market outlook for ${c.name}`)}`} className="text-teal-700 hover:underline">
                    Ask Agronomist →
                  </Link>
                </div>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}

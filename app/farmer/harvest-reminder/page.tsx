'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  BellRing,
  Plus,
  Calendar,
  MapPin,
  CheckCircle2,
  Clock,
  ChevronLeft,
  X,
  RefreshCw,
  AlertCircle,
  ShieldCheck,
  Check,
  Trash2,
  Sparkles,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';

interface HarvestReminderItem {
  id: string;
  dbId: number;
  cropName: string;
  cropVariety?: string;
  fieldLocation: string;
  plantingDate: string;
  expectedHarvestDate: string;
  reminderDate: string;
  scheduleType: string;
  status: 'SCHEDULED' | 'SENT' | 'ACKNOWLEDGED' | 'COMPLETED' | 'CANCELLED';
  notes: string;
  createdAt: string;
}

export default function HarvestReminderPage() {
  const { t: tt } = useTranslation();

  const [reminders, setReminders] = useState<HarvestReminderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form states
  const [cropName, setCropName] = useState('Hybrid Red Tomatoes');
  const [cropVariety, setCropVariety] = useState('Arka Rakshak');
  const [fieldName, setFieldName] = useState('Field Block A - West Terraces');
  const [plantingDate, setPlantingDate] = useState('2026-06-15');
  const [growingDurationDays, setGrowingDurationDays] = useState(100);
  const [expectedHarvestDate, setExpectedHarvestDate] = useState('2026-09-22');
  const [scheduleType, setScheduleType] = useState('3_DAYS_BEFORE');
  const [customDate, setCustomDate] = useState('');
  const [notes, setNotes] = useState('Inspect fruit firmness, prepare sanitised picking crates, and book local transit truck.');

  const fetchReminders = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/farmer/reminders');
      if (res.ok) {
        const json = await res.json();
        if (json.data) setReminders(json.data);
      }
    } catch (err) {
      console.error('Error fetching reminders:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReminders();
  }, []);

  // Auto calculate harvest date when planting date or duration changes
  const handleDurationChange = (dur: number) => {
    setGrowingDurationDays(dur);
    const p = new Date(plantingDate);
    const h = new Date(p);
    h.setDate(h.getDate() + Number(dur));
    setExpectedHarvestDate(h.toISOString().split('T')[0]);
  };

  const handlePlantingDateChange = (pDateStr: string) => {
    setPlantingDate(pDateStr);
    const p = new Date(pDateStr);
    const h = new Date(p);
    h.setDate(h.getDate() + Number(growingDurationDays));
    setExpectedHarvestDate(h.toISOString().split('T')[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await fetch('/api/farmer/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cropName,
          cropVariety,
          fieldName,
          plantingDate,
          expectedHarvestDate,
          scheduleType,
          customReminderDate: scheduleType === 'CUSTOM' ? customDate : undefined,
          notes,
          userId: 1,
        }),
      });

      const json = await res.json();

      if (!res.ok) {
        if (json.isDuplicate) {
          setErrorMsg(json.error || 'A reminder for this crop and planting date already exists. Reminders are generated once only.');
        } else {
          setErrorMsg(json.error || 'Failed to create reminder.');
        }
        return;
      }

      setSuccessMsg('Harvest reminder created once and persisted in MySQL database successfully!');
      setShowModal(false);
      fetchReminders();
    } catch (err: any) {
      console.error('Submit error:', err);
      setErrorMsg(err.message || 'Network error creating reminder.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (id: string, newStatus: string) => {
    try {
      const res = await fetch('/api/farmer/reminders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status: newStatus }),
      });
      if (res.ok) {
        setReminders((prev) =>
          prev.map((r) => (r.id === id ? { ...r, status: newStatus as any } : r))
        );
      }
    } catch (err) {
      console.error('Update status error:', err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this reminder?')) return;
    try {
      const res = await fetch(`/api/farmer/reminders?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        setReminders((prev) => prev.filter((r) => r.id !== id));
      }
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  const calculateDaysRemaining = (targetDateStr: string) => {
    const today = new Date();
    const target = new Date(targetDateStr);
    const diff = Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return diff;
  };

  return (
    <div className="space-y-6 min-h-screen bg-gradient-to-br from-amber-50/50 via-emerald-50/30 to-white p-4 sm:p-6 lg:p-8 rounded-3xl border border-emerald-100/60 shadow-xs max-w-4xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-200/60 bg-white/80 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-amber-900 bg-amber-100 px-3 py-1 rounded-full flex items-center gap-1.5 border border-amber-300">
              <BellRing className="w-3.5 h-3.5 text-amber-700" />
              <span>Automatic Once-Only Harvest Alert System • MySQL Idempotent</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Harvest Date Reminders
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Automated alerts calculated from planting dates. Guaranteed once-only delivery without duplicates or spam.
          </p>
        </div>

        <button
          onClick={() => {
            setErrorMsg('');
            setSuccessMsg('');
            setShowModal(true);
          }}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-700/20 flex items-center gap-2 transition-all hover:scale-[1.02] shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Harvest Alert</span>
        </button>
      </div>

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Idempotency & Workflow Explanation Box */}
      <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs text-amber-950 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <strong className="font-bold">Automatic Once-Only Guarantee:</strong> Reminders are stored directly in MySQL with a strict unique constraint: <code className="font-mono bg-white px-1.5 py-0.5 rounded text-amber-900 border border-amber-200 font-bold">(user_id, crop_name, planting_date, schedule_type)</code>. Once delivered, acknowledged, or completed, an alert will never be re-sent or duplicated.
        </div>
      </div>

      {/* Reminders List */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 bg-white rounded-3xl border border-emerald-200/50">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-600 mb-2" />
          <span className="text-xs font-medium">Loading MySQL harvest reminders...</span>
        </div>
      ) : reminders.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-emerald-200/50 space-y-3">
          <BellRing className="w-12 h-12 mx-auto text-slate-300" />
          <h3 className="font-extrabold text-sm text-slate-800">No active harvest reminders</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Register your first planting date to automatically set up a once-only harvest reminder.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reminders.map((rem) => {
            const daysToHarvest = calculateDaysRemaining(rem.expectedHarvestDate);
            const isCompleted = rem.status === 'COMPLETED';
            const isAcknowledged = rem.status === 'ACKNOWLEDGED';

            return (
              <div
                key={rem.id}
                className="p-6 rounded-3xl bg-white border border-emerald-200/80 shadow-xs space-y-4 hover:border-emerald-500 transition-all"
              >
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                      <BellRing className="w-5 h-5 text-amber-700" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-extrabold text-base text-slate-900">{rem.cropName}</h3>
                        {rem.cropVariety && (
                          <span className="text-xs text-slate-400 font-mono">({rem.cropVariety})</span>
                        )}
                      </div>
                      <span className="text-xs text-slate-500 flex items-center gap-1 font-medium">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{rem.fieldLocation}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-mono font-bold uppercase px-3 py-1 rounded-full border ${
                        isCompleted
                          ? 'bg-slate-100 text-slate-700 border-slate-300'
                          : isAcknowledged
                          ? 'bg-sky-100 text-sky-800 border-sky-300'
                          : 'bg-amber-100 text-amber-900 border-amber-300'
                      }`}
                    >
                      {rem.status}
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full">
                      SCHEDULE: {rem.scheduleType}
                    </span>
                  </div>
                </div>

                {/* 4 Timing Boxes */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 rounded-2xl">
                    <span className="text-slate-400 block text-[10px] uppercase font-mono font-bold">
                      Planting Date
                    </span>
                    <span className="font-bold text-slate-900 mt-1 block font-mono">
                      {rem.plantingDate}
                    </span>
                  </div>

                  <div className="p-3 bg-amber-50 rounded-2xl border border-amber-100">
                    <span className="text-amber-800 block text-[10px] uppercase font-mono font-bold">
                      Alert Trigger Date
                    </span>
                    <span className="font-bold text-amber-950 mt-1 block font-mono">
                      {rem.reminderDate}
                    </span>
                  </div>

                  <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-100">
                    <span className="text-emerald-800 block text-[10px] uppercase font-mono font-bold">
                      Target Harvest
                    </span>
                    <span className="font-bold text-emerald-950 mt-1 block font-mono">
                      {rem.expectedHarvestDate}
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-2xl">
                    <span className="text-slate-400 block text-[10px] uppercase font-mono font-bold">
                      Days Remaining
                    </span>
                    <span className="font-bold text-slate-900 mt-1 block font-mono">
                      {daysToHarvest > 0 ? `${daysToHarvest} Days` : 'Due / Pick Ready'}
                    </span>
                  </div>
                </div>

                {/* Preparation Notes */}
                {rem.notes && (
                  <div className="p-3.5 bg-emerald-50/50 rounded-2xl border border-emerald-100/70 text-xs text-slate-700">
                    <strong className="text-emerald-900 block font-bold mb-0.5">
                      Recommended Harvest Preparation:
                    </strong>
                    <p className="italic">{rem.notes}</p>
                  </div>
                )}

                {/* Actions Bar */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-xs border-t border-slate-100">
                  <span className="text-[11px] text-slate-400 font-mono">
                    Created on {rem.createdAt ? new Date(rem.createdAt).toLocaleDateString() : 'Active'}
                  </span>

                  <div className="flex items-center gap-2">
                    {rem.status === 'SCHEDULED' && (
                      <button
                        onClick={() => handleStatusChange(rem.id, 'ACKNOWLEDGED')}
                        className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold transition-all shadow-xs"
                      >
                        Acknowledge Alert
                      </button>
                    )}

                    {rem.status !== 'COMPLETED' && (
                      <button
                        onClick={() => handleStatusChange(rem.id, 'COMPLETED')}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-all shadow-xs flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Mark Harvest Complete</span>
                      </button>
                    )}

                    <button
                      onClick={() => handleDelete(rem.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                      title="Delete reminder"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Reminder Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] overflow-y-auto animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900">
                Create Automatic Once-Only Harvest Reminder
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Crop Name</label>
                  <input
                    type="text"
                    value={cropName}
                    onChange={(e) => setCropName(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-bold focus:outline-none focus:border-emerald-600"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Crop Variety</label>
                  <input
                    type="text"
                    value={cropVariety}
                    onChange={(e) => setCropVariety(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-bold focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Field Plot Name / Location</label>
                <input
                  type="text"
                  value={fieldName}
                  onChange={(e) => setFieldName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 font-bold focus:outline-none focus:border-emerald-600"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Planting Date</label>
                  <input
                    type="date"
                    value={plantingDate}
                    onChange={(e) => handlePlantingDateChange(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-mono font-bold focus:outline-none focus:border-emerald-600"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Growing Duration (Days)</label>
                  <input
                    type="number"
                    value={growingDurationDays}
                    onChange={(e) => handleDurationChange(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-mono font-bold focus:outline-none focus:border-emerald-600"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Calculated Target Harvest Date
                </label>
                <input
                  type="date"
                  value={expectedHarvestDate}
                  onChange={(e) => setExpectedHarvestDate(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-emerald-300 bg-emerald-50/50 font-mono font-bold text-emerald-950 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Reminder Schedule</label>
                <select
                  value={scheduleType}
                  onChange={(e) => setScheduleType(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 font-bold bg-slate-50 focus:outline-none focus:border-emerald-600"
                >
                  <option value="ON_HARVEST">On Expected Harvest Date</option>
                  <option value="1_DAY_BEFORE">1 Day Before Harvest</option>
                  <option value="3_DAYS_BEFORE">3 Days Before Harvest (Recommended for Crate Booking)</option>
                  <option value="7_DAYS_BEFORE">7 Days Before Harvest (Labor & Storage Prep)</option>
                  <option value="CUSTOM">Custom Date</option>
                </select>
              </div>

              {scheduleType === 'CUSTOM' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Custom Reminder Date</label>
                  <input
                    type="date"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-mono font-bold"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Harvest Preparation Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Once-Only Reminder</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

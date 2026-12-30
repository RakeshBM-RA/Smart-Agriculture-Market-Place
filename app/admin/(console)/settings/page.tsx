'use client';

import React, { useState, useEffect } from 'react';
import { Sliders, Save, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { adminFetch } from '@/lib/admin/clientFetch';
import { useAdminConsole } from '@/components/admin/SuperAdminShell';
import ConfirmModal from '@/components/admin/ConfirmModal';

export default function AdminSettingsPage() {
  const { isDark } = useAdminConsole();

  const [commission, setCommission] = useState({
    commissionRatePct: 0,
    razorpayFeeNote: 'Direct farmer settlement (0% platform commission)',
    minOrderAmountInr: 1,
    defaultDeliveryFeeInr: 0,
    freeDeliveryAboveInr: 500,
  });
  const [maintenance, setMaintenance] = useState({
    enabled: false,
    title: 'Scheduled Platform Maintenance',
    message: 'AgriSmart marketplace is undergoing scheduled upgrades. Admin operations remain active.',
  });
  const [flags, setFlags] = useState({
    aiAssistant: true,
    whisperVoice: true,
    blockchainAudit: true,
    razorpayOnline: true,
    codOrders: true,
    farmerRegistration: true,
    buyerRegistration: true,
    productAutoApprove: true,
  });

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

  useEffect(() => {
    adminFetch('/api/admin/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.success) return;
        if (d.settings?.commission_settings) setCommission(d.settings.commission_settings);
        if (d.settings?.maintenance_mode) setMaintenance(d.settings.maintenance_mode);
        if (d.settings?.feature_flags) setFlags(d.settings.feature_flags);
      });
  }, []);

  const persistAll = async () => {
    setSaving(true);
    try {
      const res = await adminFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          commission_settings: commission,
          maintenance_mode: maintenance,
          feature_flags: flags,
        }),
      });
      if (res.ok) {
        setNotice('Commission, feature controls, and maintenance configuration saved & audit-logged.');
        setTimeout(() => setNotice(null), 4000);
      }
    } finally {
      setSaving(false);
    }
  };

  const cardClass = isDark
    ? 'bg-[#0d192b] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs';
  const inputClass = isDark
    ? 'bg-slate-950 border-slate-800 text-white'
    : 'bg-slate-50 border-slate-200 text-slate-900';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
            <Sliders className="w-6 h-6 text-emerald-500" />
            <span>Marketplace Commission, Feature Flags &amp; Maintenance</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Configure commission percentages, registration gates, payment methods, and platform maintenance mode.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setConfirmSaveOpen(true)}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs self-start"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}

      {/* Commission & Order Rules */}
      <div className={`p-6 rounded-3xl border space-y-4 ${cardClass}`}>
        <h2 className="font-extrabold text-base">Marketplace Commission &amp; Order Pricing Policy</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-bold text-slate-400 mb-1">Platform Commission (%)</label>
            <input
              type="number"
              min={0}
              max={25}
              step={0.5}
              value={commission.commissionRatePct}
              onChange={(e) => setCommission((c) => ({ ...c, commissionRatePct: Number(e.target.value) }))}
              className={`w-full p-2.5 rounded-xl border font-mono ${inputClass}`}
            />
          </div>
          <div>
            <label className="block font-bold text-slate-400 mb-1">Default Delivery Fee (₹)</label>
            <input
              type="number"
              min={0}
              value={commission.defaultDeliveryFeeInr}
              onChange={(e) => setCommission((c) => ({ ...c, defaultDeliveryFeeInr: Number(e.target.value) }))}
              className={`w-full p-2.5 rounded-xl border font-mono ${inputClass}`}
            />
          </div>
          <div>
            <label className="block font-bold text-slate-400 mb-1">Free Delivery Threshold (₹)</label>
            <input
              type="number"
              min={0}
              value={commission.freeDeliveryAboveInr}
              onChange={(e) => setCommission((c) => ({ ...c, freeDeliveryAboveInr: Number(e.target.value) }))}
              className={`w-full p-2.5 rounded-xl border font-mono ${inputClass}`}
            />
          </div>
        </div>
      </div>

      {/* Feature Controls */}
      <div className={`p-6 rounded-3xl border space-y-4 ${cardClass}`}>
        <h2 className="font-extrabold text-base">Platform Feature Controls</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {[
            ['razorpayOnline', 'Razorpay Online Checkout'],
            ['codOrders', 'Cash on Delivery (COD)'],
            ['blockchainAudit', 'Blockchain Ledger Anchoring'],
            ['aiAssistant', 'Gemini AI Farm Agronomist'],
            ['whisperVoice', 'Whisper Voice Dictation'],
            ['farmerRegistration', 'Open Farmer Registration'],
            ['buyerRegistration', 'Open Buyer Registration'],
            ['productAutoApprove', 'Auto-Approve New Farmer Products'],
          ].map(([key, label]) => (
            <label key={key} className="flex items-center justify-between p-3.5 rounded-2xl border border-slate-700/40 cursor-pointer">
              <span className="font-semibold">{label}</span>
              <input
                type="checkbox"
                checked={Boolean((flags as any)[key])}
                onChange={(e) => setFlags((f) => ({ ...f, [key]: e.target.checked }))}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Maintenance Mode */}
      <div className={`p-6 rounded-3xl border space-y-4 ${maintenance.enabled ? 'border-amber-500/60' : ''} ${cardClass}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className={`w-5 h-5 ${maintenance.enabled ? 'text-amber-400' : 'text-slate-400'}`} />
            <div>
              <h2 className="font-extrabold text-base">Maintenance Mode</h2>
              <p className="text-xs text-slate-400">Shows maintenance notice on storefront while keeping Super Admin Console active.</p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={maintenance.enabled}
            onChange={(e) => setMaintenance((m) => ({ ...m, enabled: e.target.checked }))}
            className="w-5 h-5 accent-amber-500"
          />
        </div>
        <input
          type="text"
          value={maintenance.message}
          onChange={(e) => setMaintenance((m) => ({ ...m, message: e.target.value }))}
          className={`w-full p-2.5 rounded-xl border text-xs ${inputClass}`}
        />
      </div>

      <ConfirmModal
        open={confirmSaveOpen}
        title="Apply Platform Settings?"
        description="Updates commission policy, feature toggles, and maintenance mode in MySQL and records an audit log."
        confirmLabel="Apply Settings"
        danger={maintenance.enabled}
        loading={saving}
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={async () => {
          setConfirmSaveOpen(false);
          await persistAll();
        }}
      />
    </div>
  );
}

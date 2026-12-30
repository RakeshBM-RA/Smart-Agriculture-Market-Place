'use client';

import React, { useState, useEffect } from 'react';
import { Bot, Mic, RefreshCw, CheckCircle2, AlertTriangle, Globe, Save } from 'lucide-react';
import { adminFetch } from '@/lib/admin/clientFetch';
import { useAdminConsole } from '@/components/admin/SuperAdminShell';

export default function AdminAiServicesPage() {
  const { isDark } = useAdminConsole();

  const [gemini, setGemini] = useState<any>({ status: 'CHECKING', detail: '' });
  const [whisper, setWhisper] = useState<any>({ status: 'CHECKING', detail: '' });
  const [agmarknetLogs, setAgmarknetLogs] = useState<any[]>([]);
  const [featureFlags, setFeatureFlags] = useState<any>({
    aiAssistant: true,
    whisperVoice: true,
  });
  const [languageSettings, setLanguageSettings] = useState<any>({
    defaultLanguage: 'en',
    enabledLanguages: ['en'],
    enforceEnglishOnly: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadHealth = async (probeGemini = false) => {
    setLoading(true);
    try {
      const r = await adminFetch(`/api/admin/services-health${probeGemini ? '?probeGemini=1' : ''}`);
      const d = await r.json();
      if (d?.success) {
        setGemini(d.gemini);
        setWhisper(d.whisper);
        setAgmarknetLogs(d.agmarknetLogs || []);
        if (d.settings?.feature_flags) setFeatureFlags(d.settings.feature_flags);
        if (d.settings?.language_settings) setLanguageSettings(d.settings.language_settings);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHealth(false);
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await adminFetch('/api/admin/services-health', {
        method: 'PATCH',
        body: JSON.stringify({ featureFlags, languageSettings }),
      });
      if (res.ok) {
        setNotice('Saved AI Assistant, Whisper & Language configuration.');
        setTimeout(() => setNotice(null), 3500);
      }
    } finally {
      setSaving(false);
    }
  };

  const cardClass = isDark
    ? 'bg-[#0d192b] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
            <Bot className="w-6 h-6 text-emerald-500" />
            <span>AI Assistant, Gemini API, Whisper STT &amp; Language Controls</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Live service diagnostics (honestly identifies unavailable integrations instead of faking status).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadHealth(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Run Live Gemini &amp; Whisper Probe</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-semibold">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Gemini API Health */}
        <div className={`p-6 rounded-3xl border space-y-3 ${cardClass}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 font-black text-base">
              <Bot className="w-5 h-5 text-emerald-500" />
              <span>Google Gemini API</span>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold inline-flex items-center gap-1 ${
                gemini.status === 'ONLINE' || gemini.status === 'CONFIGURED'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {gemini.status === 'ONLINE' || gemini.status === 'CONFIGURED' ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <AlertTriangle className="w-3 h-3" />
              )}
              <span>{gemini.status}</span>
            </span>
          </div>
          <p className="text-xs text-slate-400">{gemini.detail}</p>
          {gemini.latencyMs != null && (
            <div className="text-[11px] font-mono text-emerald-400">Round-trip latency: {gemini.latencyMs} ms</div>
          )}
        </div>

        {/* Whisper STT Health */}
        <div className={`p-6 rounded-3xl border space-y-3 ${cardClass}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 font-black text-base">
              <Mic className="w-5 h-5 text-emerald-500" />
              <span>Whisper Speech-to-Text (FastAPI)</span>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold inline-flex items-center gap-1 ${
                whisper.status === 'ONLINE'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {whisper.status === 'ONLINE' ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <AlertTriangle className="w-3 h-3" />
              )}
              <span>{whisper.status}</span>
            </span>
          </div>
          <p className="text-xs text-slate-400">{whisper.detail}</p>
          <div className="text-[11px] font-mono text-slate-400">Endpoint: {whisper.endpoint}</div>
        </div>
      </div>

      {/* Controls */}
      <div className={`p-6 rounded-3xl border space-y-5 ${cardClass}`}>
        <div className="flex items-center justify-between border-b border-slate-700/40 pb-3">
          <div className="flex items-center gap-2 font-black text-base">
            <Globe className="w-5 h-5 text-emerald-500" />
            <span>AI Feature Flags &amp; Language Settings</span>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <label className="flex items-center justify-between p-4 rounded-2xl border border-slate-700/40 cursor-pointer">
            <div>
              <div className="font-bold text-sm">Enable AI Farm Agronomist &amp; Assistant</div>
              <div className="text-slate-400 text-[11px]">Controls availability of Gemini endpoints &amp; assistant UI</div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(featureFlags.aiAssistant)}
              onChange={(e) => setFeatureFlags((f: any) => ({ ...f, aiAssistant: e.target.checked }))}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>

          <label className="flex items-center justify-between p-4 rounded-2xl border border-slate-700/40 cursor-pointer">
            <div>
              <div className="font-bold text-sm">Enable Whisper Voice Transcription</div>
              <div className="text-slate-400 text-[11px]">Controls microphone WebSocket transcription feature flag</div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(featureFlags.whisperVoice)}
              onChange={(e) => setFeatureFlags((f: any) => ({ ...f, whisperVoice: e.target.checked }))}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>

          <label className="flex items-center justify-between p-4 rounded-2xl border border-slate-700/40 cursor-pointer">
            <div>
              <div className="font-bold text-sm">Enforce English-Only Platform Mode</div>
              <div className="text-slate-400 text-[11px]">Matches current English-only storefront &amp; console setting</div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(languageSettings.enforceEnglishOnly)}
              onChange={(e) =>
                setLanguageSettings((l: any) => ({ ...l, enforceEnglishOnly: e.target.checked }))
              }
              className="w-4 h-4 accent-emerald-500"
            />
          </label>
        </div>

        <div className="pt-2">
          <div className="text-xs font-bold mb-2">Recent AGMARKNET Market Sync Logs</div>
          <div className="space-y-1.5 text-xs">
            {agmarknetLogs.length === 0 ? (
              <p className="text-slate-400">No sync logs yet.</p>
            ) : (
              agmarknetLogs.map((l: any, i: number) => (
                <div key={i} className="flex items-center justify-between p-2.5 rounded-xl border border-slate-800/40 font-mono text-[11px]">
                  <span>{l.source} • {l.status} ({l.records_upserted} records)</span>
                  <span className="text-slate-400">
                    {l.synced_at ? new Date(l.synced_at).toLocaleString('en-IN') : ''}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

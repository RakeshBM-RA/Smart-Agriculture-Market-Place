'use client';

import React, { useState, useEffect } from 'react';
import { DatabaseBackup, Server, RefreshCw, HardDrive, CheckCircle2 } from 'lucide-react';
import { adminFetch } from '@/lib/admin/clientFetch';
import { useAdminConsole } from '@/components/admin/SuperAdminShell';
import ConfirmModal from '@/components/admin/ConfirmModal';

export default function AdminSystemPage() {
  const { isDark } = useAdminConsole();

  const [sys, setSys] = useState<any>({
    database: { status: 'CHECKING', latencyMs: 0, tablesCount: 0, tables: [] },
    backups: [],
    uploads: { filesCount: 0, totalBytes: 0 },
    runtime: { nodeVersion: '', platform: '', uptimeSeconds: 0, rssMb: 0, heapUsedMb: 0, hostTotalMemGb: 0 },
  });
  const [loading, setLoading] = useState(true);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadSystem = async () => {
    setLoading(true);
    try {
      const r = await adminFetch('/api/admin/system');
      const d = await r.json();
      if (d?.success) setSys(d);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSystem();
  }, []);

  const triggerBackup = async () => {
    setCreatingBackup(true);
    try {
      const r = await adminFetch('/api/admin/system', { method: 'POST' });
      const d = await r.json();
      if (d?.success) {
        setNotice(`Database backup created: ${d.fileName} (${(d.sizeBytes / 1024).toFixed(1)} KB)`);
        setTimeout(() => setNotice(null), 5000);
        loadSystem();
      }
    } finally {
      setCreatingBackup(false);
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
            <DatabaseBackup className="w-6 h-6 text-emerald-500" />
            <span>Database Backup Status &amp; System Health</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time MySQL health, table statistics, disk snapshots in backups/, and Node runtime telemetry.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadSystem}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 text-xs font-bold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
          >
            <DatabaseBackup className="w-4 h-4" /> Create Backup Snapshot
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className={`p-4 rounded-2xl border ${cardClass}`}>
          <div className="text-[10px] font-mono uppercase text-slate-400">MySQL Pool</div>
          <div className="text-lg font-black text-emerald-400 mt-1">{sys.database.status}</div>
          <div className="text-[11px] font-mono text-slate-400">Latency: {sys.database.latencyMs} ms</div>
        </div>
        <div className={`p-4 rounded-2xl border ${cardClass}`}>
          <div className="text-[10px] font-mono uppercase text-slate-400">Database Tables</div>
          <div className="text-2xl font-black font-mono mt-1">{sys.database.tablesCount}</div>
          <div className="text-[11px] text-slate-400">InnoDB tables live</div>
        </div>
        <div className={`p-4 rounded-2xl border ${cardClass}`}>
          <div className="text-[10px] font-mono uppercase text-slate-400">Runtime Memory</div>
          <div className="text-lg font-black font-mono mt-1">
            {sys.runtime.heapUsedMb} MB / {sys.runtime.rssMb} MB RSS
          </div>
          <div className="text-[11px] text-slate-400">{sys.runtime.nodeVersion}</div>
        </div>
        <div className={`p-4 rounded-2xl border ${cardClass}`}>
          <div className="text-[10px] font-mono uppercase text-slate-400">Media Uploads</div>
          <div className="text-lg font-black font-mono mt-1">{sys.uploads.filesCount} files</div>
          <div className="text-[11px] text-slate-400">{(sys.uploads.totalBytes / 1024).toFixed(1)} KB on disk</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className={`p-5 rounded-3xl border space-y-3 ${cardClass}`}>
          <div className="flex items-center gap-2 font-black text-sm">
            <HardDrive className="w-4 h-4 text-emerald-500" />
            <span>Saved Database Backups ({sys.backups.length})</span>
          </div>
          <div className="space-y-2 max-h-80 overflow-y-auto text-xs font-mono">
            {sys.backups.map((b: any) => (
              <div key={b.name} className="p-2.5 rounded-xl border border-slate-800/40 flex items-center justify-between gap-2">
                <span className="truncate text-emerald-400">{b.name}</span>
                <span className="text-slate-400 shrink-0">{(b.sizeBytes / 1024).toFixed(1)} KB</span>
              </div>
            ))}
          </div>
        </div>

        <div className={`p-5 rounded-3xl border space-y-3 ${cardClass}`}>
          <div className="flex items-center gap-2 font-black text-sm">
            <Server className="w-4 h-4 text-emerald-500" />
            <span>MySQL Table Row Counts</span>
          </div>
          <div className="space-y-1.5 max-h-80 overflow-y-auto text-xs font-mono">
            {(sys.database.tables || []).map((t: any) => (
              <div key={t.name} className="p-2 rounded-xl border border-slate-800/40 flex items-center justify-between">
                <span>{t.name}</span>
                <span className="text-emerald-400 font-bold">{t.rows.toLocaleString('en-IN')} rows</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmOpen}
        title="Create JSON Database Snapshot?"
        description="Exports all MySQL tables (with password hashes & 2FA secrets redacted) to backups/ and logs an admin audit entry."
        confirmLabel="Create Snapshot"
        danger={false}
        loading={creatingBackup}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={async () => {
          setConfirmOpen(false);
          await triggerBackup();
        }}
      />
    </div>
  );
}

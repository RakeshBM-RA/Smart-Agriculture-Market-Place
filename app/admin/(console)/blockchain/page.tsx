'use client';

import React, { useState, useEffect } from 'react';
import {
  Layers,
  ShieldCheck,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react';
import { adminFetch } from '@/lib/admin/clientFetch';
import { useAdminConsole } from '@/components/admin/SuperAdminShell';

export default function AdminBlockchainPage() {
  const { isDark } = useAdminConsole();

  const [config, setConfig] = useState<any>({});
  const [stats, setStats] = useState({ totalRecords: 0, onChainConfirmed: 0, offChainAnchored: 0 });
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  const loadData = async (probe = false) => {
    setLoading(true);
    try {
      const r = await adminFetch(`/api/admin/blockchain${probe ? '?probeRpc=1' : ''}`);
      const d = await r.json();
      if (d?.success) {
        setConfig(d.config || {});
        setStats(d.stats || { totalRecords: 0, onChainConfirmed: 0, offChainAnchored: 0 });
        setTransactions(d.transactions || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true);
  }, []);

  const handleVerifyRow = async (id: number) => {
    const res = await adminFetch('/api/admin/blockchain', {
      method: 'POST',
      body: JSON.stringify({ id }),
    });
    const d = await res.json();
    if (d?.success) {
      setVerifyMsg(
        `Record #${id}: hash format ${d.hashFormatValid ? 'VALID' : 'INVALID'} • On-chain: ${
          d.isOnChain ? 'YES (Polygon Amoy)' : 'Off-chain cryptographic anchor'
        }`
      );
      setTimeout(() => setVerifyMsg(null), 5000);
    }
  };

  const filtered = transactions.filter((t) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      String(t.transaction_reference || '').toLowerCase().includes(q) ||
      String(t.transaction_hash || '').toLowerCase().includes(q) ||
      String(t.record_hash || '').toLowerCase().includes(q) ||
      String(t.order_id || '').includes(q)
    );
  });

  const cardClass = isDark
    ? 'bg-[#0d192b] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs';

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-3xl bg-gradient-to-r from-[#081526] via-[#0c2334] to-[#0a2e26] border border-emerald-500/20 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black flex items-center gap-2">
            <Layers className="w-6 h-6 text-emerald-400" />
            <span>Blockchain Escrow &amp; Integrity Verification</span>
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Polygon Amoy audit ledger (zero PII stored on-chain). Honest verification of on-chain vs off-chain cryptographic hashes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadData(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Probe RPC &amp; Refresh</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className={`p-4 rounded-2xl border ${cardClass}`}>
          <div className="text-[10px] font-mono uppercase text-slate-400">Network / RPC</div>
          <div className="text-sm font-black mt-1 text-emerald-400">
            {config.rpcReachable ? `ONLINE (Block #${config.latestBlock})` : 'RPC UNREACHABLE'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 truncate">{config.network}</div>
        </div>
        <div className={`p-4 rounded-2xl border ${cardClass}`}>
          <div className="text-[10px] font-mono uppercase text-slate-400">Signer Key Status</div>
          <div className={`text-sm font-black mt-1 ${config.onChainSignerConfigured ? 'text-emerald-400' : 'text-amber-400'}`}>
            {config.onChainSignerConfigured ? 'CONFIGURED' : 'OFF-CHAIN ONLY'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {config.onChainSignerConfigured ? 'Live Amoy tx signing enabled' : 'Set BLOCKCHAIN_SIGNER_PRIVATE_KEY to broadcast'}
          </div>
        </div>
        <div className={`p-4 rounded-2xl border ${cardClass}`}>
          <div className="text-[10px] font-mono uppercase text-slate-400">On-Chain Anchored</div>
          <div className="text-2xl font-black font-mono mt-1 text-emerald-400">{stats.onChainConfirmed}</div>
        </div>
        <div className={`p-4 rounded-2xl border ${cardClass}`}>
          <div className="text-[10px] font-mono uppercase text-slate-400">Off-Chain Hashed</div>
          <div className="text-2xl font-black font-mono mt-1">{stats.offChainAnchored}</div>
        </div>
      </div>

      {verifyMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-mono">
          {verifyMsg}
        </div>
      )}

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search order ID, reference, or SHA256/keccak256 hash..."
          className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-xs ${
            isDark ? 'bg-slate-950 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
          }`}
        />
      </div>

      <div className={`p-5 rounded-3xl border overflow-x-auto ${cardClass}`}>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-700/40 text-slate-400 font-mono uppercase text-[10px]">
              <th className="py-3">Event &amp; Order</th>
              <th className="py-3">Reference / Hash</th>
              <th className="py-3 text-center">Method / Status</th>
              <th className="py-3 text-center">Chain State</th>
              <th className="py-3 text-right">Verify</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/40">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-400">
                  No blockchain ledger records yet.
                </td>
              </tr>
            ) : (
              filtered.map((t) => (
                <tr key={t.id}>
                  <td className="py-3">
                    <div className="font-bold text-emerald-400">{t.event_type || 'PAYMENT_EVENT'}</div>
                    <div className="text-[11px] font-mono text-slate-400">Order #{t.order_id}</div>
                  </td>
                  <td className="py-3 font-mono text-[11px]">
                    <div>{t.transaction_reference}</div>
                    <div className="text-[10px] text-slate-400 truncate max-w-[260px]">
                      {t.transaction_hash || t.record_hash}
                    </div>
                  </td>
                  <td className="py-3 text-center font-mono">
                    {t.payment_method || 'N/A'} • {t.confirmation_status}
                  </td>
                  <td className="py-3 text-center">
                    {t.isOnChain ? (
                      <a
                        href={`https://amoy.polygonscan.com/tx/${t.transaction_hash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-bold"
                      >
                        <CheckCircle2 className="w-3 h-3" /> ON-CHAIN <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-mono">
                        <AlertTriangle className="w-3 h-3 text-amber-400" /> OFF-CHAIN HASH
                      </span>
                    )}
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleVerifyRow(t.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 font-bold"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" /> Verify
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Layers,
  Search,
  Filter,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  CreditCard,
  Building,
  Smartphone,
  Banknote,
  ArrowRight,
  FileCheck,
  Download,
  IndianRupee,
  TrendingUp,
} from 'lucide-react';

export default function FarmerTransactionsPage() {
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    async function loadFarmerTransactions() {
      try {
        setLoading(true);
        const res = await fetch(`/api/blockchain/transactions?status=${statusFilter}`, { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          if (json.transactions) {
            setTransactions(json.transactions);
          }
        }
      } catch (err) {
        console.error('Failed to load farmer blockchain transactions:', err);
      } finally {
        setLoading(false);
      }
    }
    loadFarmerTransactions();
  }, [statusFilter]);

  const totalVolume = transactions.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

  const filtered = transactions.filter((t) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (t.transaction_reference && t.transaction_reference.toLowerCase().includes(q)) ||
      (t.transaction_hash && t.transaction_hash.toLowerCase().includes(q)) ||
      (t.buyer_name && t.buyer_name.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-6 sm:py-8 animate-in fade-in duration-300">
      {/* Top Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-emerald-950 via-teal-900 to-slate-900 text-white shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-3 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-mono font-bold uppercase tracking-wider">
              Farmer Direct Escrow
            </span>
            <span className="text-xs text-slate-300 font-mono">Polygon Amoy PoS</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Sales & Blockchain Ledger
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
            Verified bank settlements and immutable smart contract receipts. Zero commission deducted from farmer payouts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/farmer/sales"
            className="py-3 px-5 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-extrabold text-xs transition-colors border border-white/20"
          >
            ← Sales Analytics
          </Link>
          <Link
            href="/verify-transaction"
            className="py-3 px-5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center gap-2 shadow-lg transition-all"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-950" />
            <span>Public Ledger Verifier</span>
          </Link>
        </div>
      </div>

      {/* KPI 3 Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-white border border-emerald-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase font-mono block">
            Verified On-Chain Volume
          </span>
          <div className="text-2xl font-black text-slate-900 font-mono mt-1">
            ₹{totalVolume.toLocaleString('en-IN')}
          </div>
          <span className="text-[11px] text-emerald-700 font-semibold block mt-1">
            100% Settled directly to bank
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-emerald-200 shadow-xs">
          <span className="text-[11px] font-bold text-emerald-700 uppercase font-mono block">
            Platform Middlemen Commission
          </span>
          <div className="text-2xl font-black text-emerald-800 font-mono mt-1">
            ₹0.00 (0.0%)
          </div>
          <span className="text-[11px] text-emerald-700 font-semibold block mt-1">
            Fair farm-gate price guarantee
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase font-mono block">
            Smart Contract Status
          </span>
          <div className="text-base font-bold text-slate-800 font-mono mt-1">
            AgriSmartTransactionLedger
          </div>
          <span className="text-[11px] text-slate-500 block truncate font-mono mt-0.5">
            0x7894...dC2e1 (Amoy Testnet)
          </span>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {['ALL', 'ONCHAIN_CONFIRMED', 'OFFCHAIN_HASHED', 'PENDING_COD'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`py-2 px-3.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
                statusFilter === st
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Tx Ref, Buyer, Hash..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
          />
        </div>
      </div>

      {/* Ledger Table */}
      {loading ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-slate-200">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin mx-auto mb-3" />
          <p className="text-xs text-slate-500 font-mono">Syncing farmer blockchain records...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 space-y-2">
          <Layers className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="font-extrabold text-slate-800 text-sm">No Blockchain Transactions Recorded Yet</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            When buyers complete checkout, verified transactions with cryptographic proof will be recorded on Polygon Amoy.
          </p>
        </div>
      ) : (
        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-mono uppercase text-[10px]">
                  <th className="pb-3 font-bold">Transaction Reference</th>
                  <th className="pb-3 font-bold">Order Details</th>
                  <th className="pb-3 font-bold">Buyer</th>
                  <th className="pb-3 font-bold">Payout Amount</th>
                  <th className="pb-3 font-bold">Platform Fee</th>
                  <th className="pb-3 font-bold">Ledger Status</th>
                  <th className="pb-3 font-bold text-right">Audit Proof</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {filtered.map((t) => (
                  <tr key={t.blockchain_id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 pr-2">
                      <div className="font-bold text-slate-900">{t.transaction_reference}</div>
                      <div className="text-[10px] text-emerald-700 font-bold">{t.event_type || 'PAYMENT_CONFIRMED'}</div>
                      <div className="text-[10px] text-slate-400 truncate max-w-xs">
                        {t.transaction_hash ? `Tx: ${t.transaction_hash}` : `Hash: ${t.record_hash}`}
                      </div>
                    </td>
                    <td className="py-3.5 text-slate-700">
                      <div>#{t.order_number || t.order_id}</div>
                      {t.product_summary && (
                        <div className="text-[10px] text-slate-500 max-w-[160px] truncate">{t.product_summary}</div>
                      )}
                    </td>
                    <td className="py-3.5 font-mono text-slate-700">
                      {t.buyer_reference || 'BUYER-REF'}
                    </td>
                    <td className="py-3.5 font-bold text-emerald-800 text-sm">
                      ₹{t.amount} {t.currency || 'INR'}
                    </td>
                    <td className="py-3.5 text-emerald-700 font-bold">₹0.00 (0%)</td>
                    <td className="py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          t.is_onchain === 1
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{t.confirmation_status || 'OFFCHAIN_HASHED'}</span>
                      </span>
                    </td>
                    <td className="py-3.5 text-right space-x-1">
                      {t.block_explorer_url && (
                        <a
                          href={t.block_explorer_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Amoy</span>
                        </a>
                      )}
                      <Link
                        href={`/verify-transaction?txRef=${encodeURIComponent(t.transaction_reference)}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-emerald-600 text-slate-700 hover:text-emerald-800 text-[11px] font-bold transition-colors"
                      >
                        <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Verify</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Layers,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  RotateCcw,
  ExternalLink,
  ShieldCheck,
  CreditCard,
  Building,
  Smartphone,
  Banknote,
  Wallet,
  ArrowRight,
  Eye,
  FileCheck,
  Download,
  AlertTriangle,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';

export default function BuyerTransactionsPage() {
  const { user } = useMarketplace();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTx, setSelectedTx] = useState<any | null>(null);

  useEffect(() => {
    async function loadTransactions() {
      if (!user?.id) {
        setTransactions([]);
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const buyerId = user.id.replace(/\D/g, '');
        if (!buyerId) {
          setTransactions([]);
          setLoading(false);
          return;
        }
        const res = await fetch(`/api/blockchain/transactions?buyerId=${buyerId}&status=${statusFilter}`);
        if (res.ok) {
          const json = await res.json();
          if (json.transactions) {
            setTransactions(json.transactions);
          }
        }
      } catch (err) {
        console.error('Failed to load transactions:', err);
      } finally {
        setLoading(false);
      }
    }
    loadTransactions();
  }, [user, statusFilter]);

  const filtered = transactions.filter((t) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (t.transaction_reference && t.transaction_reference.toLowerCase().includes(q)) ||
      (t.transaction_hash && t.transaction_hash.toLowerCase().includes(q)) ||
      (t.order_id && String(t.order_id).includes(q))
    );
  });

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-6 sm:py-8 animate-in fade-in duration-300">
      {/* Top Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-3 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-mono font-bold uppercase tracking-wider">
              Polygon Amoy Testnet
            </span>
            <span className="text-xs text-slate-300 font-mono">Chain ID 80002</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            My Transactions & Blockchain Ledger
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
            Complete cryptographic audit trail of all payments and orders. Every record is permanently timestamped on Polygon Amoy.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/verify-transaction"
            className="py-3 px-5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center gap-2 shadow-lg transition-all"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-950" />
            <span>Verify Any Transaction</span>
          </Link>
        </div>
      </div>

      {/* Filters and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {['ALL', 'CONFIRMED', 'PAID', 'PENDING', 'REFUNDED'].map((st) => (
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
            placeholder="Search by Tx Ref, Hash, Order ID..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
          />
        </div>
      </div>

      {/* Transactions Table / Cards */}
      {loading ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-slate-200">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin mx-auto mb-3" />
          <p className="text-xs text-slate-500 font-mono">Syncing blockchain transaction records...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Layers className="w-6 h-6" />
          </div>
          <h3 className="font-extrabold text-slate-800 text-sm">No Transactions Found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Transactions made in the marketplace will be cryptographically anchored on Polygon Amoy and appear here automatically.
          </p>
          <Link
            href="/buyer"
            className="inline-flex py-2.5 px-4 rounded-xl bg-emerald-600 text-white font-bold text-xs"
          >
            Explore Fresh Harvest
          </Link>
        </div>
      ) : (
        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-mono uppercase text-[10px]">
                  <th className="pb-3 font-bold">Transaction Reference</th>
                  <th className="pb-3 font-bold">Order ID</th>
                  <th className="pb-3 font-bold">Date & Time</th>
                  <th className="pb-3 font-bold">Payment Method</th>
                  <th className="pb-3 font-bold">Amount</th>
                  <th className="pb-3 font-bold">Ledger Status</th>
                  <th className="pb-3 font-bold text-right">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {filtered.map((t) => (
                  <tr key={t.blockchain_id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 pr-2">
                      <div className="font-bold text-slate-900">{t.transaction_reference}</div>
                      <div className="text-[10px] text-slate-400 truncate max-w-xs">{t.transaction_hash}</div>
                    </td>
                    <td className="py-3.5 text-slate-700">#{t.order_id}</td>
                    <td className="py-3.5 text-slate-500 text-[11px]">
                      {t.recorded_at ? new Date(t.recorded_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      }) : 'Recent'}
                    </td>
                    <td className="py-3.5">
                      <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                        {t.payment_method || 'UPI'}
                      </span>
                    </td>
                    <td className="py-3.5 font-bold text-emerald-800 text-sm">
                      ₹{t.amount} {t.currency || 'INR'}
                    </td>
                    <td className="py-3.5">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>{t.confirmation_status || 'CONFIRMED'}</span>
                      </span>
                    </td>
                    <td className="py-3.5 text-right space-x-2">
                      <Link
                        href={`/verify-transaction?txRef=${encodeURIComponent(t.transaction_reference)}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-emerald-600 text-slate-700 hover:text-emerald-800 text-[11px] font-bold transition-colors"
                      >
                        <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Audit Proof</span>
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

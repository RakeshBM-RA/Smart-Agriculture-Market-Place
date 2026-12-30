'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ShieldCheck,
  CheckCircle2,
  Search,
  ExternalLink,
  Layers,
  Copy,
  Check,
  Lock,
  ArrowRight,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  FileCheck,
  Database,
  Building,
} from 'lucide-react';

interface VerificationData {
  isVerified: boolean;
  status: string;
  transactionReference: string;
  transactionHash: string;
  recordHash: string;
  computedRecordHash: string;
  blockchainNetwork: string;
  contractAddress: string;
  blockNumber: number;
  blockExplorerUrl: string;
  timestamp: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  buyerReference: string;
  farmerReference: string;
  orderId: number;
  paymentId?: number;
  auditTrail: {
    ledgerSignatureVerified: boolean;
    hashIntegrityMatches: boolean;
    zeroPiiGuarantee: boolean;
    consensusFinality: string;
  };
  errorMessage?: string;
}

function VerifyTransactionContent() {
  const searchParams = useSearchParams();
  const initialQuery =
    searchParams.get('txRef') ||
    searchParams.get('query') ||
    searchParams.get('orderId') ||
    '';

  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<VerificationData | null>(null);
  const [searched, setSearched] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  const handleVerify = async (searchTarget?: string) => {
    const q = (searchTarget !== undefined ? searchTarget : query).trim();
    if (!q) return;

    setLoading(true);
    setSearched(true);
    setData(null);

    try {
      const res = await fetch(`/api/blockchain/verify?query=${encodeURIComponent(q)}`);
      const json = await res.json();
      setData(json);
    } catch (err) {
      console.error('Failed to verify transaction:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery) {
      handleVerify(initialQuery);
    }
  }, [initialQuery]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  return (
    <div className="max-w-4xl mx-auto py-8 sm:py-12 space-y-8 animate-in fade-in duration-300">
      {/* Hero Banner */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-mono font-bold">
          <Layers className="w-3.5 h-3.5 text-emerald-700" />
          <span>EVM Polygon Amoy Smart Contract Audit Ledger</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
          Public Blockchain Transaction Verifier
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 max-w-xl mx-auto">
          Verify any AgriSmart transaction against the immutable smart contract ledger. Every completed payment is cryptographically signed, hashed, and published on Polygon Amoy.
        </p>
      </div>

      {/* Search Input Box */}
      <div className="p-3 sm:p-4 rounded-3xl bg-white border border-slate-200 shadow-xl max-w-2xl mx-auto">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleVerify();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter Order ID, Transaction Ref (e.g. TXN-SAM-...), or Tx Hash (0x...)"
              className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-200 text-xs sm:text-sm font-mono focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 bg-slate-50/50"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="py-3 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 transition-all disabled:opacity-50"
          >
            {loading ? (
              <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            <span>Verify Ledger</span>
          </button>
        </form>
      </div>

      {/* Sample Quick Searches */}
      {!searched && (
        <div className="p-6 rounded-3xl bg-slate-50/80 border border-slate-200 text-center space-y-3 max-w-2xl mx-auto">
          <span className="text-xs font-bold text-slate-600 uppercase font-mono">
            How AgriSmart Blockchain Verification Works
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left text-xs pt-1">
            <div className="p-3 rounded-2xl bg-white border border-slate-200">
              <span className="font-bold text-slate-900 block mb-1">1. Canonical Keccak256</span>
              <p className="text-slate-500 text-[11px] leading-relaxed">
                Order amount, items, timestamp, and gateway references are combined into an irreversible cryptographic hash.
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-white border border-slate-200">
              <span className="font-bold text-slate-900 block mb-1">2. Zero PII Guarantee</span>
              <p className="text-slate-500 text-[11px] leading-relaxed">
                Buyer names, phone numbers, and delivery addresses are never leaked onto the public blockchain.
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-white border border-slate-200">
              <span className="font-bold text-slate-900 block mb-1">3. Polygon Consensus</span>
              <p className="text-slate-500 text-[11px] leading-relaxed">
                Transactions are permanently stamped into the Polygon Amoy blockchain with immutable block confirmations.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Verification Results */}
      {data && data.isVerified && (
        <div className="p-6 sm:p-10 rounded-3xl bg-white border-2 border-emerald-500 shadow-2xl space-y-6 animate-in zoom-in-95">
          {/* Certificate Header */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-6 border-b border-slate-100 text-center sm:text-left">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-700 flex items-center justify-center shadow-lg shadow-emerald-500/10 shrink-0">
                <CheckCircle2 className="w-10 h-10 stroke-[2.5]" />
              </div>
              <div>
                <div className="flex items-center gap-2 justify-center sm:justify-start">
                  <span className="px-3 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 font-mono text-[10px] font-black uppercase tracking-wider">
                    CRYPTOGRAPHICALLY VERIFIED
                  </span>
                  <span className="text-xs font-mono text-slate-400">
                    Block #{data.blockNumber}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                  Immutable Ledger Certificate
                </h2>
                <p className="text-xs text-slate-500">
                  Transaction matches on-chain smart contract hash without tampering.
                </p>
              </div>
            </div>

            <div className="text-right">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">Verified Amount</span>
              <span className="text-2xl font-black font-mono text-emerald-800">
                ₹{data.amount} {data.currency}
              </span>
            </div>
          </div>

          {/* Detailed Verification Matrix */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">Transaction Reference</span>
              <span className="font-mono font-bold text-slate-800 select-all block">{data.transactionReference}</span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">Payment Method Category</span>
              <span className="font-bold text-slate-800 block">{data.paymentMethod} • Status: {data.status}</span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">Blockchain Network</span>
              <span className="font-bold text-slate-800 block">{data.blockchainNetwork} (Chain ID 80002)</span>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">Smart Contract Address</span>
              <span className="font-mono text-[11px] text-slate-800 truncate block select-all">
                {data.contractAddress}
              </span>
            </div>

            <div className="sm:col-span-2 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase text-slate-400 block">
                  On-Chain Transaction Hash
                </span>
                <button
                  onClick={() => copyToClipboard(data.transactionHash)}
                  className="text-[11px] text-emerald-700 hover:text-emerald-900 flex items-center gap-1 font-bold"
                >
                  {copiedHash ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedHash ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div className="font-mono text-[11px] text-slate-800 truncate bg-white p-2 rounded-xl border border-slate-200 flex items-center justify-between">
                <span className="truncate">{data.transactionHash}</span>
                <a
                  href={data.blockExplorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-700 hover:text-emerald-900 shrink-0 ml-2"
                  title="View on PolygonScan"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="sm:col-span-2 p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase text-emerald-900 font-bold block">
                  Canonical Record Hash (keccak256)
                </span>
                <span className="text-[10px] font-mono text-emerald-700 font-bold">100% MATCH</span>
              </div>
              <div className="font-mono text-[11px] text-emerald-950 bg-white p-2 rounded-xl border border-emerald-200 select-all">
                {data.recordHash}
              </div>
            </div>
          </div>

          {/* Audit Checks Checklist */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <span className="text-[10px] font-mono uppercase text-slate-400 font-bold block">
              Cryptographic Audit Proofs
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-700 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>HMAC Signature Valid</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Hash Integrity Verified</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Zero PII On Chain</span>
              </div>
            </div>
          </div>

          {/* Action Row */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <a
              href={data.blockExplorerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="py-3 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-md transition-all"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Inspect on PolygonScan Amoy</span>
            </a>

            <Link
              href="/buyer/orders"
              className="text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors"
            >
              ← Back to My Orders
            </Link>
          </div>
        </div>
      )}

      {/* Not Found / Error State */}
      {data && !data.isVerified && (
        <div className="p-8 sm:p-10 rounded-3xl bg-white border border-rose-200 shadow-xl text-center space-y-5 animate-in zoom-in-95 max-w-xl mx-auto">
          <div className="w-16 h-16 rounded-3xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto shadow-md">
            <AlertTriangle className="w-9 h-9 stroke-[2.5]" />
          </div>
          <div>
            <span className="text-[10px] font-mono uppercase bg-rose-50 text-rose-800 px-3 py-1 rounded-full font-bold border border-rose-200">
              RECORD NOT FOUND / UNVERIFIED
            </span>
            <h2 className="text-xl font-black text-slate-900 mt-2">No Matching Ledger Record</h2>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {data.errorMessage || `No verified blockchain ledger entry was found matching '${query}'.`}
            </p>
          </div>
          <button
            onClick={() => setSearched(false)}
            className="py-3 px-6 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs inline-flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Search Another Transaction</span>
          </button>
        </div>
      )}
    </div>
  );
}

export default function VerifyTransactionPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-md mx-auto py-16 flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
        </div>
      }
    >
      <VerifyTransactionContent />
    </Suspense>
  );
}

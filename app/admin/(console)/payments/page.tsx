'use client';

import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  CheckCircle2,
  RotateCcw,
  IndianRupee,
  ShieldCheck,
  Download,
} from 'lucide-react';
import { adminFetch } from '@/lib/admin/clientFetch';
import { useAdminConsole } from '@/components/admin/SuperAdminShell';
import ConfirmModal from '@/components/admin/ConfirmModal';

export default function AdminPaymentsPage() {
  const { isDark } = useAdminConsole();

  const [tab, setTab] = useState<'payments' | 'settlements' | 'refunds'>('payments');
  const [gatewayConfig, setGatewayConfig] = useState<any>({});
  const [payments, setPayments] = useState<any[]>([]);
  const [refunds, setRefunds] = useState<any[]>([]);
  const [settlements, setSettlements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    requireReason?: boolean;
    action?: (reason?: string) => Promise<void>;
  }>({ open: false, title: '', description: '', confirmLabel: 'Confirm' });
  const [busy, setBusy] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const r = await adminFetch('/api/admin/payments');
      const d = await r.json();
      if (d?.success) {
        setGatewayConfig(d.gatewayConfig || {});
        setPayments(d.payments || []);
        setRefunds(d.refunds || []);
        setSettlements(d.settlements || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const notify = (type: 'ok' | 'err', msg: string) => {
    setNotice({ type, msg });
    setTimeout(() => setNotice(null), 4500);
  };

  const exportCsv = () => {
    const lines = ['ID,OrderID,Method,Status,Amount,TransactionID,CreatedAt'];
    for (const p of payments) {
      lines.push(
        `${p.id},${p.order_id},"${p.payment_method}","${p.payment_status}",${p.amount},"${p.transaction_id || ''}","${p.created_at || ''}"`
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agrismart-payments-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const cardClass = isDark
    ? 'bg-[#0d192b] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-emerald-500" />
            <span>Razorpay Payments, COD Reconciliation &amp; Refunds</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Direct farmer settlements, COD collection verification, and gateway-verified refunds (sensitive bank details masked).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-bold inline-flex items-center gap-1.5 ${
              gatewayConfig.razorpayConfigured
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Razorpay: {gatewayConfig.mode || 'UNCONFIGURED'}</span>
          </span>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold ${
            notice.type === 'ok'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-400'
          }`}
        >
          {notice.msg}
        </div>
      )}

      <div className="inline-flex p-1 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold">
        <button
          type="button"
          onClick={() => setTab('payments')}
          className={`px-3.5 py-1.5 rounded-lg ${tab === 'payments' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'}`}
        >
          Payments ({payments.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('settlements')}
          className={`px-3.5 py-1.5 rounded-lg ${tab === 'settlements' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'}`}
        >
          Farmer Settlements ({settlements.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('refunds')}
          className={`px-3.5 py-1.5 rounded-lg ${tab === 'refunds' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'}`}
        >
          Refunds ({refunds.length})
        </button>
      </div>

      <div className={`p-5 rounded-3xl border overflow-x-auto ${cardClass}`}>
        {tab === 'payments' && (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-700/40 text-slate-400 font-mono uppercase text-[10px]">
                <th className="py-3">Payment / Order</th>
                <th className="py-3">Buyer → Farmer</th>
                <th className="py-3 text-center">Method</th>
                <th className="py-3 text-center">Amount</th>
                <th className="py-3 text-center">Status</th>
                <th className="py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">Loading payment records...</td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">No payment transactions recorded yet.</td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 font-mono">
                      <div className="font-bold">Order #{p.order_id}</div>
                      <div className="text-[10px] text-slate-400">{p.transaction_id || p.gateway_order_id || `PAY-${p.id}`}</div>
                    </td>
                    <td className="py-3">
                      {p.buyer_name || `Buyer #${p.buyer_id}`} → {p.farm_name || p.farmer_name || `Farmer #${p.farmer_id}`}
                    </td>
                    <td className="py-3 text-center font-mono">{p.payment_method}</td>
                    <td className="py-3 text-center font-mono font-bold">₹{Number(p.amount).toLocaleString('en-IN')}</td>
                    <td className="py-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                          p.payment_status === 'PAID'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : p.payment_status === 'REFUNDED'
                            ? 'bg-rose-500/15 text-rose-400'
                            : 'bg-amber-500/15 text-amber-400'
                        }`}
                      >
                        {p.payment_status}
                      </span>
                    </td>
                    <td className="py-3 text-right space-x-1.5">
                      {p.payment_method === 'COD' && p.payment_status !== 'PAID' && p.payment_status !== 'REFUNDED' && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: `Reconcile COD for Order #${p.order_id}?`,
                              description: `Marks COD payment ₹${p.amount} as PAID and updates settlement & blockchain ledger.`,
                              confirmLabel: 'Confirm COD Paid',
                              action: async () => {
                                const r = await adminFetch('/api/admin/payments', {
                                  method: 'POST',
                                  body: JSON.stringify({ action: 'collect_cod', orderId: p.order_id }),
                                });
                                const d = await r.json();
                                if (d.success) {
                                  notify('ok', `COD reconciled for Order #${p.order_id}.`);
                                  loadData();
                                } else {
                                  notify('err', d.error || 'COD reconciliation failed.');
                                }
                              },
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 font-bold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Reconcile COD
                        </button>
                      )}
                      {p.payment_status !== 'REFUNDED' && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: `Issue Refund for Order #${p.order_id}?`,
                              description: `Refund ₹${p.amount} and record blockchain REFUND_COMPLETED event.`,
                              confirmLabel: 'Process Refund',
                              requireReason: true,
                              action: async (reason) => {
                                const r = await adminFetch('/api/admin/payments', {
                                  method: 'POST',
                                  body: JSON.stringify({ action: 'refund', orderId: p.order_id, amount: p.amount, reason }),
                                });
                                const d = await r.json();
                                if (d.success) {
                                  notify('ok', `Refund processed (${d.refundReference}).`);
                                  loadData();
                                } else {
                                  notify('err', d.error || 'Refund failed.');
                                }
                              },
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-400 font-bold"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Refund
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {tab === 'settlements' && (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-700/40 text-slate-400 font-mono uppercase text-[10px]">
                <th className="py-3">Order / Farmer</th>
                <th className="py-3">Masked Bank / UPI</th>
                <th className="py-3 text-center">Net Payout</th>
                <th className="py-3 text-center">Status</th>
                <th className="py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {settlements.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">No farmer settlements yet.</td>
                </tr>
              ) : (
                settlements.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3">
                      <div className="font-bold">Order #{s.order_id}</div>
                      <div className="text-[11px] text-slate-400">{s.farm_name || s.farmer_name}</div>
                    </td>
                    <td className="py-3 font-mono text-[11px]">
                      {s.account_number_masked
                        ? `${s.bank_name || ''} ${s.account_number_masked} (${s.ifsc_code || ''})`
                        : s.upi_id || 'Account pending setup'}
                    </td>
                    <td className="py-3 text-center font-mono font-bold text-emerald-400">
                      ₹{Number(s.net_payout).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 text-center font-mono">{s.status}</td>
                    <td className="py-3 text-right">
                      {s.status !== 'SETTLED' && s.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await adminFetch('/api/admin/payments', {
                              method: 'POST',
                              body: JSON.stringify({ action: 'mark_settled', settlementId: s.id }),
                            });
                            if (r.ok) {
                              notify('ok', `Settlement #${s.id} marked SETTLED.`);
                              loadData();
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 font-bold"
                        >
                          <IndianRupee className="w-3.5 h-3.5" /> Mark Settled
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {tab === 'refunds' && (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-700/40 text-slate-400 font-mono uppercase text-[10px]">
                <th className="py-3">Reference</th>
                <th className="py-3">Order</th>
                <th className="py-3">Reason</th>
                <th className="py-3 text-center">Amount</th>
                <th className="py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {refunds.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">No refunds recorded.</td>
                </tr>
              ) : (
                refunds.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 font-mono">{r.refund_reference}</td>
                    <td className="py-3 font-mono">Order #{r.order_id}</td>
                    <td className="py-3">{r.refund_reason}</td>
                    <td className="py-3 text-center font-mono font-bold">₹{r.refund_amount}</td>
                    <td className="py-3 text-center font-mono text-emerald-400">{r.refund_status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        requireReason={confirmState.requireReason}
        loading={busy}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
        onConfirm={async (reason) => {
          if (!confirmState.action) return;
          setBusy(true);
          try {
            await confirmState.action(reason);
          } finally {
            setBusy(false);
            setConfirmState((s) => ({ ...s, open: false }));
          }
        }}
      />
    </div>
  );
}

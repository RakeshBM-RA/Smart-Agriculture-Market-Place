'use client';

import React, { useState, useEffect } from 'react';
import {
  MessageSquareWarning,
  Send,
  Plus,
  CheckCircle2,
  Bell,
  X,
} from 'lucide-react';
import { adminFetch } from '@/lib/admin/clientFetch';
import { useAdminConsole } from '@/components/admin/SuperAdminShell';

export default function AdminComplaintsPage() {
  const { isDark } = useAdminConsole();

  const [tickets, setTickets] = useState<any[]>([]);
  const [recentNotifications, setRecentNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  // Resolution state
  const [activeTicket, setActiveTicket] = useState<any | null>(null);
  const [resStatus, setResStatus] = useState('IN_PROGRESS');
  const [resNotes, setResNotes] = useState('');

  // New Ticket modal
  const [showNewTicket, setShowNewTicket] = useState(false);
  const [newTicket, setNewTicket] = useState({
    complainantName: '',
    complainantRole: 'BUYER',
    complainantPhone: '',
    orderNumber: '',
    category: 'Quality & Freshness',
    severity: 'Medium',
    title: '',
    description: '',
  });

  // Broadcast notification
  const [broadcast, setBroadcast] = useState({
    targetRole: 'ALL',
    priority: 'NORMAL',
    title: '',
    message: '',
  });
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const r = await adminFetch('/api/admin/complaints');
      const d = await r.json();
      if (d?.success) {
        setTickets(d.tickets || []);
        setRecentNotifications(d.recentNotifications || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminFetch('/api/admin/complaints', {
      method: 'POST',
      body: JSON.stringify(newTicket),
    });
    const d = await res.json();
    if (d?.success) {
      setShowNewTicket(false);
      setNewTicket({
        complainantName: '',
        complainantRole: 'BUYER',
        complainantPhone: '',
        orderNumber: '',
        category: 'Quality & Freshness',
        severity: 'Medium',
        title: '',
        description: '',
      });
      flash(`Created complaint ticket ${d.ticketCode}.`);
      loadData();
    }
  };

  const handleUpdateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket) return;
    const res = await adminFetch('/api/admin/complaints', {
      method: 'PATCH',
      body: JSON.stringify({
        id: Number(activeTicket.id),
        status: resStatus,
        resolutionNotes: resNotes,
      }),
    });
    if (res.ok) {
      setActiveTicket(null);
      flash(`Ticket ${activeTicket.ticketCode} updated to ${resStatus}.`);
      loadData();
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingBroadcast(true);
    try {
      const res = await adminFetch('/api/admin/complaints', {
        method: 'POST',
        body: JSON.stringify({ type: 'broadcast_notification', ...broadcast }),
      });
      const d = await res.json();
      if (d?.success) {
        setBroadcast({ targetRole: 'ALL', priority: 'NORMAL', title: '', message: '' });
        flash(`Broadcast sent to ${d.sentCount} registered accounts.`);
        loadData();
      }
    } finally {
      setSendingBroadcast(false);
    }
  };

  const cardClass = isDark
    ? 'bg-[#0d192b] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs';
  const inputClass = isDark
    ? 'bg-slate-950 border-slate-800 text-white'
    : 'bg-white border-slate-200 text-slate-900';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
            <MessageSquareWarning className="w-6 h-6 text-emerald-500" />
            <span>Complaints, Disputes &amp; Platform Notifications</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Real MySQL complaint resolution desk and direct platform notification broadcaster.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewTicket(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs self-start"
        >
          <Plus className="w-4 h-4" />
          <span>Log Support Ticket</span>
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Complaints List */}
        <div className={`lg:col-span-2 p-5 rounded-3xl border space-y-4 ${cardClass}`}>
          <h2 className="font-extrabold text-base">Support &amp; Dispute Queue ({tickets.length})</h2>
          {loading ? (
            <p className="text-xs text-slate-400">Loading tickets from MySQL...</p>
          ) : tickets.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No support tickets or disputes filed yet.
            </div>
          ) : (
            <div className="space-y-3">
              {tickets.map((t) => (
                <div
                  key={t.id}
                  className={`p-4 rounded-2xl border space-y-2 ${
                    isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-emerald-400">{t.ticketCode}</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-200">
                        {t.severity} • {t.category}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full ${
                        t.status === 'RESOLVED'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : t.status === 'OPEN'
                          ? 'bg-rose-500/15 text-rose-400'
                          : 'bg-amber-500/15 text-amber-400'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <div className="font-bold text-sm">{t.title}</div>
                  <p className="text-xs text-slate-400">{t.description}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
                    <span>
                      {t.complainantName} ({t.complainantRole}) {t.orderNumber ? `• ${t.orderNumber}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTicket(t);
                        setResStatus(t.status);
                        setResNotes(t.resolutionNotes || '');
                      }}
                      className="text-emerald-400 font-bold hover:underline"
                    >
                      Resolve / Update →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Broadcast Notification Desk */}
        <div className={`p-5 rounded-3xl border space-y-4 ${cardClass}`}>
          <div className="flex items-center gap-2 font-extrabold text-base">
            <Bell className="w-4 h-4 text-emerald-500" />
            <span>Send Platform Notification</span>
          </div>

          <form onSubmit={handleBroadcast} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={broadcast.targetRole}
                onChange={(e) => setBroadcast((b) => ({ ...b, targetRole: e.target.value }))}
                className={`p-2.5 rounded-xl border ${inputClass}`}
              >
                <option value="ALL">All Users</option>
                <option value="FARMER">Farmers Only</option>
                <option value="BUYER">Buyers Only</option>
              </select>
              <select
                value={broadcast.priority}
                onChange={(e) => setBroadcast((b) => ({ ...b, priority: e.target.value }))}
                className={`p-2.5 rounded-xl border ${inputClass}`}
              >
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High Priority</option>
              </select>
            </div>
            <input
              type="text"
              required
              value={broadcast.title}
              onChange={(e) => setBroadcast((b) => ({ ...b, title: e.target.value }))}
              placeholder="Notification title..."
              className={`w-full p-2.5 rounded-xl border ${inputClass}`}
            />
            <textarea
              rows={3}
              required
              value={broadcast.message}
              onChange={(e) => setBroadcast((b) => ({ ...b, message: e.target.value }))}
              placeholder="Announcement or operational notice..."
              className={`w-full p-2.5 rounded-xl border ${inputClass}`}
            />
            <button
              type="submit"
              disabled={sendingBroadcast}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sendingBroadcast ? 'Sending...' : 'Broadcast Notification'}</span>
            </button>
          </form>

          <div className="pt-3 border-t border-slate-700/40 space-y-2">
            <div className="text-[10px] font-mono uppercase text-slate-400">Recent Dispatched Notices</div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto text-[11px]">
              {recentNotifications.slice(0, 8).map((n: any) => (
                <div key={n.id} className="p-2 rounded-xl border border-slate-800/40">
                  <div className="font-bold truncate">{n.title}</div>
                  <div className="text-slate-400 truncate">{n.user_name || `User #${n.user_id}`}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Log New Ticket Modal */}
      {showNewTicket && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleCreateTicket} className="w-full max-w-md rounded-3xl bg-[#0d192b] border border-slate-700 text-white p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base">Log Support Ticket</h3>
              <button type="button" onClick={() => setShowNewTicket(false)}><X className="w-4 h-4" /></button>
            </div>
            <input
              type="text"
              required
              placeholder="Complainant Name"
              value={newTicket.complainantName}
              onChange={(e) => setNewTicket((t) => ({ ...t, complainantName: e.target.value }))}
              className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newTicket.complainantRole}
                onChange={(e) => setNewTicket((t) => ({ ...t, complainantRole: e.target.value }))}
                className="p-2.5 rounded-xl bg-slate-950 border border-slate-700"
              >
                <option value="BUYER">Buyer</option>
                <option value="FARMER">Farmer</option>
              </select>
              <select
                value={newTicket.severity}
                onChange={(e) => setNewTicket((t) => ({ ...t, severity: e.target.value }))}
                className="p-2.5 rounded-xl bg-slate-950 border border-slate-700"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <input
              type="text"
              placeholder="Order Number (optional)"
              value={newTicket.orderNumber}
              onChange={(e) => setNewTicket((t) => ({ ...t, orderNumber: e.target.value }))}
              className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700"
            />
            <input
              type="text"
              required
              placeholder="Issue summary title"
              value={newTicket.title}
              onChange={(e) => setNewTicket((t) => ({ ...t, title: e.target.value }))}
              className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700"
            />
            <textarea
              rows={3}
              required
              placeholder="Detailed description..."
              value={newTicket.description}
              onChange={(e) => setNewTicket((t) => ({ ...t, description: e.target.value }))}
              className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewTicket(false)} className="px-4 py-2 rounded-xl bg-slate-800 font-bold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black">Save Ticket</button>
            </div>
          </form>
        </div>
      )}

      {/* Update Resolution Modal */}
      {activeTicket && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleUpdateTicket} className="w-full max-w-md rounded-3xl bg-[#0d192b] border border-slate-700 text-white p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base">Resolve {activeTicket.ticketCode}</h3>
              <button type="button" onClick={() => setActiveTicket(null)}><X className="w-4 h-4" /></button>
            </div>
            <select
              value={resStatus}
              onChange={(e) => setResStatus(e.target.value)}
              className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700"
            >
              <option value="OPEN">OPEN</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="DISMISSED">DISMISSED</option>
            </select>
            <textarea
              rows={3}
              value={resNotes}
              onChange={(e) => setResNotes(e.target.value)}
              placeholder="Resolution & audit notes..."
              className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setActiveTicket(null)} className="px-4 py-2 rounded-xl bg-slate-800 font-bold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black">Update Ticket</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

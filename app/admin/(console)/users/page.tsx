'use client';

import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  UserPlus,
  Ban,
  RotateCcw,
  KeyRound,
  X,
} from 'lucide-react';
import { adminFetch } from '@/lib/admin/clientFetch';
import { useAdminConsole } from '@/components/admin/SuperAdminShell';
import ConfirmModal from '@/components/admin/ConfirmModal';

interface ManagedUser {
  id: string;
  name: string;
  role: 'FARMER' | 'BUYER' | 'ADMIN';
  phone: string;
  email: string;
  location: string;
  farmOrCompany?: string;
  isVerified: boolean;
  status: 'ACTIVE' | 'SUSPENDED' | 'LOCKED';
  suspensionReason?: string | null;
  twoFactorEnabled?: boolean;
  ordersPlaced?: number;
  productsListed?: number;
  lastLoginAt?: string | null;
  joinedDate: string;
}

export default function AdminUsersPage() {
  const { admin, isDark } = useAdminConsole();

  const [usersList, setUsersList] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'FARMER' | 'BUYER' | 'ADMIN'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Create user/admin modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'admin' | 'farmer' | 'buyer'>('admin');
  const [creating, setCreating] = useState(false);

  // Confirmation modal
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    requireReason?: boolean;
    danger?: boolean;
    action?: (reason?: string) => Promise<void>;
  }>({ open: false, title: '', description: '', confirmLabel: 'Confirm' });
  const [actionLoading, setActionLoading] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const r = await adminFetch('/api/admin/users');
      const d = await r.json();
      if (Array.isArray(d?.users)) setUsersList(d.users);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const showToast = (type: 'ok' | 'err', msg: string) => {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback(null), 4000);
  };

  const filtered = usersList.filter((u) => {
    const matchRole = roleFilter === 'ALL' || u.role === roleFilter;
    const matchStatus = statusFilter === 'ALL' || u.status === statusFilter;
    const q = searchQuery.toLowerCase();
    const matchSearch =
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.phone.includes(q) ||
      u.location.toLowerCase().includes(q);
    return matchRole && matchStatus && matchSearch;
  });

  const handleToggleVerify = async (u: ManagedUser) => {
    const nextVal = !u.isVerified;
    const res = await adminFetch('/api/admin/users', {
      method: 'PATCH',
      body: JSON.stringify({ userId: Number(u.id), isVerified: nextVal }),
    });
    const d = await res.json();
    if (res.ok && d.success) {
      showToast('ok', `${u.name} verification updated to ${nextVal ? 'VERIFIED' : 'UNVERIFIED'}.`);
      loadUsers();
    } else {
      showToast('err', d.error || 'Failed to update verification.');
    }
  };

  const requestStatusChange = (u: ManagedUser) => {
    const nextStatus = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    setConfirmState({
      open: true,
      title: nextStatus === 'SUSPENDED' ? `Suspend ${u.name}?` : `Reactivate ${u.name}?`,
      description:
        nextStatus === 'SUSPENDED'
          ? `Suspending ${u.email} immediately blocks sign-in and revokes active admin sessions.`
          : `Reactivating ${u.email} restores marketplace access.`,
      confirmLabel: nextStatus === 'SUSPENDED' ? 'Suspend Account' : 'Reactivate Account',
      requireReason: nextStatus === 'SUSPENDED',
      danger: nextStatus === 'SUSPENDED',
      action: async (reason) => {
        const res = await adminFetch('/api/admin/users', {
          method: 'PATCH',
          body: JSON.stringify({ userId: Number(u.id), accountStatus: nextStatus, reason }),
        });
        const d = await res.json();
        if (res.ok && d.success) {
          showToast('ok', `${u.name} account status set to ${nextStatus}.`);
          await loadUsers();
        } else {
          showToast('err', d.error || 'Status update failed.');
        }
      },
    });
  };

  const requestRoleChange = (u: ManagedUser, nextRole: 'farmer' | 'buyer' | 'admin') => {
    if (u.role.toLowerCase() === nextRole) return;
    setConfirmState({
      open: true,
      title: `Change role for ${u.name}?`,
      description: `Update ${u.email} from ${u.role} to ${nextRole.toUpperCase()}. Promoting to ADMIN grants full Super Admin Console access.`,
      confirmLabel: `Set Role to ${nextRole.toUpperCase()}`,
      danger: nextRole === 'admin' || u.role === 'ADMIN',
      action: async () => {
        const res = await adminFetch('/api/admin/users', {
          method: 'PATCH',
          body: JSON.stringify({ userId: Number(u.id), role: nextRole }),
        });
        const d = await res.json();
        if (res.ok && d.success) {
          showToast('ok', `${u.name} role updated to ${nextRole.toUpperCase()}.`);
          await loadUsers();
        } else {
          showToast('err', d.error || 'Role update failed.');
        }
      },
    });
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await adminFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          phone: newPhone,
          password: newPassword,
          role: newRole,
        }),
      });
      const d = await res.json();
      if (res.ok && d.success) {
        setShowCreateModal(false);
        setNewName('');
        setNewEmail('');
        setNewPhone('');
        setNewPassword('');
        showToast('ok', `Created ${newRole.toUpperCase()} account cleanly.`);
        loadUsers();
      } else {
        showToast('err', d.error || 'Failed to create account.');
      }
    } finally {
      setCreating(false);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
            <Users className="w-6 h-6 text-emerald-500" />
            <span>Farmers, Buyers &amp; Administrator Governance</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Verify farmer accounts, manage suspensions, inspect last logins, and provision administrators.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow-sm transition-colors self-start"
        >
          <UserPlus className="w-4 h-4" />
          <span>Create Admin / User</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-400'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, email, phone, or location..."
            className={`w-full pl-10 pr-3 py-2.5 rounded-xl border text-xs sm:text-sm focus:outline-none focus:border-emerald-500 ${inputClass}`}
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as any)}
          className={`p-2.5 rounded-xl border text-xs sm:text-sm font-medium focus:outline-none focus:border-emerald-500 ${inputClass}`}
        >
          <option value="ALL">All Roles ({usersList.length})</option>
          <option value="FARMER">Farmers Only</option>
          <option value="BUYER">Buyers Only</option>
          <option value="ADMIN">Administrators Only</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className={`p-2.5 rounded-xl border text-xs sm:text-sm font-medium focus:outline-none focus:border-emerald-500 ${inputClass}`}
        >
          <option value="ALL">All Account Statuses</option>
          <option value="ACTIVE">Active Only</option>
          <option value="SUSPENDED">Suspended Only</option>
        </select>
      </div>

      {/* Users Table */}
      <div className={`p-5 rounded-3xl border overflow-x-auto ${cardClass}`}>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-700/40 text-slate-400 font-mono uppercase text-[10px]">
              <th className="py-3 pr-3">User &amp; Contact</th>
              <th className="py-3 pr-3">Role</th>
              <th className="py-3 pr-3">Location / Activity</th>
              <th className="py-3 pr-3 text-center">Verification</th>
              <th className="py-3 pr-3 text-center">Account Status</th>
              <th className="py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/40">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  Loading users from MySQL...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400">
                  No users match the current filter.
                </td>
              </tr>
            ) : (
              filtered.map((u) => {
                const isSelf = Number(u.id) === admin.id;
                return (
                  <tr key={u.id} className="hover:bg-emerald-500/5 transition-colors">
                    <td className="py-3.5 pr-3">
                      <div className="font-bold text-sm flex items-center gap-1.5">
                        <span>{u.name}</span>
                        {u.twoFactorEnabled && (
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 inline-flex items-center gap-1">
                            <KeyRound className="w-2.5 h-2.5" /> 2FA
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {u.email} {u.phone ? `• ${u.phone}` : ''}
                      </div>
                    </td>

                    <td className="py-3.5 pr-3">
                      <select
                        value={u.role.toLowerCase()}
                        disabled={isSelf}
                        onChange={(e) => requestRoleChange(u, e.target.value as any)}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-bold ${inputClass} disabled:opacity-60`}
                      >
                        <option value="farmer">FARMER</option>
                        <option value="buyer">BUYER</option>
                        <option value="admin">ADMIN</option>
                      </select>
                    </td>

                    <td className="py-3.5 pr-3">
                      <div>{u.location}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        Orders: {u.ordersPlaced || 0} • Listings: {u.productsListed || 0}
                      </div>
                    </td>

                    <td className="py-3.5 pr-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleVerify(u)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                          u.isVerified
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                        }`}
                      >
                        {u.isVerified ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        <span>{u.isVerified ? 'Verified' : 'Unverified'}</span>
                      </button>
                    </td>

                    <td className="py-3.5 pr-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold ${
                          u.status === 'ACTIVE'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-rose-500/15 text-rose-400'
                        }`}
                      >
                        {u.status}
                      </span>
                      {u.suspensionReason && (
                        <div className="text-[10px] text-rose-400 mt-0.5 max-w-[160px] mx-auto truncate">
                          {u.suspensionReason}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 text-right">
                      {!isSelf ? (
                        <button
                          type="button"
                          onClick={() => requestStatusChange(u)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                            u.status === 'ACTIVE'
                              ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border-rose-500/30'
                              : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                          }`}
                        >
                          {u.status === 'ACTIVE' ? (
                            <>
                              <Ban className="w-3.5 h-3.5" /> Suspend
                            </>
                          ) : (
                            <>
                              <RotateCcw className="w-3.5 h-3.5" /> Reactivate
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-[10px] font-mono text-emerald-400">Current Session</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Create User / Admin Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateUser}
            className="w-full max-w-md rounded-3xl bg-[#0d192b] border border-slate-700 text-white p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-black text-lg flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <span>Create New Account</span>
              </h3>
              <button type="button" onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-300 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Mobile Phone (Optional)</label>
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Account Role</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="admin">Super Administrator</option>
                  <option value="farmer">Farmer / Producer</option>
                  <option value="buyer">Buyer / Consumer</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Password (min 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create Account'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        requireReason={confirmState.requireReason}
        danger={confirmState.danger}
        loading={actionLoading}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
        onConfirm={async (reason) => {
          if (!confirmState.action) return;
          setActionLoading(true);
          try {
            await confirmState.action(reason);
          } finally {
            setActionLoading(false);
            setConfirmState((s) => ({ ...s, open: false }));
          }
        }}
      />
    </div>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  KeyRound,
  Lock,
  Globe,
  LogOut,
  Copy,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { adminFetch } from '@/lib/admin/clientFetch';
import { useAdminConsole } from '@/components/admin/SuperAdminShell';
import ConfirmModal from '@/components/admin/ConfirmModal';

export default function AdminSecurityPage() {
  const { isDark } = useAdminConsole();

  const [data, setData] = useState<any>({
    currentAdmin: null,
    clientIp: '127.0.0.1',
    policy: {
      ipAllowlistEnabled: false,
      allowedIps: [],
      require2faForAdmin: false,
      sessionTimeoutMinutes: 240,
      maxLoginAttempts: 5,
      lockoutMinutes: 15,
    },
    sessions: [],
    loginAttempts: [],
    auditLogs: [],
  });
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // 2FA setup
  const [setupSecret, setSetupSecret] = useState('');
  const [setupUri, setSetupUri] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [disablePass, setDisablePass] = useState('');

  // IP allowlist text
  const [allowedIpsText, setAllowedIpsText] = useState('');

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    action?: () => Promise<void>;
  }>({ open: false, title: '', description: '', confirmLabel: 'Confirm' });
  const [busy, setBusy] = useState(false);

  const loadSecurity = async () => {
    setLoading(true);
    try {
      const r = await adminFetch('/api/admin/security');
      const d = await r.json();
      if (d?.success) {
        setData(d);
        setAllowedIpsText((d.policy?.allowedIps || []).join(', '));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSecurity();
  }, []);

  const flash = (type: 'ok' | 'err', msg: string) => {
    setNotice({ type, msg });
    setTimeout(() => setNotice(null), 5000);
  };

  const handleInit2FA = async () => {
    const r = await adminFetch('/api/admin/security', {
      method: 'POST',
      body: JSON.stringify({ action: 'init_2fa' }),
    });
    const d = await r.json();
    if (d?.success) {
      setSetupSecret(d.secret);
      setSetupUri(d.otpauthUri);
      flash('ok', 'Generated TOTP secret. Add it to Google Authenticator / Authy and enter the 6-digit code below.');
    }
  };

  const handleEnable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await adminFetch('/api/admin/security', {
      method: 'POST',
      body: JSON.stringify({ action: 'enable_2fa', code: verifyCode }),
    });
    const d = await r.json();
    if (d?.success) {
      setBackupCodes(d.backupCodes || []);
      setSetupSecret('');
      setSetupUri('');
      setVerifyCode('');
      flash('ok', 'Two-factor authentication is now ENABLED on your Super Admin account.');
      loadSecurity();
    } else {
      flash('err', d.error || '2FA verification failed.');
    }
  };

  const handleDisable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await adminFetch('/api/admin/security', {
      method: 'POST',
      body: JSON.stringify({ action: 'disable_2fa', password: disablePass }),
    });
    const d = await r.json();
    if (d?.success) {
      setDisablePass('');
      setBackupCodes([]);
      flash('ok', 'Two-factor authentication disabled.');
      loadSecurity();
    } else {
      flash('err', d.error || 'Could not disable 2FA.');
    }
  };

  const handleSavePolicy = async () => {
    const parsedIps = allowedIpsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const r = await adminFetch('/api/admin/security', {
      method: 'POST',
      body: JSON.stringify({
        action: 'update_policy',
        policy: { ...data.policy, allowedIps: parsedIps },
      }),
    });
    const d = await r.json();
    if (d?.success) {
      flash('ok', 'Security policy (IP allowlist, session timeout, rate limits) updated.');
      loadSecurity();
    } else {
      flash('err', d.error || 'Failed to update security policy.');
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
      <div>
        <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-emerald-500" />
          <span>Security Centre, 2FA, Active Sessions &amp; Audit Logs</span>
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          TOTP two-factor authentication, session management, login rate-limit telemetry, optional IP allowlisting, and immutable audit trail.
        </p>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-400'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{notice.msg}</span>
        </div>
      )}

      {/* 2FA & Security Policy */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Two-Factor Authentication */}
        <div className={`p-6 rounded-3xl border space-y-4 ${cardClass}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-black text-base">
              <KeyRound className="w-5 h-5 text-emerald-500" />
              <span>Two-Factor Authentication (TOTP)</span>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                data.currentAdmin?.twoFactorEnabled
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-amber-500/15 text-amber-400'
              }`}
            >
              {data.currentAdmin?.twoFactorEnabled ? 'ENABLED' : 'NOT ENABLED'}
            </span>
          </div>

          {!data.currentAdmin?.twoFactorEnabled ? (
            <div className="space-y-3 text-xs">
              <p className="text-slate-400">
                Protect your Super Admin account with RFC 6238 6-digit authenticator codes (Google Authenticator / Authy / Microsoft Authenticator).
              </p>
              {!setupSecret ? (
                <button
                  type="button"
                  onClick={handleInit2FA}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
                >
                  Generate 2FA Secret Key
                </button>
              ) : (
                <form onSubmit={handleEnable2FA} className="space-y-3 p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5">
                  <div>
                    <div className="text-[10px] font-mono uppercase text-slate-400">Manual Secret Key (Base32)</div>
                    <div className="flex items-center gap-2 mt-1">
                      <code className="font-mono font-bold text-emerald-400 text-xs break-all">{setupSecret}</code>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard.writeText(setupSecret)}
                        className="p-1.5 rounded-lg bg-slate-800 text-white"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 mt-1 break-all">{setupUri}</div>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      placeholder="Enter 6-digit code"
                      className={`flex-1 p-2.5 rounded-xl border font-mono ${inputClass}`}
                    />
                    <button type="submit" className="px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black">
                      Verify &amp; Enable
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={handleDisable2FA} className="space-y-3 text-xs">
              <p className="text-emerald-400 font-semibold">
                2FA is active on {data.currentAdmin.email}. All logins require your authenticator code or backup code.
              </p>
              <div className="flex gap-2">
                <input
                  type="password"
                  required
                  value={disablePass}
                  onChange={(e) => setDisablePass(e.target.value)}
                  placeholder="Current password to disable 2FA"
                  className={`flex-1 p-2.5 rounded-xl border ${inputClass}`}
                />
                <button type="submit" className="px-4 py-2.5 rounded-xl bg-rose-600 text-white font-bold">
                  Disable 2FA
                </button>
              </div>
            </form>
          )}

          {backupCodes.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/40 text-xs space-y-2">
              <div className="font-bold text-amber-300">Save These One-Time Recovery Backup Codes Now:</div>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                {backupCodes.map((c) => (
                  <div key={c} className="px-2 py-1 rounded bg-slate-950 text-emerald-300">{c}</div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* IP Allowlist & Session/Rate Policy */}
        <div className={`p-6 rounded-3xl border space-y-4 ${cardClass}`}>
          <div className="flex items-center gap-2 font-black text-base">
            <Globe className="w-5 h-5 text-emerald-500" />
            <span>IP Allowlist &amp; Rate-Limit Policy</span>
          </div>
          <div className="text-[11px] font-mono text-emerald-400">
            Your Current Client IP: {data.clientIp}
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-700/40 cursor-pointer">
              <span className="font-bold">Enable IP Allowlisting for Admin Console</span>
              <input
                type="checkbox"
                checked={Boolean(data.policy?.ipAllowlistEnabled)}
                onChange={(e) =>
                  setData((d: any) => ({ ...d, policy: { ...d.policy, ipAllowlistEnabled: e.target.checked } }))
                }
                className="w-4 h-4 accent-emerald-500"
              />
            </label>
            <div>
              <label className="block font-bold text-slate-400 mb-1">Allowed IPs (comma-separated)</label>
              <input
                type="text"
                value={allowedIpsText}
                onChange={(e) => setAllowedIpsText(e.target.value)}
                placeholder="127.0.0.1, 203.0.113.10"
                className={`w-full p-2.5 rounded-xl border font-mono ${inputClass}`}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">Session TTL (min)</label>
                <input
                  type="number"
                  min={15}
                  max={1440}
                  value={data.policy?.sessionTimeoutMinutes || 240}
                  onChange={(e) =>
                    setData((d: any) => ({ ...d, policy: { ...d.policy, sessionTimeoutMinutes: Number(e.target.value) } }))
                  }
                  className={`w-full p-2 rounded-xl border font-mono ${inputClass}`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">Max Login Fails</label>
                <input
                  type="number"
                  min={3}
                  max={20}
                  value={data.policy?.maxLoginAttempts || 5}
                  onChange={(e) =>
                    setData((d: any) => ({ ...d, policy: { ...d.policy, maxLoginAttempts: Number(e.target.value) } }))
                  }
                  className={`w-full p-2 rounded-xl border font-mono ${inputClass}`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">Lockout (min)</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={data.policy?.lockoutMinutes || 15}
                  onChange={(e) =>
                    setData((d: any) => ({ ...d, policy: { ...d.policy, lockoutMinutes: Number(e.target.value) } }))
                  }
                  className={`w-full p-2 rounded-xl border font-mono ${inputClass}`}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={handleSavePolicy}
              className="px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
            >
              Save Security Policy
            </button>
          </div>
        </div>
      </div>

      {/* Active Sessions */}
      <div className={`p-5 rounded-3xl border overflow-x-auto space-y-3 ${cardClass}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-black text-sm">
            <Lock className="w-4 h-4 text-emerald-500" />
            <span>Admin Sessions</span>
          </div>
          <button
            type="button"
            onClick={() =>
              setConfirmState({
                open: true,
                title: 'Revoke all other admin sessions?',
                description: 'Forces immediate sign-out on every other browser/device holding an admin session.',
                confirmLabel: 'Revoke Other Sessions',
                action: async () => {
                  const r = await adminFetch('/api/admin/security', {
                    method: 'POST',
                    body: JSON.stringify({ action: 'revoke_other_sessions' }),
                  });
                  const d = await r.json();
                  flash('ok', `Revoked ${d.revokedCount || 0} other sessions.`);
                  loadSecurity();
                },
              })
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-400 text-xs font-bold"
          >
            <LogOut className="w-3.5 h-3.5" /> Revoke Other Sessions
          </button>
        </div>

        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-700/40 text-slate-400 font-mono uppercase text-[10px]">
              <th className="py-2">Admin</th>
              <th className="py-2">IP / Agent</th>
              <th className="py-2">2FA</th>
              <th className="py-2">Status</th>
              <th className="py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/40 font-mono text-[11px]">
            {(data.sessions || []).slice(0, 15).map((s: any) => (
              <tr key={s.id}>
                <td className="py-2.5 font-sans">
                  <div className="font-bold">{s.admin_email}</div>
                  <div className="text-[10px] text-slate-400">{s.isCurrent ? 'Current Session' : `ID ${s.session_token_id.slice(0, 10)}...`}</div>
                </td>
                <td className="py-2.5">
                  <div>{s.ip_address}</div>
                  <div className="text-[10px] text-slate-400 truncate max-w-[200px]">{s.user_agent}</div>
                </td>
                <td className="py-2.5">{s.is_2fa_verified === 1 ? 'VERIFIED' : 'PASSWORD'}</td>
                <td className="py-2.5">
                  <span className={s.isActive ? 'text-emerald-400 font-bold' : 'text-slate-500'}>
                    {s.isActive ? 'ACTIVE' : 'REVOKED / EXPIRED'}
                  </span>
                </td>
                <td className="py-2.5 text-right">
                  {s.isActive && !s.isCurrent && (
                    <button
                      type="button"
                      onClick={async () => {
                        await adminFetch('/api/admin/security', {
                          method: 'POST',
                          body: JSON.stringify({ action: 'revoke_session', sessionTokenId: s.session_token_id }),
                        });
                        loadSecurity();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-400 font-sans font-bold text-[10px]"
                    >
                      Revoke
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Audit Logs & Login History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className={`p-5 rounded-3xl border space-y-3 ${cardClass}`}>
          <h2 className="font-black text-sm">Admin Activity Audit Trail (Latest 80)</h2>
          <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
            {(data.auditLogs || []).map((a: any) => (
              <div key={a.id} className="p-2.5 rounded-xl border border-slate-800/40">
                <div className="flex justify-between font-mono text-[11px]">
                  <span className="font-bold text-emerald-400">{a.action}</span>
                  <span className="text-slate-400">{a.created_at ? new Date(a.created_at).toLocaleString('en-IN') : ''}</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {a.admin_email} • {a.target_type || 'system'} {a.target_id ? `#${a.target_id}` : ''} • IP {a.ip_address}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className={`p-5 rounded-3xl border space-y-3 ${cardClass}`}>
          <h2 className="font-black text-sm">Admin Login History &amp; Rate-Limit Events</h2>
          <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
            {loading ? (
              <p className="text-slate-400">Loading...</p>
            ) : (data.loginAttempts || []).map((l: any) => (
              <div key={l.id} className="p-2.5 rounded-xl border border-slate-800/40 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono font-bold truncate">{l.identifier}</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    IP {l.ip_address} • {l.failure_reason || 'Authenticated cleanly'}
                  </div>
                </div>
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                  l.success === 1 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
                }`}>
                  {l.success === 1 ? 'SUCCESS' : 'DENIED'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        loading={busy}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
        onConfirm={async () => {
          if (!confirmState.action) return;
          setBusy(true);
          try {
            await confirmState.action();
          } finally {
            setBusy(false);
            setConfirmState((s) => ({ ...s, open: false }));
          }
        }}
      />
    </div>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import { Megaphone, Plus, Trash2, Save, CheckCircle2 } from 'lucide-react';
import { adminFetch } from '@/lib/admin/clientFetch';
import { useAdminConsole } from '@/components/admin/SuperAdminShell';

export default function AdminContentPage() {
  const { isDark } = useAdminConsole();

  const [content, setContent] = useState<any>({
    heroBadge: '',
    heroTitle: '',
    heroSubtitle: '',
    announcementEnabled: false,
    announcementText: '',
    banners: [],
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    adminFetch('/api/admin/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && d.settings?.homepage_content) {
          setContent(d.settings.homepage_content);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await adminFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ homepage_content: content }),
      });
      if (res.ok) {
        setNotice('Homepage banners, hero copy, and platform announcements saved.');
        setTimeout(() => setNotice(null), 4000);
      }
    } finally {
      setSaving(false);
    }
  };

  const addBanner = () => {
    setContent((c: any) => ({
      ...c,
      banners: [
        ...(Array.isArray(c.banners) ? c.banners : []),
        {
          id: `banner-${Date.now()}`,
          title: 'New Marketplace Highlight',
          subtitle: 'Describe offer or farm announcement...',
          active: true,
          tone: 'emerald',
        },
      ],
    }));
  };

  const cardClass = isDark
    ? 'bg-[#0d192b] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs';
  const inputClass = isDark
    ? 'bg-slate-950 border-slate-800 text-white'
    : 'bg-slate-50 border-slate-200 text-slate-900';

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
            <Megaphone className="w-6 h-6 text-emerald-500" />
            <span>Homepage Banners, Announcements &amp; CMS</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Manage storefront announcements, hero headlines, and promotional banners stored in MySQL.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving || loading}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs self-start disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Publish Content'}</span>
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}

      {/* Announcement Strip */}
      <div className={`p-6 rounded-3xl border space-y-4 ${cardClass}`}>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-extrabold text-sm">Site-Wide Announcement Ribbon</h2>
            <p className="text-xs text-slate-400">Displays a highlighted notice banner across buyer &amp; farmer portals.</p>
          </div>
          <input
            type="checkbox"
            checked={Boolean(content.announcementEnabled)}
            onChange={(e) => setContent((c: any) => ({ ...c, announcementEnabled: e.target.checked }))}
            className="w-5 h-5 accent-emerald-500"
          />
        </div>
        <input
          type="text"
          value={content.announcementText || ''}
          onChange={(e) => setContent((c: any) => ({ ...c, announcementText: e.target.value }))}
          placeholder="e.g. Fresh Monsoon Harvest Festival — Direct APMC matched rates live today!"
          className={`w-full p-3 rounded-xl border text-xs ${inputClass}`}
        />
      </div>

      {/* Hero Section Content */}
      <div className={`p-6 rounded-3xl border space-y-4 ${cardClass}`}>
        <h2 className="font-extrabold text-sm">Buyer Storefront Hero Copy</h2>
        <div className="grid grid-cols-1 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-400 mb-1">Hero Badge</label>
            <input
              type="text"
              value={content.heroBadge || ''}
              onChange={(e) => setContent((c: any) => ({ ...c, heroBadge: e.target.value }))}
              className={`w-full p-2.5 rounded-xl border ${inputClass}`}
            />
          </div>
          <div>
            <label className="block font-bold text-slate-400 mb-1">Hero Title</label>
            <input
              type="text"
              value={content.heroTitle || ''}
              onChange={(e) => setContent((c: any) => ({ ...c, heroTitle: e.target.value }))}
              className={`w-full p-2.5 rounded-xl border ${inputClass}`}
            />
          </div>
          <div>
            <label className="block font-bold text-slate-400 mb-1">Hero Subtitle</label>
            <textarea
              rows={2}
              value={content.heroSubtitle || ''}
              onChange={(e) => setContent((c: any) => ({ ...c, heroSubtitle: e.target.value }))}
              className={`w-full p-2.5 rounded-xl border ${inputClass}`}
            />
          </div>
        </div>
      </div>

      {/* Banners Manager */}
      <div className={`p-6 rounded-3xl border space-y-4 ${cardClass}`}>
        <div className="flex items-center justify-between">
          <h2 className="font-extrabold text-sm">Marketplace Highlight Banners</h2>
          <button
            type="button"
            onClick={addBanner}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-400 text-xs font-bold"
          >
            <Plus className="w-3.5 h-3.5" /> Add Banner
          </button>
        </div>

        <div className="space-y-3">
          {(content.banners || []).map((b: any, idx: number) => (
            <div key={b.id || idx} className="p-4 rounded-2xl border border-slate-800/40 grid grid-cols-1 sm:grid-cols-4 gap-3 items-center text-xs">
              <input
                type="text"
                value={b.title || ''}
                onChange={(e) => {
                  const next = [...content.banners];
                  next[idx] = { ...next[idx], title: e.target.value };
                  setContent((c: any) => ({ ...c, banners: next }));
                }}
                placeholder="Banner title"
                className={`p-2 rounded-xl border ${inputClass}`}
              />
              <input
                type="text"
                value={b.subtitle || ''}
                onChange={(e) => {
                  const next = [...content.banners];
                  next[idx] = { ...next[idx], subtitle: e.target.value };
                  setContent((c: any) => ({ ...c, banners: next }));
                }}
                placeholder="Banner subtitle"
                className={`sm:col-span-2 p-2 rounded-xl border ${inputClass}`}
              />
              <div className="flex items-center justify-end gap-3">
                <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(b.active)}
                    onChange={(e) => {
                      const next = [...content.banners];
                      next[idx] = { ...next[idx], active: e.target.checked };
                      setContent((c: any) => ({ ...c, banners: next }));
                    }}
                    className="accent-emerald-500"
                  />
                  <span>Active</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const next = content.banners.filter((_: any, i: number) => i !== idx);
                    setContent((c: any) => ({ ...c, banners: next }));
                  }}
                  className="p-1.5 rounded-lg bg-rose-500/15 text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </form>
  );
}

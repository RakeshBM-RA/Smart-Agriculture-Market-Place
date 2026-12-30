'use client';

import React, { useState, useEffect } from 'react';
import {
  Package,
  CheckCircle2,
  XCircle,
  Trash2,
  Search,
  Plus,
  Sprout,
} from 'lucide-react';
import { adminFetch } from '@/lib/admin/clientFetch';
import { useAdminConsole } from '@/components/admin/SuperAdminShell';
import ConfirmModal from '@/components/admin/ConfirmModal';

export default function AdminProductsPage() {
  const { isDark } = useAdminConsole();

  const [tab, setTab] = useState<'listings' | 'catalog'>('listings');
  const [products, setProducts] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [categoryFilter, setCategoryFilter] = useState('All');
  const [approvalFilter, setApprovalFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Add commodity form
  const [newCropName, setNewCropName] = useState('');
  const [newCropCategory, setNewCropCategory] = useState('Vegetables');
  const [newCropUnit, setNewCropUnit] = useState('kg');

  const [confirmModal, setConfirmModal] = useState<{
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
      const r = await adminFetch('/api/admin/products');
      const d = await r.json();
      if (d?.success) {
        setProducts(d.products || []);
        setCatalog(d.commoditiesCatalog || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleModerate = async (productId: string, approvalStatus: 'APPROVED' | 'REJECTED', reason?: string) => {
    const res = await adminFetch('/api/admin/products', {
      method: 'PATCH',
      body: JSON.stringify({ productId: Number(productId), approvalStatus, reason }),
    });
    const d = await res.json();
    if (d?.success) {
      notify(`Product #${productId} updated to ${approvalStatus}.`);
      loadData();
    }
  };

  const handleToggleStockAvail = async (p: any) => {
    const res = await adminFetch('/api/admin/products', {
      method: 'PATCH',
      body: JSON.stringify({ productId: Number(p.id), isAvailable: !p.isAvailable }),
    });
    const d = await res.json();
    if (d?.success) {
      notify(`${p.name} marked as ${!p.isAvailable ? 'Available' : 'Paused'}.`);
      loadData();
    }
  };

  const handleAddCommodity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCropName.trim()) return;
    const res = await adminFetch('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        name: newCropName.trim(),
        category: newCropCategory,
        defaultUnit: newCropUnit,
      }),
    });
    const d = await res.json();
    if (d?.success) {
      setNewCropName('');
      notify(`Added "${newCropName}" to official commodities catalog.`);
      loadData();
    }
  };

  const handleToggleCatalogItem = async (c: any) => {
    const res = await adminFetch('/api/admin/products', {
      method: 'PATCH',
      body: JSON.stringify({ catalogId: c.id, isActive: c.is_active !== 1 }),
    });
    if (res.ok) loadData();
  };

  const filteredProducts = products.filter((p) => {
    const catOk = categoryFilter === 'All' || p.category === categoryFilter;
    const appOk = approvalFilter === 'ALL' || p.approvalStatus === approvalFilter;
    const q = searchQuery.toLowerCase();
    const qOk = !q || p.name.toLowerCase().includes(q) || p.farmerName.toLowerCase().includes(q);
    return catOk && appOk && qOk;
  });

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
            <Package className="w-6 h-6 text-emerald-500" />
            <span>Product Moderation, Inventory &amp; Commodity Catalog</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Approve farmer listings, pause policy-violating items, and maintain the 90+ Indian commodity catalog.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('listings')}
            className={`px-3.5 py-1.5 rounded-lg transition-colors ${
              tab === 'listings' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            Farmer Listings ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('catalog')}
            className={`px-3.5 py-1.5 rounded-lg transition-colors ${
              tab === 'catalog' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
            }`}
          >
            Commodity Catalog ({catalog.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-semibold">
          {feedback}
        </div>
      )}

      {tab === 'listings' ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search crop name or farmer..."
                className={`w-full pl-10 pr-3 py-2.5 rounded-xl border text-xs ${inputClass}`}
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className={`p-2.5 rounded-xl border text-xs ${inputClass}`}
            >
              <option value="All">All Categories</option>
              <option value="Vegetables">Vegetables</option>
              <option value="Fruits">Fruits</option>
              <option value="Grains">Grains</option>
              <option value="Pulses">Pulses</option>
              <option value="Spices">Spices</option>
              <option value="Other">Other</option>
            </select>
            <select
              value={approvalFilter}
              onChange={(e) => setApprovalFilter(e.target.value)}
              className={`p-2.5 rounded-xl border text-xs ${inputClass}`}
            >
              <option value="ALL">All Approvals</option>
              <option value="APPROVED">Approved</option>
              <option value="PENDING">Pending Review</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>

          <div className={`p-5 rounded-3xl border overflow-x-auto ${cardClass}`}>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-700/40 text-slate-400 font-mono uppercase text-[10px]">
                  <th className="py-3">Product</th>
                  <th className="py-3">Farmer</th>
                  <th className="py-3 text-center">Price / Stock</th>
                  <th className="py-3 text-center">Approval</th>
                  <th className="py-3 text-center">Visibility</th>
                  <th className="py-3 text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/40">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Loading MySQL products...
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-emerald-500/5">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-slate-800 overflow-hidden shrink-0">
                            {p.images?.[0] ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={p.images[0]} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-500">
                                IMG
                              </div>
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-sm">{p.name}</div>
                            <div className="text-[11px] text-emerald-400 font-mono">
                              {p.category} • Grade {p.qualityGrade} {p.isOrganic ? '• Organic' : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 pr-3">
                        <div className="font-semibold">{p.farmerName}</div>
                        <div className="text-[11px] text-slate-400">{p.farmLocation}</div>
                      </td>

                      <td className="py-3 pr-3 text-center font-mono">
                        <div className="font-bold">₹{p.price}/{p.unit}</div>
                        <div className="text-[10px] text-slate-400">
                          {p.availableQty} {p.unit}
                        </div>
                      </td>

                      <td className="py-3 pr-3 text-center">
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                            p.approvalStatus === 'APPROVED'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : p.approvalStatus === 'REJECTED'
                              ? 'bg-rose-500/15 text-rose-400'
                              : 'bg-amber-500/15 text-amber-400'
                          }`}
                        >
                          {p.approvalStatus}
                        </span>
                      </td>

                      <td className="py-3 pr-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleStockAvail(p)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                            p.isAvailable
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {p.isAvailable ? 'LIVE' : 'PAUSED'}
                        </button>
                      </td>

                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {p.approvalStatus !== 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() => handleModerate(p.id, 'APPROVED')}
                              className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25"
                              title="Approve listing"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                          {p.approvalStatus !== 'REJECTED' && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmModal({
                                  open: true,
                                  title: `Reject "${p.name}"?`,
                                  description: 'Rejected listings are hidden from buyers until approved again.',
                                  confirmLabel: 'Reject Listing',
                                  requireReason: true,
                                  action: async (reason) => {
                                    await handleModerate(p.id, 'REJECTED', reason);
                                  },
                                })
                              }
                              className="p-1.5 rounded-lg bg-amber-500/15 text-amber-400 hover:bg-amber-500/25"
                              title="Reject listing"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmModal({
                                open: true,
                                title: `Remove "${p.name}"?`,
                                description:
                                  'Deletes listing if unused, or archives and unlists it cleanly if historical orders reference it.',
                                confirmLabel: 'Remove Listing',
                                action: async () => {
                                  const res = await adminFetch(`/api/admin/products?id=${encodeURIComponent(p.id)}`, {
                                    method: 'DELETE',
                                  });
                                  const d = await res.json();
                                  notify(d.message || `Removed listing #${p.id}.`);
                                  loadData();
                                },
                              })
                            }
                            className="p-1.5 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
                            title="Delete / Archive"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <form onSubmit={handleAddCommodity} className={`p-5 rounded-3xl border flex flex-wrap items-end gap-3 ${cardClass}`}>
            <div className="flex-1 min-w-[180px]">
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Add Commodity</label>
              <input
                type="text"
                required
                value={newCropName}
                onChange={(e) => setNewCropName(e.target.value)}
                placeholder="e.g. Arecanut, Organic Turmeric"
                className={`w-full p-2.5 rounded-xl border text-xs ${inputClass}`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Category</label>
              <select
                value={newCropCategory}
                onChange={(e) => setNewCropCategory(e.target.value)}
                className={`p-2.5 rounded-xl border text-xs ${inputClass}`}
              >
                <option value="Vegetables">Vegetables</option>
                <option value="Fruits">Fruits</option>
                <option value="Grains">Grains</option>
                <option value="Pulses">Pulses</option>
                <option value="Spices">Spices</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Default Unit</label>
              <select
                value={newCropUnit}
                onChange={(e) => setNewCropUnit(e.target.value)}
                className={`p-2.5 rounded-xl border text-xs ${inputClass}`}
              >
                <option value="kg">kg</option>
                <option value="quintal">quintal</option>
                <option value="dozen">dozen</option>
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Add to Catalog</span>
            </button>
          </form>

          <div className={`p-5 rounded-3xl border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 ${cardClass}`}>
            {catalog.map((c: any) => (
              <div
                key={c.id}
                className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                  isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold text-xs flex items-center gap-1.5">
                    <Sprout className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="truncate">{c.name}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono truncate">
                    {c.category} • {c.default_unit} • {c.source}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleCatalogItem(c)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                    c.is_active === 1
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {c.is_active === 1 ? 'Active' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmModal.open}
        title={confirmModal.title}
        description={confirmModal.description}
        confirmLabel={confirmModal.confirmLabel}
        requireReason={confirmModal.requireReason}
        loading={busy}
        onCancel={() => setConfirmModal((m) => ({ ...m, open: false }))}
        onConfirm={async (reason) => {
          if (!confirmModal.action) return;
          setBusy(true);
          try {
            await confirmModal.action(reason);
          } finally {
            setBusy(false);
            setConfirmModal((m) => ({ ...m, open: false }));
          }
        }}
      />
    </div>
  );
}

'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Package,
  PlusCircle,
  Edit2,
  Trash2,
  Boxes,
  CheckCircle2,
  X,
  Search,
  RefreshCw,
  Sparkles,
  PauseCircle,
  PlayCircle,
  TrendingUp,
  Upload,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { SafeProductImage } from '@/components/ui/SafeProductImage';
import { ProductCategory } from '@/lib/types/marketplace';

const ALL_CATEGORIES = [
  'All',
  'Vegetables',
  'Fruits',
  'Grains',
  'Pulses',
  'Spices',
  'Dairy',
  'Seeds',
  'Fertilizers',
  'Farming Tools',
  'Organic',
];

export default function FarmerProductsPage() {
  const { t: tt } = useTranslation();
  const { refreshProducts, currentLocation } = useMarketplace();

  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');

  // Edit modal state
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<ProductCategory>('Vegetables');
  const [editQty, setEditQty] = useState<number>(0);
  const [editPrice, setEditPrice] = useState<number>(0);
  const [editDescription, setEditDescription] = useState('');
  const [editVariety, setEditVariety] = useState('');
  const [editImages, setEditImages] = useState<string[]>([]);
  const [uploadingEditImages, setUploadingEditImages] = useState(false);
  const [saving, setSaving] = useState(false);
  const editFileRef = useRef<HTMLInputElement>(null);

  const fetchProducts = async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const res = await fetch(
        `/api/farmer/products?mine=true&includeUnavailable=true&limit=100&location=${encodeURIComponent(currentLocation || '')}`,
        { credentials: 'include', cache: 'no-store' }
      );
      const json = await res.json();
      if (!res.ok) {
        setAuthError(json.error || 'Please sign in with your Farmer account to view your listings.');
        setProducts([]);
      } else if (json.data) {
        setProducts(json.data);
      }
    } catch (err) {
      console.error('Failed to load products from database:', err);
      setAuthError('Unable to reach server while loading your products.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, [currentLocation]);

  const handleToggleAvailability = async (p: any) => {
    const nextAvail = p.status === 'PAUSED';
    try {
      const res = await fetch('/api/farmer/products', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: p.id, isAvailable: nextAvail }),
      });
      if (res.ok) {
        await fetchProducts();
        await refreshProducts();
      }
    } catch (err) {
      console.error('Toggle availability error:', err);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to remove "${name}" from your marketplace listings?`)) return;
    try {
      const res = await fetch(`/api/farmer/products?id=${id}`, { method: 'DELETE', credentials: 'include' });
      if (res.ok) {
        await fetchProducts();
        await refreshProducts();
      } else {
        alert('Failed to remove product from database.');
      }
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  const openEditModal = (p: any) => {
    setEditingProduct(p);
    setEditName(p.name || '');
    setEditCategory((p.category || 'Vegetables') as ProductCategory);
    setEditQty(Number(p.availableQty || 0));
    setEditPrice(Number(p.price || 0));
    setEditDescription(p.description || '');
    setEditVariety(p.variety || '');
    setEditImages(Array.isArray(p.images) ? p.images : p.imageUrl ? [p.imageUrl] : []);
  };

  const handleEditImageUpload = async (files: FileList) => {
    if (!files.length) return;
    setUploadingEditImages(true);
    try {
      const fd = new FormData();
      Array.from(files).slice(0, 4).forEach((f) => fd.append('files', f));
      const res = await fetch('/api/upload', { method: 'POST', credentials: 'include', body: fd });
      const json = await res.json();
      if (!res.ok || !json.success) {
        alert(json.error || 'Image upload failed');
        return;
      }
      setEditImages((prev) => [...prev, ...(json.urls || [])]);
    } catch {
      alert('Failed to upload image.');
    } finally {
      setUploadingEditImages(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setSaving(true);
    try {
      const res = await fetch('/api/farmer/products', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingProduct.id,
          name: editName.trim(),
          category: editCategory,
          quantity: editQty,
          price: editPrice,
          description: editDescription.trim(),
          cropVariety: editVariety.trim() || null,
          imageUrl: editImages[0] || null,
          images: editImages,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await fetchProducts();
        await refreshProducts();
        setEditingProduct(null);
      } else {
        alert(json.error || 'Failed to update product in database.');
      }
    } catch (err) {
      console.error('Update error:', err);
    } finally {
      setSaving(false);
    }
  };

  const filtered = products.filter((p) => {
    const matchCat =
      activeCategory === 'All' ||
      (activeCategory === 'Organic' ? p.isOrganic : String(p.category).toLowerCase() === activeCategory.toLowerCase());
    const matchSearch =
      !search ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.variety && p.variety.toLowerCase().includes(search.toLowerCase())) ||
      String(p.category).toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  return (
    <div className="space-y-6 min-h-screen bg-gradient-to-br from-emerald-50/70 via-teal-50/30 to-amber-50/20 p-4 sm:p-6 lg:p-8 rounded-3xl border border-emerald-100/60 shadow-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-200/60 bg-white/80 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-emerald-900 bg-emerald-100 px-3 py-1 rounded-full flex items-center gap-1.5 border border-emerald-200">
              <Package className="w-3.5 h-3.5 text-emerald-600" />
              <span>Your Authenticated Listings • {products.length} Total</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            {tt('farmerProducts.heading') !== 'farmerProducts.heading'
              ? tt('farmerProducts.heading')
              : 'My Product Listings & Catalog'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Manage only your own farm crops, photos, inventory stock, asking prices, and AGMARKNET mandi comparisons.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/farmer/inventory"
            className="px-4 py-2.5 rounded-xl bg-white border border-emerald-300 hover:bg-emerald-50 text-slate-900 font-extrabold text-xs flex items-center gap-2 shadow-xs transition-colors"
          >
            <Boxes className="w-4 h-4 text-emerald-600" />
            <span>Smart Inventory</span>
          </Link>
          <Link
            href="/farmer/products/new"
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white font-extrabold text-xs flex items-center gap-2 shadow-md shadow-emerald-700/20 transition-all"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Add New Product</span>
          </Link>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="space-y-3 bg-white p-4 rounded-2xl border border-emerald-200/70 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your listed crops, variety, or category..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-emerald-600 focus:bg-white font-medium"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {ALL_CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setActiveCategory(c)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                activeCategory === c
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Products Grid */}
      {authError ? (
        <div className="p-8 text-center bg-amber-50 rounded-3xl border border-amber-200 space-y-3">
          <AlertCircle className="w-10 h-10 mx-auto text-amber-600" />
          <h3 className="font-extrabold text-sm text-amber-950">{authError}</h3>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold"
          >
            Sign In as Farmer
          </Link>
        </div>
      ) : loading ? (
        <div className="p-12 text-center text-slate-400 bg-white rounded-3xl border border-emerald-200/50">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-600 mb-2" />
          <span className="text-xs font-medium">Loading your farm products...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-emerald-200/50 space-y-3">
          <Package className="w-12 h-12 mx-auto text-slate-300" />
          <h3 className="font-extrabold text-sm text-slate-800">No products published under your account yet</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Publish your first genuine farm harvest with photos and pricing to connect directly with buyers.
          </p>
          <Link
            href="/farmer/products/new"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Add First Product</span>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((p) => {
            const isLowStock = (Number(p.availableQty) || 0) < 50;
            const isPaused = p.status === 'PAUSED';
            return (
              <div
                key={p.id}
                className={`rounded-3xl bg-white border shadow-xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden group ${
                  isPaused ? 'border-slate-300 opacity-85' : 'border-emerald-200/80 hover:border-emerald-500'
                }`}
              >
                <div>
                  <div className="relative h-44 w-full bg-slate-100 overflow-hidden">
                    <SafeProductImage
                      src={p.imageUrl || p.images?.[0]}
                      alt={p.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      fallbackLabel={p.category}
                    />
                    <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                      <span className="bg-emerald-900/90 text-white text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full">
                        {p.category}
                      </span>
                      {p.isOrganic && (
                        <span className="bg-lime-700/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                          <Sparkles className="w-2.5 h-2.5" />
                          <span>Organic</span>
                        </span>
                      )}
                    </div>

                    <div className="absolute top-3 right-3">
                      <span className="bg-white/95 text-emerald-900 text-[11px] font-black px-2.5 py-1 rounded-full shadow-xs border border-emerald-200">
                        Grade {p.qualityGrade || 'A'}
                      </span>
                    </div>

                    <div className="absolute bottom-3 left-3 flex gap-1.5">
                      {isPaused ? (
                        <span className="bg-slate-800/90 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          Paused
                        </span>
                      ) : isLowStock ? (
                        <span className="bg-amber-500/95 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          Low Stock
                        </span>
                      ) : (
                        <span className="bg-emerald-600/95 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Active
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-5 space-y-3">
                    <div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono text-slate-400 font-bold">
                          {p.variety || 'Farm Lot'}
                        </span>
                        <span className="text-[10px] text-emerald-700 font-mono font-bold bg-emerald-50 px-2 py-0.5 rounded">
                          {p.harvestDate || 'No harvest date'}
                        </span>
                      </div>
                      <h3 className="font-extrabold text-base text-slate-900 mt-0.5 line-clamp-1">
                        {p.name}
                      </h3>
                      {p.description && (
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{p.description}</p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-3 bg-emerald-50/50 rounded-2xl border border-emerald-100 text-xs">
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-mono font-bold">
                          Your Selling Price
                        </span>
                        <span className="font-black text-slate-900 text-base font-mono">
                          ₹{p.price}/{p.unit}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-mono font-bold">
                          Available Stock
                        </span>
                        <span className={`font-black text-base font-mono ${isLowStock ? 'text-amber-700' : 'text-emerald-800'}`}>
                          {Number(p.availableQty).toLocaleString()} {p.unit}
                        </span>
                      </div>
                    </div>

                    {/* Separate Mandi Reference Rate */}
                    <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/70 text-[11px] flex items-center justify-between gap-2">
                      <span className="text-amber-900 font-semibold flex items-center gap-1">
                        <TrendingUp className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span>Mandi Ref:</span>
                      </span>
                      {p.mandiReference ? (
                        <span className="font-mono font-bold text-slate-800 text-right">
                          ₹{p.mandiReference.modalPriceKg}/kg ({p.mandiReference.market})
                        </span>
                      ) : (
                        <span className="text-slate-500 font-medium">Price Unavailable</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="p-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    onClick={() => openEditModal(p)}
                    className="flex-1 py-2 px-3 rounded-xl bg-white border border-slate-200 hover:border-emerald-500 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Edit</span>
                  </button>

                  <button
                    onClick={() => handleToggleAvailability(p)}
                    className="py-2 px-3 rounded-xl bg-white border border-slate-200 hover:border-amber-500 text-slate-800 text-xs font-bold flex items-center gap-1"
                    title={isPaused ? 'Reactivate listing' : 'Pause listing'}
                  >
                    {isPaused ? (
                      <>
                        <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Activate</span>
                      </>
                    ) : (
                      <>
                        <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                        <span>Pause</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => handleDelete(p.id, p.name)}
                    className="p-2 rounded-xl bg-white border border-slate-200 hover:border-red-400 hover:text-red-600 text-slate-500"
                    title="Delete listing"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Edit Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-black text-slate-900">Edit Product Listing</h2>
              <button
                onClick={() => setEditingProduct(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Product Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as ProductCategory)}
                    className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold"
                  >
                    {ALL_CATEGORIES.filter((c) => c !== 'All' && c !== 'Organic').map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Variety</label>
                  <input
                    type="text"
                    value={editVariety}
                    onChange={(e) => setEditVariety(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Selling Price (₹/{editingProduct.unit})</label>
                  <input
                    type="number"
                    min="1"
                    step="0.5"
                    value={editPrice}
                    onChange={(e) => setEditPrice(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Available Stock ({editingProduct.unit})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={editQty}
                    onChange={(e) => setEditQty(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700">Product Photos</label>
                  <input
                    ref={editFileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) handleEditImageUpload(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingEditImages}
                    onClick={() => editFileRef.current?.click()}
                    className="px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold flex items-center gap-1"
                  >
                    {uploadingEditImages ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                    <span>Add Photos</span>
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {editImages.map((im, i) => (
                    <div key={`${im}-${i}`} className="relative aspect-square rounded-xl overflow-hidden border border-slate-200">
                      <SafeProductImage src={im} alt="Product" />
                      <button
                        type="button"
                        onClick={() => setEditImages((prev) => prev.filter((_, idx) => idx !== i))}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

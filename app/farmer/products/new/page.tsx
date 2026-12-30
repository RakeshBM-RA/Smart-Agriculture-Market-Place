'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Sprout,
  Upload,
  Eye,
  CheckCircle2,
  AlertCircle,
  Camera,
  ChevronLeft,
  X,
  Leaf,
  MapPin,
  TrendingUp,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Loader2,
  Info,
  ImagePlus,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { ProductCategory } from '@/lib/types/marketplace';
import { suggestCommodities, CommodityCatalogItem } from '@/lib/data/commodityCatalog';
import { SafeProductImage } from '@/components/ui/SafeProductImage';

interface MandiBenchmarkInfo {
  commodity: string;
  market: string;
  district: string;
  state: string;
  arrivalDate: string;
  minPriceKg: number;
  maxPriceKg: number;
  modalPriceKg: number;
  minPriceQuintal: number;
  maxPriceQuintal: number;
  modalPriceQuintal: number;
  dataSource: string;
  proximityLabel?: string;
}

export default function AddProductPage() {
  const router = useRouter();
  const { refreshProducts, user, currentLocation } = useMarketplace();
  const { t: tt } = useTranslation();

  const [productName, setProductName] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [catalogMatches, setCatalogMatches] = useState<CommodityCatalogItem[]>([]);
  const [category, setCategory] = useState<ProductCategory>('Vegetables');

  const [images, setImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [quantity, setQuantity] = useState<number>(100);
  const [unit, setUnit] = useState<'kg' | 'quintal' | 'crate' | 'dozen' | 'bag'>('kg');
  const [price, setPrice] = useState<number>(40);
  const [qualityGrade, setQualityGrade] = useState<'A+' | 'A' | 'B'>('A+');
  const [harvestDate, setHarvestDate] = useState('');
  const [description, setDescription] = useState('');
  const [cropVariety, setCropVariety] = useState('');
  const [storageInstructions, setStorageInstructions] = useState('');
  const [isOrganic, setIsOrganic] = useState(false);
  const [organicCertNo, setOrganicCertNo] = useState('');
  const [farmLocation, setFarmLocation] = useState(
    [user?.villageOrCity, user?.district, user?.state].filter(Boolean).join(', ') || currentLocation || ''
  );

  // Live Mandi Benchmark state (kept strictly separate from farmer selling price)
  const [mandiLoading, setMandiLoading] = useState(false);
  const [mandiBenchmark, setMandiBenchmark] = useState<MandiBenchmarkInfo | null>(null);
  const [mandiCheckedCrop, setMandiCheckedCrop] = useState('');

  const [showPreview, setShowPreview] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [uploadMsg, setUploadMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!farmLocation && user) {
      const loc = [user.villageOrCity, user.district, user.state].filter(Boolean).join(', ');
      if (loc) setFarmLocation(loc);
    }
  }, [user, farmLocation]);

  const CATEGORIES: ProductCategory[] = [
    'Vegetables',
    'Fruits',
    'Grains',
    'Pulses',
    'Spices',
    'Dairy',
    'Seeds',
    'Fertilizers',
    'Farming Tools',
    'Organic Products',
    'Other',
  ];

  // Update commodity autocomplete suggestions as farmer types
  useEffect(() => {
    const matches = suggestCommodities(productName, 10);
    setCatalogMatches(matches);
  }, [productName]);

  // Fetch AGMARKNET benchmark from MySQL / data.gov.in whenever crop name settles
  useEffect(() => {
    const q = productName.trim();
    if (q.length < 2) {
      setMandiBenchmark(null);
      setMandiCheckedCrop('');
      return;
    }

    const timer = setTimeout(async () => {
      setMandiLoading(true);
      try {
        const loc = farmLocation || currentLocation || (user ? `${user.district}, ${user.state}` : '');
        const res = await fetch(
          `/api/market/mandi?search=${encodeURIComponent(q)}&location=${encodeURIComponent(loc)}&limit=10`,
          { cache: 'no-store' }
        );
        if (res.ok) {
          const json = await res.json();
          const first = Array.isArray(json.data) && json.data.length > 0 ? json.data[0] : null;
          setMandiBenchmark(first);
        } else {
          setMandiBenchmark(null);
        }
        setMandiCheckedCrop(q);
      } catch {
        setMandiBenchmark(null);
      } finally {
        setMandiLoading(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [productName, farmLocation, currentLocation, user]);

  const handleSelectSuggestion = (item: CommodityCatalogItem) => {
    setProductName(item.name);
    setCategory(item.category);
    setUnit(item.defaultUnit);
    setShowSuggestions(false);
  };

  // Multi-file upload handler (computer, gallery, drag-drop, or camera)
  const uploadSelectedFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;

    const validTypes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
    for (const f of list) {
      if (!validTypes.has(f.type.toLowerCase())) {
        setErrorMsg(`"${f.name}" is unsupported. Please upload JPG, JPEG, PNG, or WEBP images.`);
        return;
      }
      if (f.size > 5 * 1024 * 1024) {
        setErrorMsg(`"${f.name}" exceeds the 5MB per-image size limit.`);
        return;
      }
    }

    setUploadingFiles(true);
    setErrorMsg('');
    setUploadMsg('');

    try {
      const formData = new FormData();
      list.slice(0, 6).forEach((f) => formData.append('files', f));
      const res = await fetch('/api/upload', { method: 'POST', credentials: 'include', body: formData });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to upload product photographs.');
      }
      setImages((prev) => [...prev, ...(json.urls || [])]);
      setUploadMsg(`${json.urls?.length || 0} image(s) uploaded and attached cleanly.`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Image upload failed. Please ensure you are signed in as a farmer.');
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://') && !trimmed.startsWith('/')) {
      setErrorMsg('Image URL must start with https://, http://, or /uploads/...');
      return;
    }
    setImages((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
    setImageUrlInput('');
  };

  const handleRemoveImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleMoveImage = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= images.length) return;
    setImages((prev) => {
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[nextIdx];
      copy[nextIdx] = temp;
      return copy;
    });
  };

  // Transparent suggested price formula ONLY when real mandi benchmark exists
  const gradePremium = qualityGrade === 'A+' ? 3.0 : qualityGrade === 'A' ? 1.5 : 0;
  const organicPremium = isOrganic ? 5.0 : 0;
  const unitFactor = unit === 'quintal' ? 100 : 1;
  const suggestedPriceEstimate = mandiBenchmark
    ? Number(((mandiBenchmark.modalPriceKg + gradePremium + organicPremium) * unitFactor).toFixed(2))
    : null;

  const validateForm = () => {
    if (!productName.trim()) {
      setErrorMsg(tt('farmerAddProduct.productNameRequired'));
      return false;
    }
    if (!price || Number(price) <= 0) {
      setErrorMsg(tt('farmerAddProduct.priceRequired'));
      return false;
    }
    if (!quantity || Number(quantity) <= 0) {
      setErrorMsg(tt('farmerAddProduct.qtyRequired'));
      return false;
    }
    setErrorMsg('');
    return true;
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !validateForm()) return;

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/farmer/products', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: productName.trim(),
          category,
          price: Number(price),
          quantity: Number(quantity),
          unit,
          description: description.trim(),
          imageUrl: images[0] || null,
          images,
          qualityGrade,
          cropVariety: cropVariety.trim() || null,
          storageInstructions: storageInstructions.trim() || null,
          farmLocation: farmLocation.trim() || null,
          isOrganic,
          organicCertNo: isOrganic ? organicCertNo.trim() : null,
          harvestedAt: harvestDate || null,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save product in database.');

      await refreshProducts();
      router.push('/farmer/products');
    } catch (err: any) {
      console.error('Error adding product:', err);
      setErrorMsg(err.message || 'Database error creating product.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 bg-gradient-to-br from-emerald-50/80 via-white to-amber-50/40 p-4 sm:p-8 rounded-3xl border border-emerald-100 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/farmer/products"
          className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-emerald-700 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>{tt('farmerAddProduct.backToProducts')}</span>
        </Link>
        <span className="text-xs font-mono font-bold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full border border-emerald-200">
          {tt('farmerAddProduct.directListing')}
        </span>
      </div>

      <div className="p-5 sm:p-8 rounded-3xl bg-white border border-emerald-200/70 shadow-sm space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            {tt('farmerAddProduct.heading')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {tt('farmerAddProduct.subtitle')}
          </p>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-bold text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {uploadMsg && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{uploadMsg}</span>
          </div>
        )}

        <form onSubmit={handleSaveProduct} className="space-y-6">
          {/* 1. Crop Name Autocomplete & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="relative">
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                {tt('farmerAddProduct.productNameLabel')} *
              </label>
              <input
                type="text"
                value={productName}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                onChange={(e) => {
                  setProductName(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="Type crop name e.g. Tomato, Onion, Ragi, Arecanut..."
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white font-semibold"
                required
              />
              {showSuggestions && catalogMatches.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-emerald-200 rounded-2xl shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100">
                  {catalogMatches.map((item) => (
                    <button
                      key={item.canonicalKey}
                      type="button"
                      onMouseDown={() => handleSelectSuggestion(item)}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-emerald-50 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div>
                        <div className="text-xs font-extrabold text-slate-900">{item.name}</div>
                        <div className="text-[10px] text-slate-500">
                          {item.aliases.slice(0, 2).join(', ')} • Default: {item.defaultUnit}
                        </div>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                        {item.category}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                {tt('farmerAddProduct.categoryLabel')}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ProductCategory)}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 2. Separate Official Mandi Reference Benchmark Card (Never overrides farmer price automatically) */}
          {productName.trim().length >= 2 && (
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-teal-50 via-emerald-50 to-amber-50/70 border border-emerald-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-950">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  <span>Official Mandi Reference Price ({mandiCheckedCrop || productName.trim()})</span>
                </div>
                {mandiLoading && (
                  <span className="text-[11px] text-emerald-700 flex items-center gap-1 font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Checking APMC records...
                  </span>
                )}
              </div>

              {mandiBenchmark ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-xl bg-white border border-emerald-100">
                      <span className="text-[10px] text-slate-400 font-mono uppercase block">Min Wholesale</span>
                      <span className="font-black text-slate-800">₹{mandiBenchmark.minPriceKg}/kg</span>
                      <span className="text-[10px] text-slate-500 block">₹{mandiBenchmark.minPriceQuintal}/qtl</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white border border-emerald-100">
                      <span className="text-[10px] text-slate-400 font-mono uppercase block">Max Wholesale</span>
                      <span className="font-black text-slate-800">₹{mandiBenchmark.maxPriceKg}/kg</span>
                      <span className="text-[10px] text-slate-500 block">₹{mandiBenchmark.maxPriceQuintal}/qtl</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white border border-emerald-300 shadow-2xs">
                      <span className="text-[10px] text-emerald-700 font-mono uppercase font-bold block">Modal Market Rate</span>
                      <span className="font-black text-emerald-900">₹{mandiBenchmark.modalPriceKg}/kg</span>
                      <span className="text-[10px] text-slate-500 block">₹{mandiBenchmark.modalPriceQuintal}/qtl</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                      <span className="text-[10px] text-amber-800 font-mono uppercase font-bold block">
                        Suggested Direct Price
                      </span>
                      <span className="font-black text-amber-950">
                        ₹{suggestedPriceEstimate}/{unit}
                      </span>
                      <button
                        type="button"
                        onClick={() => suggestedPriceEstimate && setPrice(suggestedPriceEstimate)}
                        className="mt-1 text-[10px] font-extrabold text-emerald-700 hover:text-emerald-900 underline block"
                      >
                        Apply Suggested Price
                      </button>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2 bg-white/70 px-3 py-2 rounded-xl border border-emerald-100">
                    <span>
                      <Info className="w-3.5 h-3.5 inline text-emerald-600 mr-1" />
                      <strong>Calculation:</strong> Mandi Modal (₹{mandiBenchmark.modalPriceKg}/kg) + Grade {qualityGrade} (₹{gradePremium}/kg) + Organic (₹{organicPremium}/kg){unit === 'quintal' ? ' × 100 kg/quintal' : ''}. You retain full control over your selling price.
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {mandiBenchmark.market}, {mandiBenchmark.state} • Reported: {mandiBenchmark.arrivalDate}
                    </span>
                  </div>
                </div>
              ) : (
                !mandiLoading && (
                  <p className="text-xs text-slate-600">
                    <strong>Mandi Reference: Price Unavailable</strong> — No verified APMC daily report matched "{productName.trim()}" yet. Enter your fair farm-gate selling price below.
                  </p>
                )
              )}
            </div>
          )}

          {/* 3. Multi-Image Upload (Computer / Gallery / Camera / Drag & Drop / URL) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700">
                {tt('farmerAddProduct.photosLabel')} (JPG, PNG, WEBP — max 5MB each)
              </label>
              <span className="text-[11px] text-slate-500 font-mono">{images.length}/6 attached</span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                if (e.dataTransfer.files?.length) uploadSelectedFiles(e.dataTransfer.files);
              }}
              className={`p-5 rounded-2xl border-2 border-dashed transition-all text-center space-y-3 ${
                dragActive
                  ? 'border-emerald-500 bg-emerald-50'
                  : 'border-emerald-200 bg-slate-50/80 hover:border-emerald-400'
              }`}
            >
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) uploadSelectedFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) uploadSelectedFiles(e.target.files);
                    e.target.value = '';
                  }}
                />

                <button
                  type="button"
                  disabled={uploadingFiles}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-2 shadow-sm disabled:opacity-60"
                >
                  {uploadingFiles ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  <span>Upload From Device / Gallery</span>
                </button>

                <button
                  type="button"
                  disabled={uploadingFiles}
                  onClick={() => cameraInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold flex items-center gap-2 shadow-sm disabled:opacity-60"
                >
                  <Camera className="w-4 h-4" />
                  <span>Capture Camera Photo</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Or drag and drop multiple harvest photos here. First image is displayed as the main card photo.
              </p>

              {/* Optional Image URL fallback */}
              <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-200/70">
                <input
                  type="text"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="Optional: paste verified https:// image URL..."
                  className="flex-1 p-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1 shrink-0"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Add URL</span>
                </button>
              </div>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                {images.map((img, i) => (
                  <div
                    key={`${img}-${i}`}
                    className={`relative rounded-2xl overflow-hidden border-2 bg-slate-100 group ${
                      i === 0 ? 'border-emerald-500 shadow-sm' : 'border-slate-200'
                    }`}
                  >
                    <div className="aspect-square">
                      <SafeProductImage src={img} alt={`Product ${i + 1}`} />
                    </div>
                    {i === 0 && (
                      <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-emerald-700 text-white text-[9px] font-extrabold uppercase">
                        Primary
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(i)}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center shadow"
                      title="Remove image"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex items-center justify-between px-2 py-1 bg-white/95 border-t border-slate-200 text-[10px]">
                      <button
                        type="button"
                        disabled={i === 0}
                        onClick={() => handleMoveImage(i, -1)}
                        className="p-1 text-slate-600 hover:text-emerald-700 disabled:opacity-30"
                        title="Move left"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono text-slate-500">#{i + 1}</span>
                      <button
                        type="button"
                        disabled={i === images.length - 1}
                        onClick={() => handleMoveImage(i, 1)}
                        className="p-1 text-slate-600 hover:text-emerald-700 disabled:opacity-30"
                        title="Move right"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Quantity, Unit, Farmer Selling Price & Quality Grade */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                {tt('farmerAddProduct.qtyLabel')} *
              </label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                {tt('farmerAddProduct.unitLabel')}
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as any)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="kg">Kilogram (kg)</option>
                <option value="quintal">Quintal (100 kg)</option>
                <option value="crate">Crate</option>
                <option value="dozen">Dozen</option>
                <option value="bag">Bag</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Your Selling Price (₹/{unit}) *
              </label>
              <input
                type="number"
                min="1"
                step="0.5"
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className="w-full p-2.5 bg-emerald-50/70 border border-emerald-300 rounded-xl text-xs sm:text-sm font-black text-emerald-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                AGMARK Quality Grade
              </label>
              <select
                value={qualityGrade}
                onChange={(e) => setQualityGrade(e.target.value as any)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="A+">Grade A+ (Premium Export)</option>
                <option value="A">Grade A (First Quality)</option>
                <option value="B">Grade B (Standard)</option>
              </select>
            </div>
          </div>

          {/* 5. Variety, Harvest Date, Organic Status & Cert No */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Variety / Cultivar Notes
              </label>
              <input
                type="text"
                value={cropVariety}
                onChange={(e) => setCropVariety(e.target.value)}
                placeholder="e.g. Arka Rakshak, Nashik Red, Robusta"
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                {tt('farmerAddProduct.harvestDateLabel')}
              </label>
              <input
                type="date"
                value={harvestDate}
                onChange={(e) => setHarvestDate(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Farm / Origin Location
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={farmLocation}
                  onChange={(e) => setFarmLocation(e.target.value)}
                  placeholder="Village, District, State"
                  className="w-full pl-9 pr-3 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Organic Toggle & Certificate */}
          <div className="p-4 rounded-2xl bg-lime-50/70 border border-lime-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isOrganic}
                onChange={(e) => setIsOrganic(e.target.checked)}
                className="w-4 h-4 accent-emerald-700 rounded"
              />
              <div>
                <div className="text-xs font-extrabold text-emerald-950 flex items-center gap-1">
                  <Leaf className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Certified Organic / NPOP Produce</span>
                </div>
                <div className="text-[11px] text-slate-600">
                  Enable only if lot carries genuine PGS-India / NPOP certification.
                </div>
              </div>
            </label>

            {isOrganic && (
              <input
                type="text"
                value={organicCertNo}
                onChange={(e) => setOrganicCertNo(e.target.value)}
                placeholder="Certificate No. (e.g. KA-ORG-2026-104)"
                className="sm:w-64 p-2.5 bg-white border border-lime-300 rounded-xl text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            )}
          </div>

          {/* Description & Storage */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                {tt('farmerAddProduct.descriptionLabel')}
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Fresh farm-gate harvest details, size/ripeness stage, packing..."
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Storage & Handling Instructions
              </label>
              <textarea
                rows={3}
                value={storageInstructions}
                onChange={(e) => setStorageInstructions(e.target.value)}
                placeholder="e.g. Store in cool ventilated crates away from direct sun; best used within 5 days..."
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Submit Row */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-2"
            >
              <Eye className="w-4 h-4" />
              <span>{showPreview ? 'Hide Buyer Card Preview' : 'Preview Buyer Card'}</span>
            </button>

            <button
              type="submit"
              disabled={isSubmitting || uploadingFiles}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white text-xs sm:text-sm font-black shadow-lg shadow-emerald-700/20 flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sprout className="w-4 h-4" />}
              <span>{isSubmitting ? 'Publishing...' : tt('farmerAddProduct.publishBtn')}</span>
            </button>
          </div>
        </form>

        {/* Optional Buyer Card Preview */}
        {showPreview && (
          <div className="pt-4 border-t border-slate-200">
            <div className="text-xs font-bold text-slate-500 uppercase font-mono mb-2">
              Live Buyer Marketplace Card Preview
            </div>
            <div className="max-w-xs rounded-3xl bg-white border border-emerald-200 shadow-sm overflow-hidden">
              <div className="h-40 w-full">
                <SafeProductImage src={images[0]} alt={productName || 'Crop'} fallbackLabel={category} />
              </div>
              <div className="p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700">
                  <span>{category}</span>
                  <span>Grade {qualityGrade}</span>
                </div>
                <div className="font-extrabold text-sm text-slate-900">
                  {productName || 'Your Commodity Name'}
                </div>
                <div className="text-xs text-slate-500 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-emerald-600" />
                  <span>{farmLocation || 'Your Farm Location'}</span>
                </div>
                <div className="flex items-baseline justify-between pt-2 border-t border-slate-100">
                  <div>
                    <div className="text-base font-black text-emerald-900">
                      ₹{price}/{unit}
                    </div>
                    {mandiBenchmark && (
                      <div className="text-[10px] text-slate-500">
                        Mandi Ref: ₹{mandiBenchmark.modalPriceKg}/kg ({mandiBenchmark.market})
                      </div>
                    )}
                  </div>
                  <span className="text-[11px] font-bold text-slate-600">
                    {quantity} {unit}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

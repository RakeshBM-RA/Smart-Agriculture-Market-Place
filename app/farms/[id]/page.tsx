'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  MapPin,
  CheckCircle2,
  Star,
  ArrowLeft,
  MessageSquare,
  Phone,
  Plus,
  Leaf,
  ImageOff,
  AlertCircle,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { getInitials } from '@/lib/utils';

export default function FarmerDetailPage() {
  const params = useParams();
  const farmerId = params?.id as string;
  const { addToCart } = useMarketplace();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!farmerId) return;
    setLoading(true);
    fetch(`/api/farmers/${encodeURIComponent(farmerId)}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.success) {
          setError(json.error || 'Farmer profile not found.');
        } else {
          setData(json);
        }
      })
      .catch(() => setError('Failed to load farmer profile.'))
      .finally(() => setLoading(false));
  }, [farmerId]);

  if (loading) {
    return <div className="py-20 text-center text-xs text-slate-400">Loading farmer profile...</div>;
  }

  if (error || !data?.farmer) {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
        <h2 className="text-xl font-black text-slate-900">Farmer Profile Unavailable</h2>
        <p className="text-xs text-slate-500">{error}</p>
        <Link href="/farms" className="inline-block px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">
          Back to Verified Farmers
        </Link>
      </div>
    );
  }

  const { farmer, products, reviews } = data;
  const locationText = [
    farmer.location.villageOrCity,
    farmer.location.district,
    farmer.location.state,
    farmer.location.pincode,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="max-w-5xl mx-auto space-y-6 sm:space-y-8 animate-in fade-in duration-300 min-h-screen -m-4 sm:-m-8 p-4 sm:p-8 bg-gradient-to-b from-emerald-50/50 via-teal-50/20 to-slate-50">
      <Link
        href="/farms"
        className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-emerald-700 font-bold"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Farmers Directory</span>
      </Link>

      {/* Farmer Profile Hero */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white border border-emerald-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-20 h-20 rounded-3xl overflow-hidden bg-emerald-100 border-2 border-emerald-500 flex items-center justify-center text-emerald-900 font-black text-xl shrink-0">
            {farmer.avatarUrl ? (
              <img src={farmer.avatarUrl} alt={farmer.name} className="w-full h-full object-cover" />
            ) : (
              <span>{getInitials(farmer.name)}</span>
            )}
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">{farmer.name}</h1>
              {farmer.isVerified ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-bold font-mono">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified Farmer
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-mono font-bold">
                  {farmer.verificationStatus}
                </span>
              )}
            </div>

            {farmer.farmName && (
              <div className="text-sm font-bold text-emerald-800">{farmer.farmName}</div>
            )}

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 pt-1">
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                {locationText || 'Location not specified'}
              </span>
              {farmer.farmSizeAcres && <span>• {farmer.farmSizeAcres} Acres</span>}
              {farmer.farmingType && <span>• {farmer.farmingType}</span>}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:items-end gap-2">
          {farmer.reviewsCount > 0 && farmer.rating != null ? (
            <div className="flex items-center gap-1.5 text-sm font-bold text-amber-600">
              <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
              <span>{farmer.rating} ({farmer.reviewsCount} reviews)</span>
            </div>
          ) : (
            <span className="text-xs text-slate-400">No buyer reviews yet</span>
          )}

          <div className="flex items-center gap-2">
            {farmer.contactAvailable && farmer.phone && farmer.phone !== '0000000000' && (
              <a
                href={`tel:${farmer.phone}`}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                <span>{farmer.phone}</span>
              </a>
            )}
            <Link
              href={`/buyer/chat?farmer=${encodeURIComponent(farmer.name)}&farmerId=${encodeURIComponent(farmer.id)}`}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Contact Farmer</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Farmer's Available Products */}
      <div className="space-y-4">
        <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
          Available Farm Products ({products.length})
        </h2>

        {products.length === 0 ? (
          <div className="p-8 rounded-3xl bg-white border border-emerald-100 text-center text-xs text-slate-500">
            This farmer currently has no active produce listings.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map((prod: any) => {
              const outOfStock = prod.availableQty <= 0 || !prod.isAvailable;
              return (
                <div
                  key={prod.id}
                  className="p-4 rounded-3xl bg-white border border-emerald-100 shadow-xs hover:border-emerald-500 transition-all flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="relative aspect-4/3 rounded-2xl overflow-hidden bg-slate-100 mb-3">
                      <Link href={`/buyer/products/${prod.id}`}>
                        {prod.imageUrl ? (
                          <img src={prod.imageUrl} alt={prod.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                            <ImageOff className="w-6 h-6" />
                            <span className="text-[10px] mt-1">No image uploaded</span>
                          </div>
                        )}
                      </Link>
                      {prod.isOrganic && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center gap-1">
                          <Leaf className="w-3 h-3" /> Organic
                        </span>
                      )}
                    </div>

                    <span className="text-[10px] font-mono font-bold text-emerald-700 uppercase">
                      {prod.category} • Grade {prod.qualityGrade}
                    </span>
                    <Link href={`/buyer/products/${prod.id}`}>
                      <h3 className="font-extrabold text-sm text-slate-900 hover:text-emerald-700 mt-0.5">
                        {prod.name}
                      </h3>
                    </Link>
                    {prod.harvestDate && (
                      <p className="text-[11px] text-emerald-700 font-medium mt-1">
                        Harvested: {prod.harvestDate}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <div>
                      <div className="text-base font-black text-slate-900">
                        ₹{prod.price}/{prod.unit}
                      </div>
                      <div className={`text-[10px] font-semibold ${outOfStock ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {outOfStock ? 'Out of Stock' : `${prod.availableQty} ${prod.unit} available`}
                      </div>
                    </div>

                    <button
                      disabled={outOfStock}
                      onClick={() =>
                        addToCart(
                          {
                            id: prod.id,
                            name: prod.name,
                            category: prod.category,
                            images: prod.imageUrl ? [prod.imageUrl] : [],
                            price: prod.price,
                            unit: prod.unit,
                            availableQty: prod.availableQty,
                            soldQty: 0,
                            reservedQty: 0,
                            isAvailable: prod.isAvailable,
                            farmerId: farmer.id,
                            farmerName: farmer.name,
                            farmName: farmer.farmName || farmer.name,
                            farmerLocation: {
                              village: farmer.location.villageOrCity,
                              district: farmer.location.district,
                              state: farmer.location.state,
                            },
                            farmerRating: farmer.rating || 0,
                            isVerifiedFarmer: farmer.isVerified,
                            qualityGrade: prod.qualityGrade,
                            harvestDate: prod.harvestDate,
                            isOrganic: prod.isOrganic,
                            freshnessScore: null,
                            description: prod.description,
                            deliveryEstimateDays: '2-3 Days',
                            reviewsCount: farmer.reviewsCount,
                            status: outOfStock ? 'OUT_OF_STOCK' : 'IN_STOCK',
                            createdAt: new Date().toISOString(),
                          },
                          1
                        )
                      }
                      className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white"
                      title="Add to Cart"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Genuine Reviews */}
      <div className="space-y-4">
        <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
          Verified Buyer Reviews ({reviews.length})
        </h2>
        {reviews.length === 0 ? (
          <div className="p-6 rounded-2xl bg-white border border-slate-200 text-xs text-slate-500">
            No reviews recorded for this farmer yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {reviews.map((rev: any) => (
              <div key={rev.id} className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-xs text-slate-900">{rev.buyerName}</div>
                    <div className="text-[10px] text-slate-400">{rev.productName}</div>
                  </div>
                  <div className="flex items-center gap-0.5 text-amber-500">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="w-3.5 h-3.5 fill-amber-500" />
                    ))}
                  </div>
                </div>
                <p className="text-xs text-slate-600">&ldquo;{rev.comment}&rdquo;</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

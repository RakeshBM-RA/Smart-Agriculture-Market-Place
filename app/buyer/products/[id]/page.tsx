'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Star,
  CheckCircle2,
  Heart,
  Plus,
  Minus,
  ShoppingCart,
  MapPin,
  Leaf,
  MessageSquare,
  ArrowRight,
  ChevronRight,
  Package,
  ImageOff,
  AlertCircle,
  TrendingUp,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { ProductReview } from '@/lib/types/marketplace';
import { getInitials } from '@/lib/utils';

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const productId = params?.id as string;

  const { products, productsLoaded, addToCart, toggleWishlist, isWishlisted } = useMarketplace();
  const { t: tt } = useTranslation();

  const product = products.find((p) => p.id === productId);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [isBulkOrder, setIsBulkOrder] = useState(false);
  const [addedToast, setAddedToast] = useState(false);

  useEffect(() => {
    if (!productId) return;
    fetch(`/api/reviews?productId=${encodeURIComponent(productId)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.reviews)) setReviews(d.reviews);
      })
      .catch(() => {});
  }, [productId]);

  if (!productsLoaded && !product) {
    return (
      <div className="py-20 text-center text-xs text-slate-400">
        Loading product details from database...
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-md mx-auto py-20 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
        <h2 className="text-xl font-black text-slate-900">Product Not Found</h2>
        <p className="text-xs text-slate-500">
          This produce listing does not exist or is no longer available in the database.
        </p>
        <Link
          href="/buyer"
          className="inline-block px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
        >
          Back to Marketplace
        </Link>
      </div>
    );
  }

  const wishlisted = isWishlisted(product.id);
  const outOfStock = product.availableQty <= 0 || product.isAvailable === false;
  const bulkThreshold = product.minBulkQty || 50;
  const bulkDiscount = product.bulkDiscountPct || 10;

  const effectiveQty = isBulkOrder ? Math.max(quantity, bulkThreshold) : quantity;
  const unitPrice = isBulkOrder
    ? Math.round(product.price * (1 - bulkDiscount / 100))
    : product.price;
  const totalPrice = unitPrice * effectiveQty;

  const handleAddToCart = () => {
    if (outOfStock) return;
    addToCart(product, effectiveQty);
    setAddedToast(true);
    setTimeout(() => setAddedToast(false), 2000);
  };

  const handleBuyNow = () => {
    if (outOfStock) return;
    addToCart(product, effectiveQty);
    router.push('/buyer/cart');
  };

  const related = products
    .filter((p) => p.id !== product.id && p.isAvailable !== false && p.availableQty > 0)
    .slice(0, 3);

  const activeImage = product.images?.[selectedImageIndex] || product.images?.[0];

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Link href="/buyer" className="hover:text-emerald-700">
          {tt('shared.home')}
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link
          href={`/buyer/search?category=${encodeURIComponent(product.category)}`}
          className="hover:text-emerald-700"
        >
          {product.category}
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-slate-900 font-bold truncate max-w-[200px]">{product.name}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        {/* Left: Image Gallery */}
        <div className="space-y-4">
          <div className="relative aspect-4/3 rounded-3xl overflow-hidden bg-slate-100 border border-slate-200 shadow-md">
            {activeImage ? (
              <img
                src={activeImage}
                alt={product.name}
                className="w-full h-full object-cover transition-all duration-300"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2">
                <ImageOff className="w-10 h-10" />
                <span className="text-xs font-medium">{tt('buyerHome.noImage')}</span>
              </div>
            )}

            <div className="absolute top-4 left-4 flex flex-col gap-1.5">
              <span className="px-3 py-1 rounded-full bg-slate-900/80 backdrop-blur-md text-white text-xs font-mono font-bold">
                Grade {product.qualityGrade}
              </span>
              {product.isOrganic && (
                <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm">
                  <Leaf className="w-3.5 h-3.5" />
                  <span>100% Organic Certified</span>
                </span>
              )}
            </div>

            <button
              onClick={() => toggleWishlist(product.id)}
              className="absolute top-4 right-4 p-3 rounded-full bg-white/90 backdrop-blur-md text-slate-600 hover:text-rose-600 shadow-lg transition-colors"
              title={tt('productDetail.saveToWishlist')}
            >
              <Heart
                className={`w-5 h-5 ${wishlisted ? 'fill-rose-500 text-rose-500' : ''}`}
              />
            </button>

            {product.harvestDate && (
              <div className="absolute bottom-3 left-3 bg-white/90 backdrop-blur-md px-3 py-1 rounded-xl text-xs text-emerald-800 font-bold shadow-sm">
                Harvested: {product.harvestDate}
              </div>
            )}
          </div>

          {product.images.length > 1 && (
            <div className="flex items-center gap-3">
              {product.images.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedImageIndex(idx)}
                  className={`w-20 h-20 rounded-2xl overflow-hidden border-2 transition-all ${
                    selectedImageIndex === idx
                      ? 'border-emerald-600 ring-2 ring-emerald-600/30'
                      : 'border-slate-200 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img} alt="Thumbnail" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Product Details & Purchase Actions */}
        <div className="space-y-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-emerald-700 uppercase tracking-wider mb-1.5">
              <span>{product.category}</span>
              <span>•</span>
              <span>{tt('productDetail.directHarvest')}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-snug">
              {product.name}
            </h1>

            <div className="mt-3 flex items-baseline gap-3">
              <span className="text-3xl font-black text-slate-900">₹{unitPrice}</span>
              <span className="text-sm font-semibold text-slate-500 font-mono">
                /{product.unit}
              </span>
              {isBulkOrder && (
                <span className="text-xs bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full font-mono">
                  {bulkDiscount}% Bulk Discount Applied
                </span>
              )}
            </div>

            {product.mandiReference ? (
              <div className="mt-3 p-3 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-amber-950 font-bold">
                  <TrendingUp className="w-4 h-4 text-amber-700" />
                  <span>Official Mandi Reference Price ({product.mandiReference.market}):</span>
                </div>
                <div className="font-mono font-black text-slate-900">
                  ₹{product.mandiReference.modalPriceKg}/kg (₹{product.mandiReference.minPriceKg}–₹{product.mandiReference.maxPriceKg}/kg • {product.mandiReference.arrivalDate})
                </div>
              </div>
            ) : (
              <div className="mt-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-500">
                Official Mandi Reference: Price Unavailable for this commodity in local APMC reports.
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-4 text-xs text-slate-600">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] uppercase font-mono">{tt('productDetail.harvested')}</span>
                <span className="font-bold text-slate-800">
                  {product.harvestDate || 'Not specified'}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-slate-400 block text-[10px] uppercase font-mono">{tt('productDetail.stockAvailable')}</span>
                <span className={`font-bold ${outOfStock ? 'text-rose-600' : 'text-emerald-700'}`}>
                  {outOfStock ? tt('buyerHome.outOfStock') : `${product.availableQty} ${product.unit}`}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 col-span-2 sm:col-span-1">
                <span className="text-slate-400 block text-[10px] uppercase font-mono">{tt('productDetail.delivery')}</span>
                <span className="font-bold text-slate-800">{product.deliveryEstimateDays}</span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-xs font-bold text-slate-900 uppercase font-mono">{tt('productDetail.cropDescription')}</h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {product.description || 'Direct farm produce listing.'}
            </p>
          </div>

          {product.minBulkQty && (
            <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                  <Package className="w-4 h-4 text-emerald-700" />
                  <span>{tt('productDetail.bulkCommercial')}</span>
                </div>
                <p className="text-[11px] text-emerald-700">
                  Order {bulkThreshold}+ {product.unit} for {bulkDiscount}% bulk discount
                </p>
              </div>
              <button
                onClick={() => {
                  const next = !isBulkOrder;
                  setIsBulkOrder(next);
                  if (next && quantity < bulkThreshold) {
                    setQuantity(Math.min(product.availableQty, bulkThreshold));
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  isBulkOrder ? 'bg-emerald-700 text-white' : 'bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                {isBulkOrder ? tt('productDetail.bulkModeOn') : tt('productDetail.orderBulk')}
              </button>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase font-mono">
                {tt('productDetail.selectQuantity', { unit: product.unit })}
              </span>
              <span className="text-xs font-mono font-bold text-slate-500">
                {tt('productDetail.itemTotal')}: <span className="text-slate-900 text-sm font-black">₹{totalPrice}</span>
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center rounded-2xl border border-slate-200 bg-white p-1">
                <button
                  disabled={outOfStock}
                  onClick={() =>
                    setQuantity((prev) =>
                      isBulkOrder ? Math.max(bulkThreshold, prev - 5) : Math.max(1, prev - 1)
                    )
                  }
                  className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-40"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-5 font-mono font-black text-sm text-slate-900">
                  {effectiveQty} {product.unit}
                </span>
                <button
                  disabled={outOfStock}
                  onClick={() =>
                    setQuantity((prev) =>
                      isBulkOrder
                        ? Math.min(product.availableQty, prev + 5)
                        : Math.min(product.availableQty, prev + 1)
                    )
                  }
                  className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1 text-xs">
                {[2, 5, 10, 25]
                  .filter((p) => p <= product.availableQty)
                  .map((preset) => (
                    <button
                      key={preset}
                      onClick={() => {
                        setIsBulkOrder(false);
                        setQuantity(preset);
                      }}
                      className={`px-2.5 py-1.5 rounded-xl font-bold font-mono border transition-colors ${
                        quantity === preset && !isBulkOrder
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                      }`}
                    >
                      {preset}
                      {product.unit}
                    </button>
                  ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              disabled={outOfStock}
              onClick={handleAddToCart}
              className="py-3.5 px-4 rounded-2xl border-2 border-emerald-600 text-emerald-700 hover:bg-emerald-50 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-colors"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>{outOfStock ? tt('buyerHome.outOfStock') : tt('buyerSearch.addToCart')}</span>
            </button>

            <button
              disabled={outOfStock}
              onClick={handleBuyNow}
              className="py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 transition-all hover:scale-[1.01]"
            >
              <span>{outOfStock ? tt('buyerHome.outOfStock') : tt('wishlist.buyNow')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {addedToast && (
            <div className="p-3 rounded-2xl bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Added {effectiveQty} {product.unit} to cart!</span>
            </div>
          )}

          {/* Farmer Info Card */}
          <div className="p-4 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl overflow-hidden bg-emerald-100 border-2 border-emerald-500 shrink-0 flex items-center justify-center text-emerald-800 font-black text-sm">
                  {product.farmerPhoto ? (
                    <img src={product.farmerPhoto} alt={product.farmerName} className="w-full h-full object-cover" />
                  ) : (
                    <span>{getInitials(product.farmerName)}</span>
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <Link href={`/farms/${product.farmerId}`} className="font-extrabold text-sm text-slate-900 hover:text-emerald-700">
                      {product.farmerName}
                    </Link>
                    {product.isVerifiedFarmer ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <span className="text-[9px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded-full">
                        {product.isDemoFarmer ? tt('buyerHome.demoSample') : tt('buyerHome.unverified')}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 font-medium">{product.farmName}</div>
                  {(product.farmerLocation.village || product.farmerLocation.district || product.farmerLocation.state) && (
                    <div className="text-[11px] text-slate-400 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-emerald-600" />
                      <span>
                        {[product.farmerLocation.village, product.farmerLocation.district, product.farmerLocation.state]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="text-right">
                {product.reviewsCount > 0 ? (
                  <>
                    <div className="flex items-center gap-1 text-xs text-amber-600 font-bold justify-end">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                      <span>{product.farmerRating}</span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {tt('productDetail.reviewsCount', { count: product.reviewsCount })}
                    </span>
                  </>
                ) : (
                  <span className="text-[10px] text-slate-400 font-mono">{tt('buyerHome.noReviews')}</span>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500">{tt('productDetail.haveQuestions')}</span>
              <div className="flex items-center gap-2">
                <Link
                  href={`/farms/${product.farmerId}`}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                >
                  Farmer Profile
                </Link>
                <Link
                  href={`/buyer/chat?farmerId=${product.farmerId}&farmer=${encodeURIComponent(product.farmerName)}&product=${encodeURIComponent(product.name)}`}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{tt('productDetail.contactFarmer')}</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Customer Reviews Section */}
      <div className="pt-6 border-t border-slate-200 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight">{tt('productDetail.customerReviews')}</h2>
            <p className="text-xs text-slate-500">{tt('productDetail.verifiedBuyerTestimonials')}</p>
          </div>
          <Link href="/buyer/reviews" className="text-xs font-bold text-emerald-700 hover:underline">
            {tt('reviews.writeReview')}
          </Link>
        </div>

        {reviews.length === 0 ? (
          <div className="p-6 rounded-2xl bg-white border border-slate-200/80 text-xs text-slate-500">
            {tt('reviews.noReviewsYet')}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {reviews.map((rev) => (
              <div key={rev.id} className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-xs text-slate-900">{rev.buyerName}</div>
                    <div className="text-[10px] text-slate-400">
                      {rev.buyerLocation} • {new Date(rev.createdAt).toLocaleDateString('en-IN')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-amber-500">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="w-3.5 h-3.5 fill-amber-500" />
                    ))}
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">&ldquo;{rev.comment}&rdquo;</p>
                {rev.verifiedPurchase && (
                  <div className="text-[10px] text-emerald-700 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{tt('productDetail.verifiedFarmPurchase')}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <div className="pt-6 border-t border-slate-200 space-y-4">
          <h2 className="text-xl font-black text-slate-900 tracking-tight">{tt('productDetail.relatedCrops')}</h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {related.map((p) => (
              <Link
                key={p.id}
                href={`/buyer/products/${p.id}`}
                className="p-3 rounded-2xl bg-white border border-slate-200 hover:border-emerald-600 transition-all flex items-center gap-3 group shadow-xs hover:shadow-md"
              >
                <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 shrink-0 flex items-center justify-center">
                  {p.images[0] ? (
                    <img src={p.images[0]} alt={p.name} className="w-full h-full object-cover" />
                  ) : (
                    <ImageOff className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] text-emerald-700 font-mono font-semibold">{p.category}</span>
                  <h4 className="font-bold text-xs text-slate-900 truncate group-hover:text-emerald-700">{p.name}</h4>
                  <div className="text-xs font-black text-slate-900 mt-0.5">₹{p.price}/{p.unit}</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

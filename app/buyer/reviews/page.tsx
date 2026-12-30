'use client';

import React, { useState, useEffect } from 'react';
import {
  Star,
  CheckCircle2,
  Send,
  MessageSquare,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { ProductReview } from '@/lib/types/marketplace';

export default function BuyerReviewsPage() {
  const { products, user } = useMarketplace();
  const { t: tt } = useTranslation();

  const [reviewsList, setReviewsList] = useState<ProductReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProductId, setSelectedProductId] = useState('');

  const [overallRating, setOverallRating] = useState(5);
  const [qualityRating, setQualityRating] = useState(5);
  const [freshnessRating, setFreshnessRating] = useState(5);
  const [farmerRating, setFarmerRating] = useState(5);
  const [deliveryRating, setDeliveryRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittedToast, setSubmittedToast] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!selectedProductId && products.length > 0) {
      setSelectedProductId(products[0].id);
    }
  }, [products, selectedProductId]);

  const loadReviews = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/reviews', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.reviews)) setReviewsList(json.reviews);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReviews();
  }, []);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!comment.trim() || !selectedProductId) return;

    if (!user) {
      setErrorMsg('Please sign in to publish a product review.');
      return;
    }

    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: Number(selectedProductId),
          rating: overallRating,
          qualityRating,
          freshnessRating,
          farmerRating,
          deliveryRating,
          comment: comment.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Could not submit review.');
        return;
      }
      setComment('');
      setSubmittedToast(true);
      await loadReviews();
      setTimeout(() => setSubmittedToast(false), 3000);
    } catch {
      setErrorMsg('Network error submitting review.');
    }
  };

  const StarSelector = ({
    value,
    onChange,
    label,
  }: {
    value: number;
    onChange: (val: number) => void;
    label: string;
  }) => (
    <div className="flex items-center justify-between py-1">
      <span className="text-xs font-semibold text-slate-700">{label}</span>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            className="p-1 text-slate-300 hover:text-amber-500 transition-colors"
          >
            <Star
              className={`w-4 h-4 ${
                star <= value ? 'fill-amber-500 text-amber-500' : 'text-slate-300'
              }`}
            />
          </button>
        ))}
        <span className="text-xs font-mono font-bold text-slate-700 ml-1">{value}/5</span>
      </div>
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto space-y-6 sm:space-y-8 animate-in fade-in duration-300 min-h-screen -m-4 sm:-m-8 p-4 sm:p-8 bg-gradient-to-b from-emerald-50/50 via-teal-50/20 to-slate-50">
      <div className="pb-3 border-b border-emerald-200/60">
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          {tt('reviews.heading')}
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
          {tt('reviews.subtitle')}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="md:col-span-2 space-y-4">
          <h2 className="text-base font-extrabold text-slate-900">
            {tt('reviews.recentReviews', { count: reviewsList.length })}
          </h2>

          {loading ? (
            <div className="p-8 rounded-3xl bg-white border border-slate-200 text-center text-xs text-slate-400">
              Loading customer reviews...
            </div>
          ) : reviewsList.length === 0 ? (
            <div className="p-10 rounded-3xl bg-white border border-slate-200 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-medium text-slate-500">{tt('reviews.noReviewsYet')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {reviewsList.map((rev) => (
                <div
                  key={rev.id}
                  className="p-5 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-slate-900">{rev.buyerName}</span>
                        {rev.verifiedPurchase && (
                          <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.2 rounded-full font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{tt('reviews.verifiedPurchase')}</span>
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {rev.buyerLocation} • {new Date(rev.createdAt).toLocaleDateString('en-IN')}
                      </span>
                    </div>

                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: rev.rating }).map((_, i) => (
                        <Star key={i} className="w-4 h-4 fill-amber-500 text-amber-500" />
                      ))}
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">&ldquo;{rev.comment}&rdquo;</p>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 text-[10px] font-mono">
                    <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700 font-medium">
                      {tt('reviews.quality', { rating: rev.qualityRating })}
                    </span>
                    <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700 font-medium">
                      {tt('reviews.freshnessRating', { rating: rev.freshnessRating })}
                    </span>
                    <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700 font-medium">
                      {tt('reviews.farmerRating', { rating: rev.farmerRating })}
                    </span>
                    <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700 font-medium">
                      {tt('reviews.deliveryRating', { rating: rev.deliveryRating })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-5 h-fit sticky top-24">
          <h2 className="text-base font-extrabold text-slate-900">
            {tt('reviews.writeReview')}
          </h2>

          {submittedToast && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{tt('reviews.reviewPublished')}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmitReview} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1">
                {tt('reviews.selectProduce')}
              </label>
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-emerald-600"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.farmName || p.farmerName})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 p-3 rounded-2xl bg-slate-50 border border-slate-100">
              <StarSelector label={tt('reviews.overallRating')} value={overallRating} onChange={setOverallRating} />
              <StarSelector label={tt('reviews.productQuality')} value={qualityRating} onChange={setQualityRating} />
              <StarSelector label={tt('reviews.freshness')} value={freshnessRating} onChange={setFreshnessRating} />
              <StarSelector label={tt('reviews.farmerGrower')} value={farmerRating} onChange={setFarmerRating} />
              <StarSelector label={tt('reviews.deliverySpeed')} value={deliveryRating} onChange={setDeliveryRating} />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1">
                {tt('reviews.yourFeedback')}
              </label>
              <textarea
                required
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={tt('reviews.placeholder')}
                className="w-full p-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
              />
            </div>

            <button
              type="submit"
              disabled={products.length === 0}
              className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 text-white text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{tt('reviews.submitReview')}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

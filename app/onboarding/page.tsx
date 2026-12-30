'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Sprout, Leaf, Truck } from 'lucide-react';
import { useTranslation, t } from '@/lib/locales/translate';

const SLIDES = [
  {
    titleKey: 'onboarding.title1' as const,
    descKey: 'onboarding.desc1' as const,
    altKey: 'onboarding.alt1' as const,
    featureKey: 'onboarding.feature1' as const,
    image: 'https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&w=1200&q=85',
    icon: Sprout,
  },
  {
    titleKey: 'onboarding.title2' as const,
    descKey: 'onboarding.desc2' as const,
    altKey: 'onboarding.alt2' as const,
    featureKey: 'onboarding.feature2' as const,
    image: 'https://images.unsplash.com/photo-1592846354730-262e0d7c4808?auto=format&fit=crop&w=1200&q=85',
    icon: Truck,
  },
  {
    titleKey: 'onboarding.title3' as const,
    descKey: 'onboarding.desc3' as const,
    altKey: 'onboarding.alt3' as const,
    featureKey: 'onboarding.feature3' as const,
    image: 'https://images.unsplash.com/photo-1625246333195-78d9c38ad449?auto=format&fit=crop&w=1200&q=85',
    icon: Leaf,
  },
];

const buttonClass =
  'flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-700/20 transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 active:scale-[0.99]';

export default function OnboardingPage() {
  const { language, t: tt } = useTranslation();
  const [currentSlide, setCurrentSlide] = useState(0);
  const slide = SLIDES[currentSlide];
  const Icon = slide.icon;
  const isLastSlide = currentSlide === SLIDES.length - 1;

  return (
    <main className="relative min-h-screen bg-white overflow-hidden">
      {/* Top decorative wave shape */}
      <div className="absolute top-0 left-0 right-0 h-72 bg-gradient-to-b from-emerald-50 to-transparent pointer-events-none" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-emerald-100/30 rounded-full blur-[150px] pointer-events-none" />
      <div className="absolute top-20 right-10 w-32 h-32 bg-emerald-200/40 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute top-32 left-16 w-24 h-24 bg-emerald-100/50 rounded-full blur-[80px] pointer-events-none" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col bg-white shadow-2xl sm:max-w-lg lg:max-w-xl">
        {/* Background Image with organic overlay */}
        <div className="relative flex-1 overflow-hidden">
          <div
            key={slide.image}
            role="img"
            aria-label={tt(slide.altKey)}
            className="absolute inset-0 bg-cover bg-center transition-all duration-700 ease-out"
            style={{ backgroundImage: `url("${slide.image}")` }}
          />
          {/* Organic curved bottom shape */}
          <div className="absolute bottom-0 left-0 right-0 h-48 bg-gradient-to-t from-white via-white/90 to-transparent" />
          {/* Green decorative agricultural shapes */}
          <div className="absolute bottom-20 left-4 w-16 h-16 bg-emerald-100 rounded-full blur-xl opacity-60 pointer-events-none" />
          <div className="absolute bottom-32 right-6 w-12 h-12 bg-emerald-200 rounded-full blur-lg opacity-40 pointer-events-none" />
          <div className="absolute bottom-12 left-1/4 w-8 h-8 bg-emerald-100/60 rounded-full blur-md opacity-50 pointer-events-none" />
        </div>

        {/* Header with Skip, Language Selector and Logo */}
        <header className="relative z-10 flex items-center justify-between px-6 pt-6 sm:px-8 sm:pt-8">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-700 to-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-700/20">
              <Sprout className="w-6 h-6 stroke-[2.5] text-white" />
            </div>
            <span className="text-[11px] font-black uppercase tracking-[0.15em] text-slate-900">Smart Agriculture Marketplace</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentSlide(SLIDES.length - 1)}
              className="text-sm font-medium text-slate-500 hover:text-slate-700 transition-colors px-3 py-1.5"
              aria-label={tt('onboarding.aria.skip')}
            >
              {tt('onboarding.skip')}
            </button>
          </div>
        </header>

        {/* Content Section */}
        <section className="relative z-10 mt-auto rounded-t-[2.5rem] bg-white px-6 pb-10 pt-8 shadow-[0_-30px_60px_-30px_rgba(15,23,42,0.08)] sm:px-8 sm:pb-12 sm:pt-10">
          <div key={slide.titleKey} className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Large Bold Headline */}
            <h1 className="text-3xl font-black leading-[1.1] tracking-tight text-slate-900 sm:text-4xl lg:text-5xl">
              {tt(slide.titleKey)}
            </h1>

            {/* Short Description */}
            <p className="mt-5 text-base leading-7 text-slate-600 sm:text-lg sm:leading-8 max-w-lg">
              {tt(slide.descKey)}
            </p>

            {/* Feature Card - Rounded white card with green icon */}
            <div className="mt-8 flex items-start gap-4 p-5 rounded-2xl bg-white border border-slate-100 shadow-sm shadow-emerald-100/50">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Icon className="h-6 w-6 stroke-[2]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm leading-6 text-slate-700">
                  {tt(slide.featureKey)}
                </p>
              </div>
            </div>

            {/* Page Indicator Dots */}
            <div className="mt-10 flex items-center justify-center gap-2" aria-label={tt('onboarding.progress')}>
              {SLIDES.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => setCurrentSlide(index)}
                  aria-label={tt('onboarding.aria.dot', { n: index + 1 })}
                  aria-current={index === currentSlide ? 'step' : undefined}
                  className={`h-2 rounded-full transition-all duration-300 ${
                    index === currentSlide ? 'w-10 bg-emerald-700' : 'w-2 bg-emerald-100 hover:bg-emerald-200'
                  }`}
                />
              ))}
            </div>

            {/* Navigation Buttons */}
            <div className="mt-10">
              {isLastSlide ? (
                <Link href="/login" className={buttonClass} aria-label={tt('onboarding.aria.getStarted')}>
                  <span>{tt('onboarding.getStarted')}</span>
                  <ArrowRight className="h-5 w-5" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setCurrentSlide(currentSlide + 1)}
                  className={buttonClass}
                  aria-label={tt('onboarding.aria.next', { n: currentSlide + 2 })}
                >
                  <span>{tt('onboarding.next')}</span>
                  <ArrowRight className="h-5 w-5" />
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

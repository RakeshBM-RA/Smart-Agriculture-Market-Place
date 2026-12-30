'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sprout, CheckCircle2, ArrowRight } from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';

export default function LoginSuccessPage() {
  const router = useRouter();
  const { user, restoreSession } = useMarketplace();
  const [countdown, setCountdown] = useState(5);
  const [restoring, setRestoring] = useState(true);
  const [sessionName, setSessionName] = useState<string>('');
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/session', { credentials: 'include', cache: 'no-store' })
      .then(async (r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.user) {
          setSessionName(data.user.name || '');
          setVerified(true);
        } else {
          router.replace('/login');
        }
        setRestoring(false);
      })
      .catch(() => {
        if (!active) return;
        setRestoring(false);
        router.replace('/login');
      });
    void restoreSession().catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!verified) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [verified]);

  useEffect(() => {
    if (verified && countdown === 0) {
      router.push('/select-role');
    }
  }, [countdown, verified, router]);

  const displayName = sessionName || user?.name || '';

  const handleContinue = () => {
    router.push('/select-role');
  };

  return (
    <div className="min-h-screen relative overflow-hidden flex items-center justify-center">
      {/* Agricultural field + sunrise background */}
      <div className="absolute inset-0">
        <img
          src="https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1920&q=80"
          alt="Agricultural field sunrise"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-emerald-950/40 via-emerald-900/50 to-emerald-950/70" />
      </div>

      {/* Main content */}
      <div className="relative z-10 w-full max-w-sm mx-4 animate-in fade-in duration-300">
        <div className="bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl p-8 text-center">
          {/* Logo */}
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-600/25 mx-auto mb-5 text-white">
            <Sprout className="w-8 h-8 stroke-[2.5]" />
          </div>

          {/* Large green circular checkmark */}
          <div className="w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-5">
            <div className="w-16 h-16 rounded-full bg-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-10 h-10 text-white stroke-[2.5]" />
            </div>
          </div>

          {/* Heading */}
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Login Successful!
          </h1>

          {/* Welcome back */}
          <p className="text-sm text-slate-500 mt-2">
            Welcome back,{' '}
            <span className="font-bold text-emerald-700">
              {restoring && !sessionName && !user?.name ? '...' : displayName || 'there'}
            </span>!
          </p>

          {/* Short continuation message */}
          <p className="text-xs text-slate-500 mt-3 leading-relaxed max-w-xs mx-auto">
            Your credentials have been verified. Choose your role to continue exploring the Smart Agriculture Marketplace.
          </p>

          {/* Green Continue button */}
          <button
            onClick={handleContinue}
            disabled={restoring || !verified}
            className="w-full mt-6 flex items-center justify-center gap-2 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm tracking-wide shadow-lg shadow-emerald-600/20 transition-all hover:scale-[1.01] disabled:opacity-50"
          >
            <span>{restoring ? 'Completing sign-in...' : 'Continue'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {/* Auto-redirect hint */}
          <p className="mt-4 text-[10px] text-slate-400">
            {restoring ? 'Restoring your secure session...' : `Redirecting to role selection in ${countdown}s...`}
          </p>
        </div>
      </div>
    </div>
  );
}

'use client';

import React, { Suspense, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Sprout,
  Mail,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  X,
  AlertCircle,
  Activity,
  BrainCircuit,
  ShoppingBasket,
  TrendingUp,
} from 'lucide-react';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { useTranslation, t } from '@/lib/locales/translate';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isJustRegistered = searchParams.get('registered') === 'true';
  const oauthError = searchParams.get('oauthError');

  const { login } = useMarketplace();
  const { language, t: tt } = useTranslation();

  const passwordRef = useRef<HTMLInputElement>(null);
  const identifierRef = useRef<HTMLInputElement>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  const [loginError, setLoginError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoading(true);

    const result = await login(identifier, password, 'BUYER');
    if (result) {
      router.push('/login-success');
    } else {
      setLoginError(tt('login.invalidCredentials'));
    }
    setLoading(false);
  };

  const handleIdentifierChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setIdentifier(event.target.value);
    setLoginError('');
  };

  const handleGoogleSignIn = () => {
    setLoading(true);
    window.location.href = '/api/auth/google';
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setForgotSent(true);
  };

  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* Full smart-agriculture background */}
      <div
        className="absolute inset-0 bg-emerald-950"
        style={{
          backgroundImage: "url('/login-background.png')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-r from-emerald-950/60 via-emerald-950/20 to-emerald-950/35" />
        <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/30 via-transparent to-emerald-950/5" />
      </div>

      {/* Main content */}
      <div className="relative z-10 min-h-screen w-full max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 flex flex-col lg:flex-row items-center justify-center lg:justify-between gap-8 lg:gap-12 py-8">
        {/* Left marketing column */}
        <section className="hidden lg:flex flex-col max-w-xl text-white">
          <div className="inline-flex items-center gap-2 self-start rounded-full bg-white/15 border border-white/25 px-4 py-1.5 text-xs font-semibold tracking-wide backdrop-blur-sm">
            <Sprout className="w-4 h-4" />
            AgriSmart
          </div>

          <h2 className="mt-6 text-4xl xl:text-5xl font-black leading-tight tracking-tight drop-shadow-sm">
            SMART FARMING.
            <br />
            SUSTAINABLE FUTURE.
          </h2>

          <p className="mt-4 text-lg text-emerald-50/90 font-medium max-w-md">
            Empowering Farmers with Technology, Data and Markets
          </p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
            <div className="rounded-2xl bg-white/10 border border-white/20 backdrop-blur-sm p-3.5">
              <Activity className="w-5 h-5 text-emerald-300" />
              <p className="mt-2 text-xs font-bold text-white leading-snug">
                Real-Time IoT Monitoring
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/20 backdrop-blur-sm p-3.5">
              <BrainCircuit className="w-5 h-5 text-emerald-300" />
              <p className="mt-2 text-xs font-bold text-white leading-snug">
                AI-Powered Crop Insights
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/20 backdrop-blur-sm p-3.5">
              <ShoppingBasket className="w-5 h-5 text-emerald-300" />
              <p className="mt-2 text-xs font-bold text-white leading-snug">
                Direct Agricultural Marketplace
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/20 backdrop-blur-sm p-3.5">
              <TrendingUp className="w-5 h-5 text-emerald-300" />
              <p className="mt-2 text-xs font-bold text-white leading-snug">
                Higher Yield and Income
              </p>
            </div>
          </div>
        </section>

        {/* Right login card */}
        <div className="w-full max-w-md mx-auto lg:mx-0">
          {/* Translucent glass panel */}
          <div className="bg-white/80 backdrop-blur-xl border border-white/50 rounded-3xl shadow-2xl p-6 sm:p-8 animate-in fade-in duration-300">
          {/* Brand Logo */}
          <div className="text-center mb-6">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-600/25 mx-auto mb-3 text-white">
              <Sprout className="w-8 h-8 stroke-[2.5]" />
            </div>
            <div className="flex items-center justify-center gap-2">
              <h1 className="text-xl font-black text-slate-900 tracking-tight">
                Smart Agriculture Marketplace
              </h1>
            </div>
          </div>

          {/* Heading */}
          <div className="text-center mb-6">
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
              {tt('login.welcomeBack')}
            </h2>
            <p className="text-sm text-slate-500 mt-2">
              {tt('login.signInContinue')}
            </p>
          </div>

          {isJustRegistered && (
            <div className="mb-4 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Registration complete! Sign in with your mobile or email.</span>
            </div>
          )}

          {oauthError && (
            <div className="mb-4 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Google sign-in could not be completed. Check the Google OAuth configuration and try again.</span>
            </div>
          )}

          {loginError && (
            <div className="mb-4 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1.5">
                {tt('login.emailOrUsername')}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={identifierRef}
                  id="login-identifier"
                  name="username"
                  type="text"
                  required
                  value={identifier}
                  onChange={handleIdentifierChange}
                  placeholder="Mobile number or email"
                  autoComplete="username"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-slate-900 text-xs sm:text-sm focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1.5">
                {tt('login.password')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={passwordRef}
                  id="login-password"
                  name="current-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 text-slate-900 text-xs sm:text-sm focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 font-medium"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? tt('login.hidePassword') : tt('login.showPassword')}
                  aria-pressed={showPassword}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-lg"
                  title={showPassword ? tt('login.hidePassword') : tt('login.showPassword')}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-0 w-4 h-4"
                />
                <span className="font-medium text-slate-700">Remember me</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setShowForgotModal(true);
                  setForgotSent(false);
                }}
                className="text-emerald-700 hover:text-emerald-800 font-semibold"
              >
                {tt('login.forgotPassword')}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 flex items-center justify-center gap-2 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm tracking-wide shadow-lg shadow-emerald-600/20 transition-all hover:scale-[1.01] disabled:opacity-50"
            >
              <span>{loading ? tt('login.loggingIn') : tt('login.button')}</span>
            </button>
          </form>

          <div className="w-full mt-4 flex items-center justify-center gap-2 py-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs sm:text-sm transition-all disabled:opacity-50">
            <svg className="w-5 h-5" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            <span>{tt('login.continueWithGoogle')}</span>
          </div>

          {/* Create Account */}
          <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-500">
            {tt('login.dontHaveAccount')} <Link href="/register" className="text-emerald-700 hover:underline font-bold">
              {tt('login.createAccount')}
            </Link>
          </div>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">{tt('forgot.title')}</h3>
              <button
                onClick={() => setShowForgotModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {forgotSent ? (
              <div className="py-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <p className="text-xs text-slate-600">
                  {tt('forgot.otpSent')}
                </p>
                <button
                  onClick={() => setShowForgotModal(false)}
                  className="w-full py-2.5 bg-emerald-600 text-white text-xs font-bold rounded-xl"
                >
                  {tt('forgot.returnToSignIn')}
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} className="pt-4 space-y-4">
                <p className="text-xs text-slate-500">
                  {tt('forgot.enterMobileEmail')}
                </p>
                <div>
                  <input
                    type="text"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="Mobile or email"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md"
                >
                  {tt('forgot.sendOtpResetLink')}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}

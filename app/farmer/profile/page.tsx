'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  User,
  MapPin,
  CheckCircle2,
  ShieldCheck,
  Building,
  Sprout,
  Phone,
  Mail,
  ArrowRightLeft,
  LogOut,
  Award,
  Layers,
  Sparkles,
  Edit2,
  X,
  RefreshCw,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { BankSettlementSettings } from '@/components/farmer/BankSettlementSettings';

export default function FarmerProfilePage() {
  const router = useRouter();
  const { user, logout, setRole, updateProfile } = useMarketplace();
  const { t: tt } = useTranslation();

  const [isEditing, setIsEditing] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [village, setVillage] = useState(user?.villageOrCity || '');
  const [district, setDistrict] = useState(user?.district || '');
  const [state, setState] = useState(user?.state || 'Karnataka');
  const [farmName, setFarmName] = useState(user?.farmName || '');
  const [farmSize, setFarmSize] = useState(user?.farmSizeAcres || 5);
  const [farmingType, setFarmingType] = useState<string>(user?.farmingType || 'Organic');
  const [cropsGrown, setCropsGrown] = useState<string[]>(user?.cropsGrown || []);

  React.useEffect(() => {
    if (user) {
      setName(user.name || '');
      setPhone(user.phone || '');
      setVillage(user.villageOrCity || '');
      setDistrict(user.district || '');
      setState(user.state || 'Karnataka');
      setFarmName(user.farmName || '');
      if (user.farmSizeAcres) setFarmSize(user.farmSizeAcres);
      if (user.farmingType) setFarmingType(user.farmingType);
      if (user.cropsGrown) setCropsGrown(user.cropsGrown);
    }
  }, [user]);

  const handleSwitchToBuyer = async () => {
    const ok = await setRole('BUYER');
    if (ok) router.push('/buyer');
  };

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await updateProfile({
      name,
      phone,
      villageOrCity: village,
      district,
      state,
      farmName,
      farmSizeAcres: Number(farmSize),
      farmingType: farmingType as any,
      cropsGrown,
    });
    if (updated) {
      setIsEditing(false);
    } else {
      alert('Failed to update farmer profile in database.');
    }
  };

  const handleCompleteVerification = async () => {
    if (!farmName.trim() || !district.trim() || !state.trim()) {
      setIsEditing(true);
      return;
    }
    setVerifying(true);
    const updated = await updateProfile({
      name,
      phone,
      villageOrCity: village,
      district,
      state,
      farmName,
      farmSizeAcres: Number(farmSize),
      farmingType: farmingType as any,
      submitFarmerVerification: true,
    });
    setVerifying(false);
    if (updated?.isVerified) {
      alert('Your farmer profile is now verified and visible in Nearby Verified Farmers!');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 min-h-screen bg-gradient-to-br from-emerald-50/70 via-amber-50/30 to-white p-4 sm:p-6 lg:p-8 rounded-3xl border border-emerald-100/60 shadow-xs">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-emerald-200/60 bg-white/80 backdrop-blur-md p-5 rounded-2xl shadow-xs">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Farmer Profile & Estate
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Verified producer credentials, landholding details, and cultivated crops.
          </p>
        </div>

        <button
          onClick={() => setIsEditing(true)}
          className="px-4 py-2 rounded-xl bg-white border border-emerald-300 hover:bg-emerald-50 text-slate-900 font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors shrink-0"
        >
          <Edit2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>Edit Profile</span>
        </button>
      </div>

      {/* Main Profile Card */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white border border-emerald-200/80 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left">
          <div className="relative w-24 h-24 rounded-3xl overflow-hidden bg-emerald-100 border-4 border-emerald-500 shadow-xl shrink-0 flex items-center justify-center text-emerald-900 font-black text-2xl">
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt={name} className="w-full h-full object-cover" />
            ) : (
              <span>{(name || 'F').slice(0, 2).toUpperCase()}</span>
            )}
          </div>

          <div className="space-y-1.5 flex-1">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <h2 className="text-2xl font-black text-slate-900">{name || 'Registered Farmer'}</h2>
              {user?.isVerified ? (
                <div className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-900 text-xs font-bold px-3 py-0.5 rounded-full font-mono border border-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Verified Agricultural Producer</span>
                </div>
              ) : (
                <button
                  onClick={handleCompleteVerification}
                  disabled={verifying}
                  className="inline-flex items-center gap-1 bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold px-3 py-0.5 rounded-full font-mono border border-amber-300 transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{verifying ? 'Verifying...' : 'Complete Farmer Verification'}</span>
                </button>
              )}
            </div>

            <div className="text-sm font-extrabold text-emerald-800">{farmName || 'Farm name not set'}</div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-slate-500 pt-1 font-mono">
              <span className="flex items-center justify-center sm:justify-start gap-1">
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                <span>{phone || 'No phone'}</span>
              </span>
              <span className="flex items-center justify-center sm:justify-start gap-1">
                <Mail className="w-3.5 h-3.5 text-emerald-600" />
                <span>{user?.email || ''}</span>
              </span>
            </div>

            <div className="text-xs text-slate-600 font-medium flex items-center justify-center sm:justify-start gap-1 pt-0.5">
              <MapPin className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {[village, district, state].filter(Boolean).join(', ') || 'Location not set'}
              </span>
            </div>
          </div>
        </div>

        {/* 3 Overview Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-100 text-xs">
          <div className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-100">
            <span className="text-emerald-800 text-[10px] uppercase font-mono font-bold block">
              Total Landholding
            </span>
            <div className="font-mono font-black text-slate-900 text-base mt-0.5">
              {farmSize} Acres
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-100">
            <span className="text-amber-800 text-[10px] uppercase font-mono font-bold block">
              Farming System
            </span>
            <div className="font-black text-slate-900 text-sm mt-0.5">{farmingType}</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-sky-50/60 border border-sky-100 col-span-2 sm:col-span-1">
            <span className="text-sky-800 text-[10px] uppercase font-mono font-bold block">
              Direct Marketplace Status
            </span>
            <div className="font-mono font-black text-emerald-700 text-sm mt-0.5">
              Active Seller
            </div>
          </div>
        </div>

        {/* Cultivated Crops */}
        <div className="space-y-2 pt-2">
          <span className="text-[11px] font-bold text-slate-400 uppercase font-mono tracking-wider block">
            Principal Cultivated Crops:
          </span>
          <div className="flex flex-wrap gap-2">
            {cropsGrown.map((crop) => (
              <span
                key={crop}
                className="px-3 py-1 rounded-xl bg-slate-100 text-slate-800 font-bold text-xs border border-slate-200"
              >
                {crop}
              </span>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button
            onClick={handleSwitchToBuyer}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors"
          >
            <ArrowRightLeft className="w-4 h-4 text-emerald-400" />
            <span>Switch to Buyer Marketplace</span>
          </button>

          <button
            onClick={handleLogout}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs flex items-center justify-center gap-2 transition-colors border border-red-200"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Settlement & Bank Settings */}
      <BankSettlementSettings />

      {/* Edit Profile Modal */}
      {isEditing && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] overflow-y-auto animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900">Edit Farmer Profile</h3>
              <button
                onClick={() => setIsEditing(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Farmer Full Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 font-bold focus:outline-none focus:border-emerald-600"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 font-mono font-bold focus:outline-none focus:border-emerald-600"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Farm Name</label>
                <input
                  type="text"
                  value={farmName}
                  onChange={(e) => setFarmName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 font-bold focus:outline-none focus:border-emerald-600"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Village</label>
                  <input
                    type="text"
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-200 font-semibold focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">District</label>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-200 font-semibold focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">State</label>
                  <input
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-200 font-semibold focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Landholding (Acres)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={farmSize}
                    onChange={(e) => setFarmSize(Number(e.target.value))}
                    className="w-full p-2 rounded-xl border border-slate-200 font-mono font-bold focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Farming Type</label>
                  <input
                    type="text"
                    value={farmingType}
                    onChange={(e) => setFarmingType(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-200 font-semibold focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  Save Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

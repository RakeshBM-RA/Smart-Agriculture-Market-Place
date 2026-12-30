'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  MapPin,
  Truck,
  CreditCard,
  CheckCircle2,
  Plus,
  ShieldCheck,
  Building,
  ArrowRight,
  Wallet,
  Smartphone,
  Banknote,
  Edit2,
  X,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { DeliveryAddress, PaymentMethodType } from '@/lib/types/marketplace';

function BuyerCheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const discountParam = Number(searchParams.get('discount') || '0');

  const { t: tt } = useTranslation();
  const { cart, cartTotal, savedAddresses, addAddress, user, authLoaded } = useMarketplace();

  const [addresses, setAddresses] = useState<DeliveryAddress[]>(savedAddresses);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    savedAddresses[0]?.id || ''
  );

  useEffect(() => {
    setAddresses(savedAddresses);
    if (savedAddresses.length > 0 && !savedAddresses.some((a) => a.id === selectedAddressId)) {
      setSelectedAddressId(savedAddresses[0].id);
    }
  }, [savedAddresses, selectedAddressId]);
  const [showAddressModal, setShowAddressModal] = useState(false);

  const [newFullName, setNewFullName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAddressLine, setNewAddressLine] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newDistrict, setNewDistrict] = useState('');
  const [newState, setNewState] = useState('Karnataka');
  const [newPincode, setNewPincode] = useState('');

  const [deliveryMethod, setDeliveryMethod] = useState<'standard' | 'express' | 'pickup'>(
    'standard'
  );

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('UPI');

  const selectedAddress =
    addresses.find((a) => a.id === selectedAddressId) || addresses[0];

  const deliveryFee =
    deliveryMethod === 'express'
      ? 80
      : deliveryMethod === 'pickup'
      ? 0
      : cartTotal > 500
      ? 0
      : 40;

  const finalAmount = Math.max(0, cartTotal + deliveryFee - discountParam);

  const handleAddNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await addAddress({
      fullName: newFullName,
      phone: newPhone,
      addressLine: newAddressLine,
      villageOrCity: newCity,
      district: newDistrict,
      state: newState,
      pincode: newPincode,
      isDefault: addresses.length === 0,
    });
    if (created) {
      setAddresses((prev) => [...prev, created]);
      setSelectedAddressId(created.id);
    }
    setShowAddressModal(false);
  };

  const handleProceedToPayment = () => {
    if (!user) {
      router.push('/login');
      return;
    }
    if (!selectedAddress) {
      setShowAddressModal(true);
      return;
    }
    router.push(
      `/buyer/payment?addrId=${selectedAddressId}&method=${deliveryMethod}&payType=${paymentMethod}&disc=${discountParam}`
    );
  };

  if (authLoaded && !user) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Sign In Required for Checkout</h2>
        <p className="text-xs text-slate-500">
          Please sign in to your registered buyer account to use saved delivery addresses and place real orders.
        </p>
        <Link
          href="/login"
          className="inline-block px-5 py-2.5 bg-emerald-600 text-white text-xs font-bold rounded-xl"
        >
          Sign In to Continue
        </Link>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-900">{tt('checkout.heading')}</h2>
        <Link
          href="/buyer"
          className="inline-block px-5 py-2.5 bg-emerald-600 text-white text-xs font-bold rounded-xl"
        >
          {tt('checkout.returnMarketplace')}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8 max-w-5xl mx-auto animate-in fade-in duration-300 min-h-screen -m-4 sm:-m-8 p-4 sm:p-8 bg-gradient-to-b from-emerald-50/50 via-teal-50/20 to-slate-50">
      <div className="pb-3 border-b border-emerald-200/60">
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          {tt('checkout.heading')}
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
          {tt('checkout.subtitle')}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {/* Section 1: Delivery Address */}
          <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-mono font-bold text-xs">
                  1
                </div>
                <h2 className="font-extrabold text-base text-slate-900">
                  {tt('checkout.deliveryAddress')}
                </h2>
              </div>
              <button
                onClick={() => setShowAddressModal(true)}
                className="text-xs text-emerald-700 hover:underline font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{tt('checkout.addNewAddress')}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {addresses.map((addr) => {
                const isSelected = selectedAddressId === addr.id;

                return (
                  <div
                    key={addr.id}
                    onClick={() => setSelectedAddressId(addr.id)}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/50'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-xs text-slate-900">{addr.fullName}</span>
                      {isSelected ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <div className="w-4 h-4 rounded-full border border-slate-300" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                      {addr.addressLine}, {addr.villageOrCity}, {addr.district}, {addr.state} - {addr.pincode}
                    </p>
                    <div className="text-[11px] text-slate-500 font-mono mt-2">{addr.phone}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 2: Delivery Method */}
          <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-mono font-bold text-xs">
                2
              </div>
              <h2 className="font-extrabold text-base text-slate-900">
                {tt('checkout.deliveryMethod')}
              </h2>
            </div>

            <div className="space-y-3">
              <label
                className={`p-4 rounded-2xl border-2 flex items-center justify-between cursor-pointer transition-all ${
                  deliveryMethod === 'standard'
                    ? 'border-emerald-600 bg-emerald-50/50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="delivery"
                    checked={deliveryMethod === 'standard'}
                    onChange={() => setDeliveryMethod('standard')}
                    className="accent-emerald-600"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {tt('checkout.standard')}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {tt('checkout.standardDesc')}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-slate-900">
                  {cartTotal > 500 ? tt('cart.freeOver') : '₹40'}
                </span>
              </label>

              <label
                className={`p-4 rounded-2xl border-2 flex items-center justify-between cursor-pointer transition-all ${
                  deliveryMethod === 'express'
                    ? 'border-emerald-600 bg-emerald-50/50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="delivery"
                    checked={deliveryMethod === 'express'}
                    onChange={() => setDeliveryMethod('express')}
                    className="accent-emerald-600"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <span>{tt('checkout.express')}</span>
                      <span className="text-[9px] bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded font-bold font-mono">
                        {tt('checkout.expressFast')}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {tt('checkout.expressDesc')}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-slate-900">₹80</span>
              </label>

              <label
                className={`p-4 rounded-2xl border-2 flex items-center justify-between cursor-pointer transition-all ${
                  deliveryMethod === 'pickup'
                    ? 'border-emerald-600 bg-emerald-50/50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="delivery"
                    checked={deliveryMethod === 'pickup'}
                    onChange={() => setDeliveryMethod('pickup')}
                    className="accent-emerald-600"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {tt('checkout.pickup')}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {tt('checkout.pickupDesc')}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-emerald-700">FREE</span>
              </label>
            </div>
          </div>

          {/* Section 3: Payment Method Selection */}
          <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-mono font-bold text-xs">
                3
              </div>
              <h2 className="font-extrabold text-base text-slate-900">
                {tt('checkout.paymentMethod')}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  id: 'UPI' as PaymentMethodType,
                  label: tt('checkout.upi') || 'UPI (Google Pay, PhonePe, Paytm, QR)',
                  sub: 'Instant settlement via dynamic QR or UPI ID',
                  icon: Smartphone,
                  badge: 'Fastest',
                },
                {
                  id: 'CARD' as PaymentMethodType,
                  label: tt('checkout.card') || 'Debit / Credit Card',
                  sub: 'Visa, Mastercard, RuPay with 256-bit TLS',
                  icon: CreditCard,
                  badge: 'Secure',
                },
                {
                  id: 'NET_BANKING' as PaymentMethodType,
                  label: tt('checkout.netbanking') || 'Net Banking',
                  sub: 'SBI, HDFC, ICICI, Axis & 50+ Indian banks',
                  icon: Building,
                },
                {
                  id: 'WALLET' as PaymentMethodType,
                  label: 'Digital Wallets',
                  sub: 'Paytm Wallet, PhonePe, Amazon Pay',
                  icon: Wallet,
                },
                {
                  id: 'COD' as PaymentMethodType,
                  label: tt('checkout.cod') || 'Cash on Delivery',
                  sub: 'Pay upon doorstep delivery after inspection',
                  icon: Banknote,
                  badge: 'Pay at Doorstep',
                },
                {
                  id: 'FARMER_DIRECT_UPI' as PaymentMethodType,
                  label: 'Farmer Direct UPI / QR',
                  sub: 'Pay to farmer verified UPI VPA/QR (reconciled via UTR)',
                  icon: Smartphone,
                  badge: 'Direct VPA',
                },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`p-4 rounded-2xl border-2 flex items-center justify-between cursor-pointer transition-all ${
                    paymentMethod === opt.id
                      ? 'border-emerald-600 bg-emerald-50/50 shadow-xs'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentMethod === opt.id}
                      onChange={() => setPaymentMethod(opt.id)}
                      className="accent-emerald-600"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <opt.icon className="w-3.5 h-3.5 text-emerald-700" />
                        <span>{opt.label}</span>
                        {opt.badge && (
                          <span className="text-[9px] font-mono font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5">{opt.sub}</p>
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-4 sticky top-24">
            <h3 className="font-extrabold text-base text-slate-900 pb-2 border-b border-slate-100">
              {tt('checkout.orderSummary', { count: cart.length })}
            </h3>

            <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
              {cart.map((item) => (
                <div key={item.productId} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 truncate pr-2">
                    <span className="font-bold text-slate-800 font-mono">{item.quantity}×</span>
                    <span className="truncate text-slate-700">{item.product.name}</span>
                  </div>
                  <span className="font-bold font-mono text-slate-900 shrink-0">
                    ₹{item.product.price * item.quantity}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
              <div className="flex justify-between">
                <span>{tt('cart.subtotal')}</span>
                <span className="font-bold text-slate-900 font-mono">₹{cartTotal}</span>
              </div>
              <div className="flex justify-between">
                <span>Delivery Fee</span>
                <span className="font-bold text-slate-900 font-mono">
                  {deliveryFee === 0 ? tt('cart.freeOver') : `₹${deliveryFee}`}
                </span>
              </div>
              {discountParam > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>{tt('cart.discount')}</span>
                  <span className="font-mono font-bold">-₹{discountParam}</span>
                </div>
              )}
              <div className="pt-3 border-t border-slate-200 flex justify-between items-baseline">
                <span className="text-sm font-black text-slate-900">{tt('checkout.totalPayable')}</span>
                <span className="text-2xl font-black text-emerald-800 font-mono">
                  ₹{finalAmount}
                </span>
              </div>
            </div>

            <button
              onClick={handleProceedToPayment}
              className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm tracking-wide shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all hover:scale-[1.01]"
            >
              <span>{tt('checkout.payAmount', { amount: finalAmount })}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="pt-3 border-t border-slate-100 space-y-2 text-[11px] text-slate-500">
              <div className="flex items-center gap-2 text-emerald-800 font-bold">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>256-Bit TLS Bank-Grade Encryption</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span>Polygon Amoy Blockchain Audit Trail</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span>Direct Farmer Settlement • 0% Intermediary Fee</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add Address Modal */}
      {showAddressModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">
                {tt('checkout.addNewAddress')}
              </h3>
              <button
                onClick={() => setShowAddressModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddNewAddress} className="pt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1">
                  {tt('checkout.addressFullName')}
                </label>
                <input
                  type="text"
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="Recipient Name"
                  className="w-full p-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1">
                  {tt('checkout.addressPhone')}
                </label>
                <input
                  type="tel"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full p-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1">
                  {tt('checkout.addressLine')}
                </label>
                <input
                  type="text"
                  required
                  value={newAddressLine}
                  onChange={(e) => setNewAddressLine(e.target.value)}
                  placeholder="Apartment, Street Name"
                  className="w-full p-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1">
                    {tt('checkout.addressCity')}
                  </label>
                  <input
                    type="text"
                    required
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    placeholder="Bengaluru"
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1">
                    {tt('checkout.addressDistrict')}
                  </label>
                  <input
                    type="text"
                    required
                    value={newDistrict}
                    onChange={(e) => setNewDistrict(e.target.value)}
                    placeholder="Bengaluru Urban"
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1">
                    {tt('checkout.addressState')}
                  </label>
                  <input
                    type="text"
                    required
                    value={newState}
                    onChange={(e) => setNewState(e.target.value)}
                    placeholder="Karnataka"
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1">
                    {tt('checkout.addressPincode')}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={newPincode}
                    onChange={(e) => setNewPincode(e.target.value)}
                    placeholder="560103"
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full mt-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md"
              >
                {tt('checkout.saveAddress')}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BuyerCheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto py-12 flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
        </div>
      }
    >
      <BuyerCheckoutContent />
    </Suspense>
  );
}

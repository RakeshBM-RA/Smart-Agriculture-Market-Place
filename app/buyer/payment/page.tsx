'use client';

import React, { useState, useEffect, Suspense, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Loader2,
  Smartphone,
  CreditCard,
  Building,
  Banknote,
  ArrowRight,
  Lock,
  QrCode,
  Wallet,
  ExternalLink,
  Copy,
  Check,
  FileCheck,
  Layers,
  ChevronRight,
  Info,
} from 'lucide-react';
import { useTranslation } from '@/lib/locales/translate';
import { useMarketplace } from '@/lib/context/MarketplaceContext';
import { PaymentMethodType } from '@/lib/types/marketplace';

interface BlockchainSuccessRecord {
  txHash: string;
  recordHash: string;
  blockNumber: number;
  isOnChain?: boolean;
  contractAddress: string;
  network: string;
  recordedAt: string;
}

const POPULAR_BANKS = [
  { code: 'SBI', name: 'State Bank of India', icon: '🏛️' },
  { code: 'HDFC', name: 'HDFC Bank', icon: '🏦' },
  { code: 'ICICI', name: 'ICICI Bank', icon: '🏧' },
  { code: 'AXIS', name: 'Axis Bank', icon: '🏛️' },
  { code: 'PNB', name: 'Punjab National Bank', icon: '🏦' },
  { code: 'KOTAK', name: 'Kotak Mahindra Bank', icon: '🏧' },
];

const DIGITAL_WALLETS = [
  { id: 'paytm', name: 'Paytm Wallet', icon: '📱' },
  { id: 'phonepe', name: 'PhonePe Wallet', icon: '⚡' },
  { id: 'amazonpay', name: 'Amazon Pay', icon: '📦' },
  { id: 'mobikwik', name: 'MobiKwik', icon: '💳' },
];

function BuyerPaymentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const addrId = searchParams.get('addrId') || '';
  const method = (searchParams.get('method') || 'standard') as 'standard' | 'express' | 'pickup';
  const initialPayType = (searchParams.get('payType') || 'UPI') as PaymentMethodType;
  const disc = Number(searchParams.get('disc') || '0');

  const { t: tt } = useTranslation();
  const { cart, cartTotal, savedAddresses, placeOrder, clearCart, user, authLoaded } = useMarketplace();

  const [idempotencyKey] = useState<string>(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? `ord-idem-${crypto.randomUUID()}`
      : `ord-idem-${Date.now()}`
  );
  const [activePaymentMethod, setActivePaymentMethod] = useState<PaymentMethodType>(initialPayType);
  const [paymentState, setPaymentState] = useState<'INITIAL' | 'PROCESSING' | 'SUCCESS' | 'FAILED'>('INITIAL');
  const [processingStep, setProcessingStep] = useState<string>('Initializing secure gateway session...');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Payment Result State
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [orderNumber, setOrderNumber] = useState<string>('');
  const [transactionReference, setTransactionReference] = useState<string>('');
  const [blockchainRecord, setBlockchainRecord] = useState<BlockchainSuccessRecord | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  // Delivery & Amounts
  const selectedAddr = savedAddresses.find((a) => a.id === addrId) || savedAddresses[0] || (user ? {
    id: 'addr-profile',
    fullName: user.name,
    phone: user.phone || '',
    addressLine: user.villageOrCity || user.district || '',
    villageOrCity: user.villageOrCity || '',
    district: user.district || '',
    state: user.state || '',
    pincode: user.pincode || '',
    isDefault: true,
  } : null);

  const deliveryFee = method === 'express' ? 80 : method === 'pickup' ? 0 : cartTotal > 500 ? 0 : 40;
  const finalAmount = Math.max(0, cartTotal + deliveryFee - disc);

  // UPI Method State
  const [selectedUpiApp, setSelectedUpiApp] = useState('GPay');
  const [upiVpa, setUpiVpa] = useState('');
  const [qrActive, setQrActive] = useState(true);
  const [qrSecondsLeft, setQrSecondsLeft] = useState(300);

  // Card Method State
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState(user?.name || '');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');

  // Net Banking State
  const [selectedBank, setSelectedBank] = useState('HDFC');

  // Wallet State
  const [selectedWallet, setSelectedWallet] = useState('paytm');

  // Farmer Direct UPI UTR State
  const [directUtrRef, setDirectUtrRef] = useState('');
  const [directFarmerPayInfo, setDirectFarmerPayInfo] = useState<{
    upiId?: string | null;
    qrCodeUrl?: string | null;
    accountHolderName?: string | null;
  } | null>(null);
  const [directUpiUri, setDirectUpiUri] = useState<string>('');

  // QR Code countdown
  useEffect(() => {
    if (paymentState !== 'INITIAL') return;
    const interval = setInterval(() => {
      setQrSecondsLeft((prev) => (prev > 1 ? prev - 1 : 300));
    }, 1000);
    return () => clearInterval(interval);
  }, [paymentState]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  // Main Payment Execution Function
  const handleAuthorizePayment = async (forceFail = false) => {
    if (isSubmitting) return;

    if (!cart || cart.length === 0) {
      setErrorMessage('Your shopping cart is currently empty. Please select products from the marketplace before checking out.');
      setPaymentState('FAILED');
      return;
    }

    if (!selectedAddr || !selectedAddr.addressLine) {
      setErrorMessage('Please provide a valid delivery address before proceeding with your order.');
      setPaymentState('FAILED');
      return;
    }

    setIsSubmitting(true);
    setPaymentState('PROCESSING');
    setErrorMessage('');

    try {
      setProcessingStep(
        activePaymentMethod === 'COD'
          ? '1/2: Validating delivery address & preparing Cash on Delivery order...'
          : '1/3: Validating cart pricing & creating verified order in database...'
      );

      if (!user) {
        setErrorMessage('Please sign in to your buyer account before completing payment.');
        setPaymentState('FAILED');
        setIsSubmitting(false);
        return;
      }

      // Step 1: Call /api/payment/create-order
      const createOrderRes = await fetch('/api/payment/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buyerId: user.id,
          buyerEmail: user.email,
          buyerName: selectedAddr.fullName || user.name,
          buyerPhone: selectedAddr.phone || user.phone || '',
          idempotencyKey,
          items: cart.map((c) => ({
            productId: c.productId,
            productName: c.product.name,
            quantity: c.quantity,
            price: c.product.price,
            unit: c.product.unit,
            farmerId: c.product.farmerId,
          })),
          subtotal: cartTotal,
          deliveryFee,
          discount: disc,
          totalAmount: finalAmount,
          currency: 'INR',
          paymentMethod: activePaymentMethod,
          utrReference: activePaymentMethod === 'FARMER_DIRECT_UPI' ? directUtrRef.trim() || undefined : undefined,
          deliveryAddress: {
            fullName: selectedAddr.fullName,
            phone: selectedAddr.phone,
            addressLine: selectedAddr.addressLine,
            villageOrCity: selectedAddr.villageOrCity,
            district: selectedAddr.district,
            state: selectedAddr.state,
            pincode: selectedAddr.pincode,
          },
          deliveryMethodId: method,
        }),
      });

      const orderData = await createOrderRes.json();

      if (!createOrderRes.ok || !orderData.success) {
        throw new Error(
          orderData.error ||
            (activePaymentMethod === 'COD'
              ? 'Failed to create Cash on Delivery order in database.'
              : 'Failed to initialize payment gateway order.')
        );
      }

      setOrderNumber(orderData.orderNumber);

      // 1. Dedicated Cash On Delivery Path (PENDING_COD)
      if (orderData.isCod) {
        setProcessingStep('2/2: Recording Cash on Delivery order in MySQL & audit ledger (PENDING_COD)...');
        const ctxOrder = placeOrder({
          address: selectedAddr,
          methodId: method,
          paymentMethod: 'COD',
          discount: disc,
          orderId: `ord-${orderData.orderId}`,
          orderNumber: orderData.orderNumber,
          transactionReference: orderData.transactionReference,
          blockchainTxHash: orderData.blockchainRecord?.txHash,
          blockchainRecordHash: orderData.blockchainRecord?.recordHash,
          blockNumber: orderData.blockchainRecord?.blockNumber,
          paymentStatus: 'PENDING_COD',
        });

        setCreatedOrderId(ctxOrder.id);
        setTransactionReference(orderData.transactionReference);
        setBlockchainRecord(orderData.blockchainRecord);
        setPaymentState('SUCCESS');
        clearCart();
        return;
      }

      // 2. Farmer Direct UPI/QR Path (PENDING_VERIFICATION until farmer/admin reconciles UTR)
      if (orderData.isDirectUpi) {
        setDirectFarmerPayInfo(orderData.farmerPaymentInfo || null);
        setDirectUpiUri(orderData.upiQrString || '');
        const ctxOrder = placeOrder({
          address: selectedAddr,
          methodId: method,
          paymentMethod: 'FARMER_DIRECT_UPI',
          discount: disc,
          orderId: `ord-${orderData.orderId}`,
          orderNumber: orderData.orderNumber,
          transactionReference: orderData.transactionReference,
          blockchainTxHash: orderData.blockchainRecord?.txHash,
          blockchainRecordHash: orderData.blockchainRecord?.recordHash,
          blockNumber: orderData.blockchainRecord?.blockNumber,
          paymentStatus: 'PENDING_VERIFICATION',
        });

        setCreatedOrderId(ctxOrder.id);
        setTransactionReference(orderData.transactionReference);
        setBlockchainRecord(orderData.blockchainRecord);
        setPaymentState('SUCCESS');
        clearCart();
        return;
      }

      // 3. Real Razorpay Checkout Flow (requires Razorpay keys on server + Checkout SDK)
      if (orderData.gateway !== 'razorpay' || !orderData.keyId) {
        throw new Error(
          'Razorpay Test/Live keys are not configured on this server. Please choose Cash on Delivery (COD) or configure RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET.'
        );
      }

      setProcessingStep('2/3: Opening verified Razorpay Checkout...');

      const rzpResponse = await new Promise<{
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.async = true;
        script.onload = () => {
          const RazorpayCtor = (window as any).Razorpay;
          if (!RazorpayCtor) {
            reject(new Error('Razorpay Checkout SDK could not initialize.'));
            return;
          }
          const rzp = new RazorpayCtor({
            key: orderData.keyId,
            amount: Math.round(orderData.amount * 100),
            currency: orderData.currency || 'INR',
            name: 'AgriSmart Direct Marketplace',
            description: `Order #${orderData.orderNumber}`,
            order_id: orderData.gatewayOrderId,
            prefill: {
              name: selectedAddr.fullName || user.name,
              email: user.email,
              contact: selectedAddr.phone || user.phone || '',
            },
            theme: { color: '#059669' },
            handler: (resp: any) => resolve(resp),
            modal: {
              ondismiss: () => reject(new Error('Payment window closed by buyer before completion.')),
            },
          });
          rzp.open();
        };
        script.onerror = () => reject(new Error('Failed to load Razorpay Checkout script.'));
        document.body.appendChild(script);
      });

      setProcessingStep('3/3: Verifying Razorpay signature server-side & recording settlement...');

      const verifyRes = await fetch('/api/payment/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: orderData.orderId,
          orderNumber: orderData.orderNumber,
          gatewayOrderId: rzpResponse.razorpay_order_id || orderData.gatewayOrderId,
          gatewayPaymentId: rzpResponse.razorpay_payment_id,
          gatewaySignature: rzpResponse.razorpay_signature,
          paymentMethod: activePaymentMethod,
          subMethod: activePaymentMethod,
          upiVpa: activePaymentMethod === 'UPI' ? upiVpa : undefined,
          bankName: activePaymentMethod === 'NET_BANKING' ? selectedBank : undefined,
          walletProvider: activePaymentMethod === 'WALLET' ? selectedWallet : undefined,
        }),
      });

      const verifyData = await verifyRes.json();
      if (!verifyRes.ok || !verifyData.success) {
        throw new Error(verifyData.error || 'Server payment signature verification failed');
      }

      const ctxOrder = placeOrder({
        address: selectedAddr,
        methodId: method,
        paymentMethod: activePaymentMethod,
        discount: disc,
        orderId: `ord-${orderData.orderId}`,
        orderNumber: orderData.orderNumber,
        transactionReference: verifyData.transactionReference,
        blockchainTxHash: verifyData.blockchainRecord?.txHash,
        blockchainRecordHash: verifyData.blockchainRecord?.recordHash,
        blockNumber: verifyData.blockchainRecord?.blockNumber,
        paymentStatus: 'PAID',
      });

      setCreatedOrderId(ctxOrder.id);
      setTransactionReference(verifyData.transactionReference);
      setBlockchainRecord(verifyData.blockchainRecord);
      setPaymentState('SUCCESS');
      clearCart();
    } catch (err: any) {
      console.error('Payment processing error:', err);
      setErrorMessage(err.message || 'Payment authorization failed');
      setPaymentState('FAILED');
    } finally {
      setIsSubmitting(false);
    }
  };

  const minutes = Math.floor(qrSecondsLeft / 60);
  const seconds = qrSecondsLeft % 60;
  const timerFormatted = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

  if (authLoaded && !user) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <h2 className="text-xl font-black text-slate-900">Sign In Required for Payment</h2>
        <p className="text-xs text-slate-500">
          Please sign in to complete payment and record your order in MySQL &amp; Polygon Amoy Ledger.
        </p>
        <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">
          Sign In to Continue
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-6 sm:py-10 space-y-6 animate-in fade-in duration-300">
      {/* Top Security Header */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white shadow-lg flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
            <Lock className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-sm font-bold flex items-center gap-2">
              <span>AgriSmart Gateway & Blockchain Escrow</span>
              <span className="text-[10px] font-mono bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-500/30">
                Polygon Amoy
              </span>
            </h2>
            <p className="text-[11px] text-slate-300">
              Zero Middlemen Margin • Direct Farmer Settlement • Immutable Ledger
            </p>
          </div>
        </div>
        <div className="hidden sm:flex flex-col items-end">
          <span className="text-xs text-slate-300 font-mono">Amount Payable</span>
          <span className="text-lg font-black font-mono text-emerald-400">₹{finalAmount}</span>
        </div>
      </div>

      {paymentState === 'INITIAL' && (
        <div className="space-y-6">
          {/* Payment Method Selector Tabs */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 p-1.5 bg-slate-100 rounded-2xl border border-slate-200">
            {[
              { id: 'COD' as PaymentMethodType, label: 'COD', icon: Banknote },
              { id: 'FARMER_DIRECT_UPI' as PaymentMethodType, label: 'Direct UPI', icon: QrCode },
              { id: 'UPI' as PaymentMethodType, label: 'UPI', icon: Smartphone },
              { id: 'CARD' as PaymentMethodType, label: 'Card', icon: CreditCard },
              { id: 'NET_BANKING' as PaymentMethodType, label: 'NetBanking', icon: Building },
              { id: 'WALLET' as PaymentMethodType, label: 'Wallets', icon: Wallet },
            ].map((tab) => {
              const isActive = activePaymentMethod === tab.id;
              const IconComp = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActivePaymentMethod(tab.id)}
                  className={`py-2.5 px-2 rounded-xl text-xs font-bold transition-all flex flex-col items-center gap-1 ${
                    isActive
                      ? 'bg-white text-emerald-800 shadow-sm border border-emerald-200/80 ring-1 ring-emerald-500/20'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                  }`}
                >
                  <IconComp className={`w-4 h-4 ${isActive ? 'text-emerald-600' : 'text-slate-500'}`} />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Form Content Cards */}
          <div className="p-6 sm:p-8 rounded-3xl bg-white border border-slate-200 shadow-xl space-y-6">
            {/* 0. Farmer Direct UPI / QR Payment Mode */}
            {activePaymentMethod === 'FARMER_DIRECT_UPI' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <QrCode className="w-5 h-5 text-teal-600" />
                    <h3 className="font-extrabold text-sm text-slate-900">Farmer Direct UPI / QR Settlement</h3>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-teal-700 bg-teal-50 px-2.5 py-1 rounded-full border border-teal-200">
                    Reconciled via UTR
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  Pay directly to the registered farmer&apos;s verified UPI ID or QR (displayed on confirmation once placed). For your safety, payments remain{' '}
                  <strong className="font-mono text-amber-800">PENDING_VERIFICATION</strong> until the UTR transaction reference is verified against settlement records.
                </p>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    UTR / UPI Reference Number (Optional now, or enter after transfer)
                  </label>
                  <input
                    type="text"
                    value={directUtrRef}
                    onChange={(e) => setDirectUtrRef(e.target.value)}
                    placeholder="e.g. 634012345678"
                    className="w-full p-3 rounded-xl border border-slate-200 font-mono text-xs font-bold focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>
            )}

            {/* 1. UPI Payment Mode (Razorpay Gateway) */}
            {activePaymentMethod === 'UPI' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-5 h-5 text-emerald-600" />
                    <h3 className="font-extrabold text-sm text-slate-900">UPI Instant Payment (Razorpay Checkout)</h3>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                    Zero Surcharge
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 space-y-2">
                  <p className="font-semibold">
                    Pay ₹{finalAmount} via Google Pay, PhonePe, Paytm, or BHIM through server-verified Razorpay Checkout.
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Requires live/sandbox <code className="font-mono bg-white px-1 rounded">RAZORPAY_KEY_ID</code> &amp; <code className="font-mono bg-white px-1 rounded">RAZORPAY_KEY_SECRET</code> configured on server; otherwise select COD or Direct UPI.
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase font-mono">
                    Preferred UPI App
                  </label>
                  <div className="grid grid-cols-4 gap-2 text-xs">
                    {[
                      { name: 'GPay', tag: 'Google Pay' },
                      { name: 'PhonePe', tag: 'PhonePe UPI' },
                      { name: 'Paytm', tag: 'Paytm UPI' },
                      { name: 'BHIM', tag: 'BHIM NPCI' },
                    ].map((app) => (
                      <button
                        key={app.name}
                        type="button"
                        onClick={() => setSelectedUpiApp(app.name)}
                        className={`p-3 rounded-2xl border text-center font-bold font-mono transition-all ${
                          selectedUpiApp === app.name
                            ? 'border-emerald-600 bg-emerald-50/70 text-emerald-900 ring-2 ring-emerald-500/20 shadow-xs'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-sm">{app.name}</div>
                        <div className="text-[9px] text-slate-400 mt-0.5">{app.tag}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 2. CARD Payment Mode */}
            {activePaymentMethod === 'CARD' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-emerald-600" />
                    <h3 className="font-extrabold text-sm text-slate-900">Debit or Credit Card</h3>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 font-mono font-bold">
                    <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">Visa</span>
                    <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">Mastercard</span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">RuPay</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1">
                      Card Number
                    </label>
                    <input
                      type="text"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      placeholder="4532 •••• •••• 8912"
                      className="w-full p-3 rounded-xl border border-slate-200 text-xs font-mono tracking-wider focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1">
                      Cardholder Full Name
                    </label>
                    <input
                      type="text"
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value)}
                      placeholder="Name as printed on card"
                      className="w-full p-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1">
                        Expiry Date
                      </label>
                      <input
                        type="text"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        placeholder="MM/YY"
                        className="w-full p-3 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase font-mono mb-1">
                        CVV / CVC
                      </label>
                      <input
                        type="password"
                        maxLength={4}
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value)}
                        placeholder="•••"
                        className="w-full p-3 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Card credentials are processed via PCI-DSS tokenized vault. We never store raw CVV or PIN.</span>
                  </div>
                </div>
              </div>
            )}

            {/* 3. NET_BANKING Payment Mode */}
            {activePaymentMethod === 'NET_BANKING' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Building className="w-5 h-5 text-emerald-600" />
                    <h3 className="font-extrabold text-sm text-slate-900">Net Banking</h3>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">50+ Banks Supported</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {POPULAR_BANKS.map((b) => (
                    <button
                      key={b.code}
                      type="button"
                      onClick={() => setSelectedBank(b.code)}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        selectedBank === b.code
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500/20 font-bold'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xl mb-1">{b.icon}</div>
                      <div className="text-xs font-bold truncate">{b.code}</div>
                      <div className="text-[10px] text-slate-500 truncate">{b.name}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 4. WALLET Payment Mode */}
            {activePaymentMethod === 'WALLET' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Wallet className="w-5 h-5 text-emerald-600" />
                    <h3 className="font-extrabold text-sm text-slate-900">Digital Wallets</h3>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-700">Instant One-Click</span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {DIGITAL_WALLETS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setSelectedWallet(w.id)}
                      className={`p-4 rounded-2xl border text-left transition-all ${
                        selectedWallet === w.id
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500/20 font-bold'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-2xl mb-1">{w.icon}</div>
                      <div className="text-xs font-bold">{w.name}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">Linked Mobile Account</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 5. COD Payment Mode */}
            {activePaymentMethod === 'COD' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Banknote className="w-5 h-5 text-emerald-600" />
                    <h3 className="font-extrabold text-sm text-slate-900">Cash on Delivery (COD)</h3>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                    Pay at Doorstep
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200 text-amber-900 space-y-2 text-xs">
                  <p className="font-bold">
                    You can pay using Cash or UPI QR to our delivery executive when your fresh produce arrives.
                  </p>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    This order will be registered on the <strong>Polygon Amoy Blockchain Ledger</strong> under status{' '}
                    <span className="font-mono font-bold bg-amber-200/60 px-1 py-0.5 rounded">PENDING_COD</span>. Upon delivery confirmation by the driver, the ledger status will automatically update to{' '}
                    <span className="font-mono font-bold bg-emerald-200/60 px-1 py-0.5 rounded">CONFIRMED</span>.
                  </p>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleAuthorizePayment(false)}
                className={`w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm tracking-wide shadow-xl shadow-emerald-600/25 flex items-center justify-center gap-2 transition-all hover:scale-[1.01] ${
                  isSubmitting ? 'opacity-70 cursor-not-allowed' : ''
                }`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Processing Order...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-5 h-5" />
                    <span>
                      {activePaymentMethod === 'COD'
                        ? `Confirm COD Order (₹${finalAmount})`
                        : `Authorize & Pay ₹${finalAmount}`}
                    </span>
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-end pt-1">
                <Link
                  href="/buyer/checkout"
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors"
                >
                  ← Return to Checkout
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PROCESSING STATE */}
      {paymentState === 'PROCESSING' && (
        <div className="p-8 sm:p-12 rounded-3xl bg-white border border-slate-200 shadow-xl text-center space-y-6 animate-in fade-in">
          <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
            <Loader2 className="w-20 h-20 text-emerald-600 animate-spin" />
            <ShieldCheck className="w-8 h-8 text-emerald-700 absolute" />
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-black text-slate-900">
              {activePaymentMethod === 'COD' ? 'Creating Cash on Delivery Order' : 'Processing Your Payment'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto font-medium">
              {processingStep}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left max-w-md mx-auto space-y-2 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>TLS 1.3 256-bit secure gateway channel</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Atomic ACID MySQL database transaction</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Immutable Polygon Amoy Smart Contract Ledger audit entry</span>
            </div>
          </div>
        </div>
      )}

      {/* SUCCESS STATE */}
      {paymentState === 'SUCCESS' && (
        <div className="p-6 sm:p-10 rounded-3xl bg-white border border-emerald-200 shadow-xl space-y-6 animate-in zoom-in-95">
          <div className="text-center space-y-2">
            <div className="w-20 h-20 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/10">
              <CheckCircle2 className="w-12 h-12 stroke-[2.5]" />
            </div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              {activePaymentMethod === 'COD'
                ? 'ORDER CONFIRMED (CASH ON DELIVERY)'
                : activePaymentMethod === 'FARMER_DIRECT_UPI'
                ? 'ORDER RECORDED — AWAITING UPI RECONCILIATION'
                : 'PAYMENT VERIFIED'}
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
              {activePaymentMethod === 'COD'
                ? `Order Confirmed: ₹${finalAmount}`
                : activePaymentMethod === 'FARMER_DIRECT_UPI'
                ? `Direct UPI Instructions: ₹${finalAmount}`
                : `₹${finalAmount} Successfully Processed`}
            </h2>
            <div className="text-xs text-slate-500 space-y-1">
              <div>
                Order Number: <strong className="font-mono text-slate-800">{orderNumber}</strong> • Method:{' '}
                <strong className="font-mono text-slate-800">{activePaymentMethod}</strong>
              </div>
              {activePaymentMethod === 'COD' && (
                <div className="pt-1">
                  <span className="font-mono bg-amber-100 text-amber-900 px-2.5 py-1 rounded-md text-[11px] font-bold border border-amber-200">
                    Amount Payable at Delivery: ₹{finalAmount} (Status: PENDING_COD)
                  </span>
                </div>
              )}
              {activePaymentMethod === 'FARMER_DIRECT_UPI' && directFarmerPayInfo && (
                <div className="mt-3 p-4 rounded-2xl bg-teal-50 border border-teal-200 text-left max-w-md mx-auto space-y-2">
                  <div className="text-xs font-extrabold text-teal-950">Verified Farmer Payment Destination:</div>
                  {directFarmerPayInfo.upiId && (
                    <div className="text-xs font-mono font-bold text-teal-900">
                      UPI ID: {directFarmerPayInfo.upiId}
                    </div>
                  )}
                  {directFarmerPayInfo.qrCodeUrl && (
                    <img
                      src={directFarmerPayInfo.qrCodeUrl}
                      alt="Farmer UPI QR"
                      className="w-36 h-36 mx-auto rounded-xl border border-teal-200 bg-white p-1"
                    />
                  )}
                  {directUpiUri && (
                    <a
                      href={directUpiUri}
                      className="block text-center py-2 px-3 rounded-xl bg-teal-600 text-white text-xs font-bold"
                    >
                      Open in UPI App
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Blockchain Audit Card */}
          {blockchainRecord && (
            <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-50/70 via-teal-50/40 to-slate-50 border border-emerald-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-emerald-200/60">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-700" />
                  <span className="font-extrabold text-xs text-emerald-900 uppercase font-mono tracking-wide">
                    Polygon Amoy Blockchain Ledger Record
                  </span>
                </div>
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                  activePaymentMethod === 'COD'
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                }`}>
                  {activePaymentMethod === 'COD' ? 'PENDING_COD LEDGER AUDIT' : 'IMMUTABLE AUDIT TRAIL'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-mono uppercase text-slate-400 block">Transaction Reference</span>
                  <span className="font-mono font-bold text-slate-800 select-all">{transactionReference}</span>
                </div>

                <div>
                  <span className="text-[10px] font-mono uppercase text-slate-400 block">Blockchain Status</span>
                  <span className="font-mono font-bold text-emerald-800">
                    {blockchainRecord.isOnChain && blockchainRecord.blockNumber > 0
                      ? `On-Chain Block #${blockchainRecord.blockNumber}`
                      : 'Off-Chain Keccak256 Audit (Signer Unset)'}
                  </span>
                </div>

                {blockchainRecord.txHash ? (
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase text-slate-400 block">Blockchain Tx Hash</span>
                      <button
                        onClick={() => copyToClipboard(blockchainRecord.txHash)}
                        className="text-[11px] text-emerald-700 hover:text-emerald-900 flex items-center gap-1 font-bold"
                      >
                        {copiedHash ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedHash ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <div className="font-mono text-[11px] text-slate-700 truncate bg-white/80 p-2 rounded-xl border border-slate-200 mt-1 flex items-center justify-between">
                      <span className="truncate">{blockchainRecord.txHash}</span>
                      {blockchainRecord.isOnChain && (
                        <a
                          href={`https://amoy.polygonscan.com/tx/${blockchainRecord.txHash}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-700 hover:text-emerald-900 shrink-0 ml-2"
                          title="View on PolygonScan"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ) : null}

                <div className="sm:col-span-2">
                  <span className="text-[10px] font-mono uppercase text-slate-400 block">Record Integrity Hash (keccak256)</span>
                  <div className="font-mono text-[10px] text-slate-600 truncate bg-white/80 p-1.5 rounded-lg border border-slate-200 mt-0.5">
                    {blockchainRecord.recordHash}
                  </div>
                </div>

                {activePaymentMethod === 'COD' && (
                  <div className="sm:col-span-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
                    ℹ️ <strong>Cash on Delivery Blockchain Notice:</strong> This transaction is currently recorded as <strong>PENDING_COD</strong> on Polygon Amoy. Once our delivery executive verifies and collects payment at your doorstep, the on-chain status will be permanently updated to <strong>CONFIRMED</strong>.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Action Navigation */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <Link
              href={`/verify-transaction?txRef=${encodeURIComponent(transactionReference || orderNumber)}`}
              className="py-3.5 rounded-2xl bg-white border-2 border-emerald-600 text-emerald-800 hover:bg-emerald-50 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all"
            >
              <FileCheck className="w-4 h-4 text-emerald-700" />
              <span>Verify on Blockchain Ledger</span>
            </Link>

            <button
              onClick={() => router.push(`/buyer/orders/${createdOrderId || 'ord-101'}/confirmation`)}
              className="py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm tracking-wide shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all hover:scale-[1.01]"
            >
              <span>View Order Confirmation</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* FAILED STATE */}
      {paymentState === 'FAILED' && (
        <div className="p-8 sm:p-10 rounded-3xl bg-white border border-rose-200 shadow-xl text-center space-y-6 animate-in zoom-in-95">
          <div className="w-16 h-16 rounded-3xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto shadow-md">
            <AlertTriangle className="w-10 h-10 stroke-[2.5]" />
          </div>

          <div className="space-y-1">
            <span className="text-[10px] font-mono uppercase bg-rose-50 text-rose-800 px-2.5 py-0.5 rounded-full font-bold">
              {activePaymentMethod === 'COD' ? 'ORDER_CREATION_FAILED' : 'AUTH_DECLINED'}
            </span>
            <h2 className="text-2xl font-black text-slate-900 mt-2">
              {activePaymentMethod === 'COD' ? 'Could Not Place COD Order' : 'Payment Authorization Failed'}
            </h2>
            <p className="text-xs text-rose-700 max-w-sm mx-auto">
              {errorMessage ||
                (activePaymentMethod === 'COD'
                  ? 'We were unable to create your Cash on Delivery order. Please check your delivery address and cart items, then try again.'
                  : 'Your issuing bank or payment gateway declined this transaction. No funds were debited.')}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 text-left max-w-md mx-auto space-y-1">
            <div className="font-bold text-slate-800 mb-1">Common troubleshooting tips:</div>
            {activePaymentMethod === 'COD' ? (
              <>
                <div>• Ensure your delivery address and contact phone number are complete.</div>
                <div>• Verify that all selected products are available for dispatch.</div>
                <div>• You can also choose an instant UPI or Card payment method.</div>
              </>
            ) : (
              <>
                <div>• Check your UPI app PIN, card CVV, or daily transaction limit.</div>
                <div>• Try switching to another UPI app or select Cash on Delivery.</div>
                <div>• Ensure your internet connection is stable.</div>
              </>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto">
            <button
              onClick={() => {
                setErrorMessage('');
                setPaymentState('INITIAL');
              }}
              className="flex-1 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm tracking-wide shadow-md flex items-center justify-center gap-2 transition-all"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{activePaymentMethod === 'COD' ? 'Retry Order Placement' : 'Retry Payment'}</span>
            </button>

            <Link
              href="/buyer/checkout"
              className="flex-1 py-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs sm:text-sm flex items-center justify-center transition-all"
            >
              Change Method
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BuyerPaymentPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-md mx-auto py-16 flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
        </div>
      }
    >
      <BuyerPaymentContent />
    </Suspense>
  );
}

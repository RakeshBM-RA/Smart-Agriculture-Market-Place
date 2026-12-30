'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Building,
  Plus,
  Edit2,
  QrCode,
  CheckCircle2,
  Eye,
  Trash2,
  Check,
  Copy,
  AlertCircle,
  X,
  Lock,
  Upload,
  CheckCheck,
  RefreshCw,
  ShieldCheck,
  Search,
} from 'lucide-react';
import { suggestIndianBanks } from '@/lib/data/indianBanks';

export interface BankAccount {
  id: number;
  farmer_id: number;
  account_holder_name: string;
  bank_name: string;
  account_number_masked: string;
  ifsc_code: string;
  branch_name: string;
  account_type: 'Savings' | 'Current';
  upi_id?: string | null;
  qr_code_url?: string | null;
  is_primary: number;
  verification_status: string;
  created_at?: string;
}

interface IfscDetails {
  found: boolean;
  ifsc: string;
  bank?: string;
  branch?: string;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  error?: string;
}

export function BankSettlementSettings() {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [primaryAccount, setPrimaryAccount] = useState<BankAccount | null>(null);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'ADD' | 'EDIT'>('ADD');
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isViewQrModalOpen, setIsViewQrModalOpen] = useState(false);
  const [isConfirmingSave, setIsConfirmingSave] = useState(false);

  // Form Fields
  const [accountHolderName, setAccountHolderName] = useState('');
  const [bankName, setBankName] = useState('');
  const [showBankSuggestions, setShowBankSuggestions] = useState(false);
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [accountType, setAccountType] = useState<'Savings' | 'Current'>('Savings');
  const [upiId, setUpiId] = useState('');
  const [editingAccountId, setEditingAccountId] = useState<number | null>(null);

  // IFSC Lookup State
  const [ifscLoading, setIfscLoading] = useState(false);
  const [ifscInfo, setIfscInfo] = useState<IfscDetails | null>(null);

  // QR Upload State
  const [qrPreview, setQrPreview] = useState<string | null>(null);
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [isUploadingQr, setIsUploadingQr] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Toasts & UI feedback
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [isSubmittingAccount, setIsSubmittingAccount] = useState(false);
  const [verifyingId, setVerifyingId] = useState<number | null>(null);

  const showSuccess = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 4000);
  };
  const showError = (msg: string) => {
    setErrorToast(msg);
    setTimeout(() => setErrorToast(null), 5000);
  };

  const loadPaymentAccounts = async () => {
    try {
      setLoadingAccounts(true);
      setAuthError(null);
      const res = await fetch('/api/farmer/payment-account', { credentials: 'include', cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        setAuthError(json.error || 'Sign in with a Farmer account to manage settlement accounts.');
        setAccounts([]);
        setPrimaryAccount(null);
        return;
      }
      if (Array.isArray(json.accounts)) {
        setAccounts(json.accounts);
        const prim = json.accounts.find((a: BankAccount) => a.is_primary === 1) || json.accounts[0] || null;
        setPrimaryAccount(prim);
      }
    } catch (err) {
      console.error('Error fetching payment accounts:', err);
    } finally {
      setLoadingAccounts(false);
    }
  };

  useEffect(() => {
    loadPaymentAccounts();
  }, []);

  const handleIfscLookup = async (rawCode?: string) => {
    const code = String(rawCode ?? ifscCode).trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(code)) {
      setIfscInfo({ found: false, ifsc: code, error: 'Enter valid 11-character IFSC code (e.g. SBIN0040182).' });
      return;
    }

    setIfscLoading(true);
    try {
      const res = await fetch(`/api/bank/ifsc?code=${encodeURIComponent(code)}`, { cache: 'no-store' });
      const data: IfscDetails = await res.json();
      setIfscInfo(data);
      if (data.found) {
        if (data.bank) setBankName(data.bank);
        const fullBranch = [data.branch, data.district, data.state].filter(Boolean).join(', ');
        if (fullBranch) setBranchName(fullBranch);
      }
    } catch {
      setIfscInfo({ found: false, ifsc: code, error: 'IFSC lookup unavailable — please enter branch manually.' });
    } finally {
      setIfscLoading(false);
    }
  };

  const handleOpenAddModal = () => {
    setModalMode('ADD');
    setEditingAccountId(null);
    setAccountHolderName('');
    setBankName('');
    setAccountNumber('');
    setConfirmAccountNumber('');
    setIfscCode('');
    setBranchName('');
    setAccountType('Savings');
    setUpiId('');
    setIfscInfo(null);
    setFormError(null);
    setIsConfirmingSave(false);
    setIsAccountModalOpen(true);
  };

  const handleOpenEditModal = (acc?: BankAccount) => {
    const target = acc || primaryAccount;
    if (!target) {
      handleOpenAddModal();
      return;
    }
    setModalMode('EDIT');
    setEditingAccountId(target.id);
    setAccountHolderName(target.account_holder_name);
    setBankName(target.bank_name);
    setAccountNumber(target.account_number_masked);
    setConfirmAccountNumber(target.account_number_masked);
    setIfscCode(target.ifsc_code);
    setBranchName(target.branch_name || '');
    setAccountType(target.account_type || 'Savings');
    setUpiId(target.upi_id || '');
    setIfscInfo(null);
    setFormError(null);
    setIsConfirmingSave(false);
    setIsAccountModalOpen(true);
  };

  const validateBankForm = (): boolean => {
    if (!accountHolderName.trim() || accountHolderName.trim().length < 2) {
      setFormError('Account Holder Full Name must be at least 2 characters.');
      return false;
    }
    if (!bankName.trim() || bankName.trim().length < 2) {
      setFormError('Please select or enter a Bank Name.');
      return false;
    }
    if (modalMode === 'ADD' || !accountNumber.includes('•')) {
      const cleanAcc = accountNumber.trim();
      if (!/^\d{9,18}$/.test(cleanAcc)) {
        setFormError('Bank Account Number must be 9 to 18 numeric digits.');
        return false;
      }
      if (cleanAcc !== confirmAccountNumber.trim()) {
        setFormError('Account Number and Confirm Account Number do not match.');
        return false;
      }
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode.trim().toUpperCase())) {
      setFormError('Invalid IFSC format. Must be 11 characters (e.g. SBIN0040182).');
      return false;
    }
    if (upiId.trim() && !/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z0-9.\-_]{2,64}$/.test(upiId.trim())) {
      setFormError('Invalid UPI ID format (e.g. name@okhdfcbank).');
      return false;
    }
    setFormError(null);
    return true;
  };

  const handleConfirmSaveAccount = async () => {
    setIsSubmittingAccount(true);
    setFormError(null);
    try {
      const endpoint = '/api/farmer/payment-account';
      const method = modalMode === 'ADD' ? 'POST' : 'PUT';
      const payload =
        modalMode === 'ADD'
          ? {
              accountHolderName: accountHolderName.trim(),
              bankName: bankName.trim(),
              accountNumber: accountNumber.trim(),
              confirmAccountNumber: confirmAccountNumber.trim(),
              ifscCode: ifscCode.trim().toUpperCase(),
              branchName: branchName.trim(),
              accountType,
              upiId: upiId.trim().toLowerCase() || null,
              isPrimary: true,
            }
          : {
              id: editingAccountId,
              accountHolderName: accountHolderName.trim(),
              bankName: bankName.trim(),
              accountNumber: accountNumber.includes('•') ? undefined : accountNumber.trim(),
              confirmAccountNumber: confirmAccountNumber.includes('•') ? undefined : confirmAccountNumber.trim(),
              ifscCode: ifscCode.trim().toUpperCase(),
              branchName: branchName.trim(),
              accountType,
              upiId: upiId.trim().toLowerCase() || null,
              confirmed: true,
            };

      const res = await fetch(endpoint, {
        method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to save bank settlement details.');
      }
      await loadPaymentAccounts();
      setIsAccountModalOpen(false);
      setIsConfirmingSave(false);
      showSuccess(json.message || 'Bank settlement account saved securely.');
    } catch (err: any) {
      setFormError(err.message || 'Unable to save details.');
      setIsConfirmingSave(false);
    } finally {
      setIsSubmittingAccount(false);
    }
  };

  const handleSetPrimary = async (accountId: number) => {
    try {
      const res = await fetch('/api/farmer/payment-account/set-primary', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Update failed');
      await loadPaymentAccounts();
      showSuccess('Preferred settlement account updated.');
    } catch (err: any) {
      showError(err.message);
    }
  };

  const handleVerifyAccount = async (accountId: number) => {
    setVerifyingId(accountId);
    try {
      const res = await fetch('/api/farmer/payment-account/verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId }),
      });
      const json = await res.json();
      await loadPaymentAccounts();
      if (res.ok && json.success) {
        showSuccess(json.message || 'Bank account IFSC verified.');
      } else {
        showError(json.error || 'Verification check did not pass.');
      }
    } catch {
      showError('Failed to verify bank account details.');
    } finally {
      setVerifyingId(null);
    }
  };

  const handleUploadQrSubmit = async () => {
    if (!qrFile) return;
    setIsUploadingQr(true);
    try {
      const fd = new FormData();
      fd.append('file', qrFile);
      if (primaryAccount?.id) fd.append('accountId', String(primaryAccount.id));
      const res = await fetch('/api/farmer/payment-account/upload-qr', {
        method: 'POST',
        credentials: 'include',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'QR upload failed');
      await loadPaymentAccounts();
      setIsQrModalOpen(false);
      setQrFile(null);
      setQrPreview(null);
      showSuccess('Farmer UPI QR uploaded and saved.');
    } catch (err: any) {
      showError(err.message || 'QR upload failed');
    } finally {
      setIsUploadingQr(false);
    }
  };

  const handleRemoveQr = async () => {
    if (!confirm('Remove your saved UPI QR code?')) return;
    try {
      const res = await fetch(
        `/api/farmer/payment-account/upload-qr${primaryAccount?.id ? `?accountId=${primaryAccount.id}` : ''}`,
        { method: 'DELETE', credentials: 'include' }
      );
      if (res.ok) {
        await loadPaymentAccounts();
        setIsViewQrModalOpen(false);
        showSuccess('UPI QR code removed.');
      }
    } catch {
      showError('Failed to remove QR code.');
    }
  };

  const bankSuggestions = suggestIndianBanks(bankName);

  return (
    <div className="p-5 sm:p-6 rounded-3xl bg-white border border-emerald-200/80 shadow-xs space-y-5">
      {successToast && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}
      {errorToast && (
        <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-bold text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorToast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-100">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700">
              <Building className="w-4 h-4" />
            </span>
            <h2 className="text-lg font-black text-slate-900">Farmer Bank & Payment Details</h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Direct settlement bank accounts (AES-encrypted storage, masked display) and farmer UPI QR configuration.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-400" />
            <span>Add Bank Account</span>
          </button>
          {primaryAccount && (
            <button
              type="button"
              onClick={() => handleOpenEditModal(primaryAccount)}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-extrabold text-xs flex items-center gap-1.5"
            >
              <Edit2 className="w-3.5 h-3.5 text-slate-500" />
              <span>Edit Details</span>
            </button>
          )}
        </div>
      </div>

      {authError ? (
        <div className="p-6 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-bold text-center">
          {authError}
        </div>
      ) : loadingAccounts ? (
        <div className="p-8 text-center text-xs text-slate-400">
          <RefreshCw className="w-5 h-5 animate-spin mx-auto text-emerald-600 mb-2" />
          Loading settlement configuration...
        </div>
      ) : !primaryAccount ? (
        <div className="p-8 rounded-2xl bg-emerald-50/50 border border-dashed border-emerald-300 text-center space-y-3">
          <Building className="w-10 h-10 mx-auto text-emerald-600/60" />
          <div className="space-y-1">
            <h3 className="font-extrabold text-sm text-slate-900">No Bank Account Configured Yet</h3>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Add your real Indian bank account (with live IFSC verification) and personal UPI QR code to receive direct buyer settlements.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
          >
            <Plus className="w-4 h-4" />
            <span>Add Your Settlement Account</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Primary Bank Card */}
          <div className="lg:col-span-7 p-5 rounded-2xl bg-gradient-to-br from-emerald-50/60 via-slate-50/40 to-white border border-emerald-100 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-emerald-100">
              <div className="flex items-center gap-2">
                <Building className="w-4 h-4 text-emerald-700" />
                <span className="text-xs font-mono font-black uppercase text-emerald-950">
                  Direct Bank Account
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {primaryAccount.is_primary === 1 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-mono font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                    <span>Preferred Settlement</span>
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                    primaryAccount.verification_status === 'VERIFIED'
                      ? 'bg-teal-100 text-teal-900'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {primaryAccount.verification_status}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 text-xs">
              <div>
                <span className="text-[10px] font-mono uppercase text-slate-400 block">Bank Name</span>
                <span className="font-extrabold text-slate-900 block mt-0.5">{primaryAccount.bank_name}</span>
              </div>
              <div>
                <span className="text-[10px] font-mono uppercase text-slate-400 block">Account Holder</span>
                <span className="font-extrabold text-slate-900 block mt-0.5">{primaryAccount.account_holder_name}</span>
              </div>
              <div>
                <span className="text-[10px] font-mono uppercase text-slate-400 block">Account Number</span>
                <span className="font-mono font-black text-emerald-800 tracking-wider block mt-0.5">
                  {primaryAccount.account_number_masked}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-mono uppercase text-slate-400 block">IFSC Code</span>
                <span className="font-mono font-bold text-slate-800 block mt-0.5">{primaryAccount.ifsc_code}</span>
              </div>
              <div>
                <span className="text-[10px] font-mono uppercase text-slate-400 block">Branch</span>
                <span className="font-semibold text-slate-700 block mt-0.5">{primaryAccount.branch_name || 'Manual Entry'}</span>
              </div>
              <div>
                <span className="text-[10px] font-mono uppercase text-slate-400 block">Account Type</span>
                <span className="font-semibold text-slate-700 block mt-0.5">{primaryAccount.account_type}</span>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-100 text-[11px]">
              <button
                type="button"
                disabled={verifyingId === primaryAccount.id}
                onClick={() => handleVerifyAccount(primaryAccount.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-emerald-300 hover:bg-emerald-50 text-emerald-800 font-bold"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>{verifyingId === primaryAccount.id ? 'Verifying IFSC...' : 'Verify Details via IFSC'}</span>
              </button>

              {accounts.length > 1 && (
                <div className="flex items-center gap-2 flex-wrap">
                  {accounts
                    .filter((a) => a.id !== primaryAccount.id)
                    .map((alt) => (
                      <button
                        key={alt.id}
                        type="button"
                        onClick={() => handleSetPrimary(alt.id)}
                        className="text-xs font-bold text-emerald-700 hover:text-emerald-900 underline"
                      >
                        Switch Primary to {alt.bank_name} ({alt.account_number_masked.slice(-4)})
                      </button>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: UPI ID & QR Card */}
          <div className="lg:col-span-5 p-5 rounded-2xl bg-gradient-to-br from-teal-50/50 via-slate-50/40 to-white border border-teal-100 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-teal-100">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-teal-700" />
                <span className="text-xs font-mono font-black uppercase text-teal-950">UPI Payment & QR</span>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-900 text-[10px] font-mono font-bold">
                {primaryAccount.upi_id ? 'UPI READY' : 'NOT SET'}
              </span>
            </div>

            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-2xl bg-white border-2 border-dashed border-teal-300 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                {primaryAccount.qr_code_url ? (
                  <img src={primaryAccount.qr_code_url} alt="Farmer UPI QR" className="w-full h-full object-cover rounded-xl" />
                ) : (
                  <QrCode className="w-10 h-10 text-teal-400 stroke-1" />
                )}
              </div>

              <div className="space-y-1.5 flex-1 min-w-0">
                <span className="text-[10px] font-mono uppercase text-slate-400 block">Registered UPI ID / VPA</span>
                {primaryAccount.upi_id ? (
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-xs sm:text-sm text-slate-900 truncate">
                      {primaryAccount.upi_id}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(primaryAccount.upi_id || '');
                        setCopiedUpi(true);
                        setTimeout(() => setCopiedUpi(false), 2000);
                      }}
                      className="p-1 rounded-md text-teal-700 hover:bg-teal-100"
                      title="Copy UPI ID"
                    >
                      {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">No UPI ID saved yet — add in Edit Details.</span>
                )}

                <span className="text-[11px] font-mono text-teal-700 flex items-center gap-1 font-semibold">
                  <CheckCheck className="w-3.5 h-3.5 text-teal-600" />
                  <span>{primaryAccount.qr_code_url ? 'QR Code Saved' : 'Upload Personal UPI QR'}</span>
                </span>
              </div>
            </div>

            <div className="pt-2 flex items-center gap-2 border-t border-teal-100">
              <button
                type="button"
                onClick={() => {
                  setQrFile(null);
                  setQrPreview(primaryAccount.qr_code_url || null);
                  setIsQrModalOpen(true);
                }}
                className="flex-1 py-2 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{primaryAccount.qr_code_url ? 'Replace QR' : 'Upload QR Code'}</span>
              </button>

              {primaryAccount.qr_code_url && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsViewQrModalOpen(true)}
                    className="py-2 px-3 rounded-xl bg-white border border-teal-300 hover:bg-teal-50 text-teal-800 font-extrabold text-xs flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveQr}
                    className="p-2 rounded-xl bg-white border border-slate-200 hover:border-red-300 text-red-600"
                    title="Remove QR Code"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Add / Edit Bank Settlement Account */}
      {isAccountModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Building className="w-5 h-5 text-emerald-600" />
                <h3 className="font-extrabold text-base text-slate-900">
                  {modalMode === 'ADD' ? 'Add Bank Account & Payout Details' : 'Edit Settlement Details'}
                </h3>
              </div>
              <button
                onClick={() => {
                  setIsAccountModalOpen(false);
                  setIsConfirmingSave(false);
                }}
                className="p-1 rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2 font-mono">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {!isConfirmingSave ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (validateBankForm()) setIsConfirmingSave(true);
                }}
                className="space-y-4 text-xs"
              >
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Account Holder Full Name *</label>
                  <input
                    type="text"
                    value={accountHolderName}
                    onChange={(e) => setAccountHolderName(e.target.value)}
                    placeholder="Exact name matching bank passbook"
                    className="w-full p-3 rounded-xl border border-slate-200 font-bold text-slate-900 focus:outline-none focus:border-emerald-600"
                    required
                  />
                </div>

                {/* IFSC Smart Lookup Row */}
                <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                  <label className="block font-bold text-emerald-950">
                    IFSC Code * (Auto-populates Bank & Branch via National Directory)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={11}
                      value={ifscCode}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase();
                        setIfscCode(val);
                        if (val.length === 11 && /^[A-Z]{4}0[A-Z0-9]{6}$/.test(val)) {
                          void handleIfscLookup(val);
                        }
                      }}
                      placeholder="e.g. SBIN0040182"
                      className="flex-1 p-2.5 rounded-xl bg-white border border-slate-200 font-mono font-bold uppercase focus:outline-none focus:border-emerald-600"
                      required
                    />
                    <button
                      type="button"
                      disabled={ifscLoading}
                      onClick={() => handleIfscLookup()}
                      className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold flex items-center gap-1.5 shrink-0"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>{ifscLoading ? 'Looking up...' : 'Lookup IFSC'}</span>
                    </button>
                  </div>
                  {ifscInfo && (
                    <div
                      className={`text-[11px] p-2.5 rounded-xl ${
                        ifscInfo.found
                          ? 'bg-white border border-emerald-300 text-emerald-900'
                          : 'bg-amber-50 border border-amber-200 text-amber-900'
                      }`}
                    >
                      {ifscInfo.found ? (
                        <div>
                          <strong>Verified Branch:</strong> {ifscInfo.bank} — {ifscInfo.branch} ({ifscInfo.district}, {ifscInfo.state})
                          {ifscInfo.address && <div className="text-[10px] text-slate-500 mt-0.5">{ifscInfo.address}</div>}
                        </div>
                      ) : (
                        <span>{ifscInfo.error}</span>
                      )}
                    </div>
                  )}
                </div>

                {/* Bank Name Autocomplete + Account Type */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="relative">
                    <label className="block font-bold text-slate-700 mb-1">Bank Name *</label>
                    <input
                      type="text"
                      value={bankName}
                      onFocus={() => setShowBankSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowBankSuggestions(false), 180)}
                      onChange={(e) => {
                        setBankName(e.target.value);
                        setShowBankSuggestions(true);
                      }}
                      placeholder="Type bank name e.g. SBI, Canara..."
                      className="w-full p-3 rounded-xl border border-slate-200 font-bold text-slate-900 focus:outline-none focus:border-emerald-600"
                      required
                    />
                    {showBankSuggestions && bankSuggestions.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-emerald-200 rounded-xl shadow-lg max-h-40 overflow-y-auto divide-y divide-slate-100">
                        {bankSuggestions.map((b) => (
                          <button
                            key={b.code}
                            type="button"
                            onMouseDown={() => {
                              setBankName(b.name);
                              setShowBankSuggestions(false);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-emerald-50 flex items-center justify-between"
                          >
                            <span className="font-bold text-slate-900">{b.name}</span>
                            <span className="text-[10px] font-mono text-slate-400">{b.ifscPrefix}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Account Type *</label>
                    <select
                      value={accountType}
                      onChange={(e) => setAccountType(e.target.value as 'Savings' | 'Current')}
                      className="w-full p-3 rounded-xl border border-slate-200 font-bold text-slate-900 bg-white"
                    >
                      <option value="Savings">Savings Account</option>
                      <option value="Current">Current Account</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Branch Name & Area</label>
                  <input
                    type="text"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="Auto-filled via IFSC or enter branch manually"
                    className="w-full p-3 rounded-xl border border-slate-200 font-semibold text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Bank Account Number *</label>
                    <input
                      type="text"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      placeholder="9 to 18 numeric digits"
                      className="w-full p-3 rounded-xl border border-slate-200 font-mono font-bold text-slate-900"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Confirm Account Number *</label>
                    <input
                      type="text"
                      value={confirmAccountNumber}
                      onChange={(e) => setConfirmAccountNumber(e.target.value)}
                      placeholder="Re-enter account number"
                      className="w-full p-3 rounded-xl border border-slate-200 font-mono font-bold text-slate-900"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">UPI ID / VPA (Optional)</label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="e.g. yourname@oksbi"
                    className="w-full p-3 rounded-xl border border-slate-200 font-mono font-bold text-slate-900"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsAccountModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold"
                  >
                    Review & Save Details
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <div className="font-extrabold text-emerald-950 flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-emerald-600" />
                    <span>Confirm Encrypted Storage</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Beneficiary:</span>
                    <strong className="text-slate-900">{accountHolderName}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Bank:</span>
                    <strong className="text-slate-900">{bankName} ({accountType})</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">IFSC & Branch:</span>
                    <strong className="text-slate-900">{ifscCode} — {branchName || 'Manual'}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Account Number:</span>
                    <strong className="font-mono text-emerald-900">
                      {accountNumber.includes('•') ? accountNumber : `••••${accountNumber.slice(-4)}`}
                    </strong>
                  </div>
                  {upiId && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">UPI VPA:</span>
                      <strong className="font-mono text-teal-800">{upiId}</strong>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsConfirmingSave(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold"
                  >
                    Back to Edit
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingAccount}
                    onClick={handleConfirmSaveAccount}
                    className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold flex items-center gap-1.5"
                  >
                    {isSubmittingAccount && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    <span>Save Details</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Upload / Replace QR Code */}
      {isQrModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-teal-600" />
                <span>Upload Personal UPI QR Code</span>
              </h3>
              <button onClick={() => setIsQrModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/jpg"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setQrFile(file);
                  setQrPreview(URL.createObjectURL(file));
                }
              }}
            />

            <div
              onClick={() => fileInputRef.current?.click()}
              className="p-6 rounded-2xl border-2 border-dashed border-teal-300 bg-teal-50/40 text-center cursor-pointer hover:bg-teal-50 transition-colors space-y-2"
            >
              {qrPreview ? (
                <img src={qrPreview} alt="QR Preview" className="w-40 h-40 mx-auto object-contain rounded-xl border border-teal-200 bg-white" />
              ) : (
                <Upload className="w-8 h-8 mx-auto text-teal-600" />
              )}
              <div className="text-xs font-bold text-teal-900">
                {qrFile ? qrFile.name : 'Click to choose PNG or JPG UPI QR image (max 5MB)'}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsQrModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!qrFile || isUploadingQr}
                onClick={handleUploadQrSubmit}
                className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold disabled:opacity-50 flex items-center gap-1.5"
              >
                {isUploadingQr && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Save QR Code</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: View Saved QR */}
      {isViewQrModalOpen && primaryAccount?.qr_code_url && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 space-y-4 text-center">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <span className="font-extrabold text-sm text-slate-900">Saved Farmer UPI QR</span>
              <button onClick={() => setIsViewQrModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={primaryAccount.qr_code_url}
              alt="Farmer UPI QR"
              className="w-56 h-56 mx-auto object-contain rounded-2xl border-2 border-teal-200 p-2"
            />
            <div className="text-xs font-mono font-bold text-teal-800">{primaryAccount.upi_id || primaryAccount.account_holder_name}</div>
            <button
              type="button"
              onClick={() => setIsViewQrModalOpen(false)}
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

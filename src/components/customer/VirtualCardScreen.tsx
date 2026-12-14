import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { VirtualCard } from '../common/VirtualCard';
import { DigitalChequeBook } from '../common/DigitalChequeBook';
import { api } from '../../services/api';
import { DisbursementRequest } from '../../types';
import {
  ArrowLeft,
  ArrowDownCircle,
  PlusCircle,
  PlayCircle,
  Copy,
  Check,
  Building,
  Info,
  Sparkles,
  CreditCard,
  FileText,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';

interface VirtualCardScreenProps {
  onBack: () => void;
  onNavigate?: (screen: string) => void;
}

export const VirtualCardScreen: React.FC<VirtualCardScreenProps> = ({ onBack, onNavigate }) => {
  const { t, language, formatTaka } = useLanguage();
  const { user, profile, application, activeLoan, refreshUserData } = useAuth();

  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'cheque' | 'bank_form'>('overview');
  const [disbursement, setDisbursement] = useState<DisbursementRequest | null>(null);
  const [loadingDisbursement, setLoadingDisbursement] = useState(false);

  // Bank Form State
  const [bankName, setBankName] = useState('');
  const [branchName, setBranchName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [accountHolderName, setAccountHolderName] = useState(profile?.fullName || user?.name || '');
  const [submittingBank, setSubmittingBank] = useState(false);
  const [bankError, setBankError] = useState<string | null>(null);

  const accNo = profile?.accountNumber || user?.accountNumber || '—';
  const askingBalance = application?.approvedAmount || application?.requestedAmount || activeLoan?.principalAmount || 50000;
  const requiredSavings = (application?.savingsRequired && application.savingsRequired > 0)
    ? application.savingsRequired
    : ((activeLoan?.savingsRequired && activeLoan.savingsRequired > 0)
      ? activeLoan.savingsRequired
      : (profile?.savings?.required || Math.round(askingBalance * 0.1)));

  // Popular banks in Bangladesh
  const POPULAR_BANKS = [
    'Islami Bank Bangladesh PLC',
    'Dutch-Bangla Bank PLC (DBBL)',
    'Sonali Bank PLC',
    'BRAC Bank PLC',
    'Eastern Bank PLC (EBL)',
    'City Bank PLC',
    'Agrani Bank PLC',
    'Janata Bank PLC',
    'bKash / Nagad / Rocket',
  ];

  // Fetch disbursement request on load & refresh user data for fresh balance
  useEffect(() => {
    let isMounted = true;
    refreshUserData();
    setLoadingDisbursement(true);
    api.getDisbursementRequest()
      .then((res) => {
        if (isMounted && res.disbursement) {
          setDisbursement(res.disbursement);
          setBankName(res.disbursement.bankName);
          setBranchName(res.disbursement.branchName || '');
          setBankAccountNumber(res.disbursement.bankAccountNumber);
          setAccountHolderName(res.disbursement.accountHolderName || profile?.fullName || '');
        }
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setLoadingDisbursement(false);
      });

    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  const handleCopyAcc = () => {
    if (accNo && accNo !== '—') {
      navigator.clipboard?.writeText(accNo);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleOpenWithdrawOrContinue = () => {
    if (disbursement && disbursement.bankAccountNumber) {
      setActiveTab('cheque');
    } else {
      setActiveTab('bank_form');
    }
  };

  const handleSubmitBankForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBankError(null);

    if (!bankName.trim()) {
      setBankError(language === 'bn' ? 'অনুগ্রহ করে ব্যাংকের নাম নির্বাচন বা লিখুন।' : 'Please select or enter bank name.');
      return;
    }
    if (!bankAccountNumber.trim() || bankAccountNumber.length < 5) {
      setBankError(language === 'bn' ? 'সঠিক ব্যাংক অ্যাকাউন্ট নম্বর দিন।' : 'Please enter a valid bank account number.');
      return;
    }

    setSubmittingBank(true);
    try {
      const res = await api.requestDisbursement({
        bankName: bankName.trim(),
        branchName: branchName.trim() || (language === 'bn' ? 'প্রধান শাখা' : 'Main Branch'),
        bankAccountNumber: bankAccountNumber.trim(),
        accountHolderName: accountHolderName.trim() || profile?.fullName || user?.name || '',
      });

      setDisbursement(res.disbursement);
      await refreshUserData();
      setActiveTab('cheque');
    } catch (err: any) {
      setBankError(err?.message || (language === 'bn' ? 'ব্যাংক তথ্য সংরক্ষণ করতে সমস্যা হয়েছে।' : 'Failed to save bank information.'));
    } finally {
      setSubmittingBank(false);
    }
  };

  const handleDepositClick = () => {
    if (onNavigate) {
      onNavigate('savings');
    }
  };

  const isCardVerified = Boolean(
    profile?.cardNameUnlocked ||
    application?.status === 'APPROVED' ||
    application?.status === 'UNDER_VERIFICATION' ||
    (application as any)?.feePaymentStatus === 'SUBMITTED' ||
    (application as any)?.feePaymentStatus === 'VERIFIED' ||
    (application as any)?.feeTransactionId ||
    (application as any)?.feeScreenshotPath ||
    activeLoan ||
    (profile?.availableBalance ?? 0) > 0
  );
  const cardHolderDisplay =
    profile?.cardHolderName ||
    (profile?.fullName && profile.fullName !== 'সম্মানিত গ্রাহক' ? profile.fullName : user?.name);

  return (
    <div className="max-w-xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      {/* Top Back Navigation */}
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{language === 'bn' ? 'ড্যাশবোর্ডে ফিরুন' : 'Back to Dashboard'}</span>
      </button>

      {/* Title */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {language === 'bn' ? 'আমার কার্ড (My Card)' : 'My Card & Cheque'}
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          {language === 'bn'
            ? 'আবেদিত ঋণ ব্যালেন্স, ব্যাংক চেক ও অ্যাকাউন্ট পরিচালনা'
            : 'Manage asking balance, bank cheque disbursement and savings'}
        </p>
      </div>

      {/* The Visual Card with verified client holder name and admin-customized details */}
      <VirtualCard
        phone={profile?.phone || user?.phone}
        userId={profile?.id || user?.id}
        accountNumber={accNo}
        availableBalance={profile?.availableBalance ?? user?.availableBalance ?? 0}
        askingBalance={askingBalance}
        holderName={cardHolderDisplay}
        isVerified={isCardVerified}
        cardNameUnlocked={profile?.cardNameUnlocked}
        cardNumber={profile?.cardNumber}
        cardExpiry={profile?.cardExpiry}
        cardCvv={profile?.cardCvv}
        cardTier={profile?.cardTier}
        cardTheme={profile?.cardTheme}
        cardStatus={profile?.accountStatus}
      />

      {/* 3 Main Action Options Requested by User */}
      <div className="grid grid-cols-3 gap-2.5">
        {/* 1. উত্তোলন করুন */}
        <button
          onClick={handleOpenWithdrawOrContinue}
          className={`p-3.5 rounded-2xl border text-center transition flex flex-col items-center justify-center gap-1.5 cursor-pointer shadow-xs ${
            activeTab === 'cheque' || activeTab === 'bank_form'
              ? 'bg-emerald-700 text-white border-emerald-700'
              : 'bg-white hover:bg-emerald-50/50 border-slate-200/90 text-slate-800'
          }`}
        >
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
            activeTab === 'cheque' || activeTab === 'bank_form' ? 'bg-emerald-800 text-white' : 'bg-emerald-100 text-emerald-800'
          }`}>
            <ArrowDownCircle className="w-5 h-5" />
          </div>
          <span className="text-xs font-bold leading-tight">
            {language === 'bn' ? 'উত্তোলন করুন' : 'Withdraw'}
          </span>
          <span className={`text-[10px] hidden sm:block ${
            activeTab === 'cheque' || activeTab === 'bank_form' ? 'text-emerald-100' : 'text-slate-400'
          }`}>
            {language === 'bn' ? 'ব্যাংক চেক' : 'Bank Cheque'}
          </span>
        </button>

        {/* 2. চালিয়ে যান */}
        <button
          onClick={handleOpenWithdrawOrContinue}
          className={`p-3.5 rounded-2xl border text-center transition flex flex-col items-center justify-center gap-1.5 cursor-pointer shadow-xs ${
            activeTab === 'cheque'
              ? 'bg-emerald-700 text-white border-emerald-700'
              : 'bg-white hover:bg-slate-50 border-slate-200/90 text-slate-800'
          }`}
        >
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
            activeTab === 'cheque' ? 'bg-emerald-800 text-white' : 'bg-teal-100 text-teal-800'
          }`}>
            <PlayCircle className="w-5 h-5" />
          </div>
          <span className="text-xs font-bold leading-tight">
            {language === 'bn' ? 'চালিয়ে যান' : 'Continue'}
          </span>
          <span className={`text-[10px] hidden sm:block ${
            activeTab === 'cheque' ? 'text-emerald-100' : 'text-slate-400'
          }`}>
            {language === 'bn' ? 'বিতরণ চেক' : 'Disburse Info'}
          </span>
        </button>

        {/* 3. জমা করুন */}
        <button
          onClick={handleDepositClick}
          className="p-3.5 rounded-2xl bg-white hover:bg-amber-50/50 border border-slate-200/90 text-center transition flex flex-col items-center justify-center gap-1.5 cursor-pointer shadow-xs text-slate-800"
        >
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
            <PlusCircle className="w-5 h-5" />
          </div>
          <span className="text-xs font-bold leading-tight">
            {language === 'bn' ? 'জমা করুন' : 'Deposit'}
          </span>
          <span className="text-[10px] text-slate-400 hidden sm:block">
            {language === 'bn' ? 'সঞ্চয় জমা' : 'Add Savings'}
          </span>
        </button>
      </div>

      {/* Bank Account Input Form (If not filled or when editing) */}
      {activeTab === 'bank_form' && (
        <div className="rounded-2xl bg-white p-5 sm:p-6 border border-slate-200/80 shadow-md space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Building className="w-5 h-5 text-emerald-700" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'bn' ? 'ব্যাংক হিসাব নম্বর দিন' : 'Enter Bank Account Details'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {language === 'bn'
                    ? 'আপনার অ্যাকাউন্টের চেক বুক স্বয়ংক্রিয়ভাবে তৈরি হবে'
                    : 'A digital bank cheque will be automatically generated with this account'}
                </p>
              </div>
            </div>
            {disbursement && (
              <button
                type="button"
                onClick={() => setActiveTab('cheque')}
                className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                {language === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
            )}
          </div>

          {bankError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{bankError}</span>
            </div>
          )}

          <form onSubmit={handleSubmitBankForm} className="space-y-4 text-xs">
            {/* Bank Name */}
            <div>
              <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                {language === 'bn' ? 'ব্যাংকের নাম *' : 'Bank Name *'}
              </label>
              <input
                type="text"
                list="bangladesh-banks"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder={language === 'bn' ? 'ব্যাংকের নাম নির্বাচন করুন বা লিখুন' : 'Select or type Bank Name'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none"
                required
              />
              <datalist id="bangladesh-banks">
                {POPULAR_BANKS.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>

            {/* Branch Name */}
            <div>
              <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                {language === 'bn' ? 'শাখার নাম' : 'Branch Name'}
              </label>
              <input
                type="text"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder={language === 'bn' ? 'যেমন: ধানমন্ডি শাখা, ঢাকা' : 'e.g., Dhanmondi Branch, Dhaka'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none"
              />
            </div>

            {/* Bank Account Number */}
            <div>
              <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                {language === 'bn' ? 'ব্যাংক একাউন্ট নম্বর *' : 'Bank Account Number *'}
              </label>
              <input
                type="text"
                value={bankAccountNumber}
                onChange={(e) => setBankAccountNumber(e.target.value)}
                placeholder={language === 'bn' ? 'আপনার ১৩-১৭ ডিজিটের ব্যাংক অ্যাকাউন্ট নম্বর' : '13-17 digit account number'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono focus:border-emerald-600 outline-none"
                required
              />
            </div>

            {/* Account Holder Name */}
            <div>
              <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                {language === 'bn' ? 'হিসাবধারীর পুরো নাম *' : 'Account Holder Name *'}
              </label>
              <input
                type="text"
                value={accountHolderName}
                onChange={(e) => setAccountHolderName(e.target.value)}
                placeholder={language === 'bn' ? 'ব্যাংক একাউন্টে লিখিত নাম' : 'Name as per bank account'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none"
                required
              />
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submittingBank}
              className="w-full py-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-md transition disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer mt-2"
            >
              {submittingBank ? (
                <span>{language === 'bn' ? 'যাচাই করা হচ্ছে...' : 'Generating Cheque...'}</span>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{language === 'bn' ? 'চেক তৈরি করুন ও চালিয়ে যান' : 'Generate Cheque & Continue'}</span>
                </>
              )}
            </button>
          </form>
        </div>
      )}

      {/* Cheque Book Display */}
      {activeTab === 'cheque' && disbursement && (
        <DigitalChequeBook
          customerName={disbursement.customerName || profile?.fullName || user?.name || 'সম্মানিত গ্রাহক'}
          bankName={disbursement.bankName}
          branchName={disbursement.branchName}
          bankAccountNumber={disbursement.bankAccountNumber}
          accountHolderName={disbursement.accountHolderName}
          amount={disbursement.amount || askingBalance}
          requiredSavings={disbursement.requiredSavings || requiredSavings}
          chequeNumber={disbursement.chequeNumber}
          status={disbursement.status}
          onDepositSavings={handleDepositClick}
          onEditBankDetails={() => setActiveTab('bank_form')}
        />
      )}

      {/* Account Info Details */}
      <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Account Identifier
            </span>
            <p className="font-mono text-base font-bold text-slate-900 mt-0.5">{accNo}</p>
          </div>
          {accNo !== '—' && (
            <button
              onClick={handleCopyAcc}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy No'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <span className="text-slate-400 block text-[10px]">Currency</span>
            <strong className="text-slate-800">Bangladeshi Taka (BDT / ৳)</strong>
          </div>
          <div>
            <span className="text-slate-400 block text-[10px]">Account Tier</span>
            <strong className="text-slate-800">Micro-Savings & Credit</strong>
          </div>
          <div>
            <span className="text-slate-400 block text-[10px]">National ID (Masked)</span>
            <span className="font-mono text-slate-700">{profile?.nidMasked || '—'}</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[10px]">Locked Security Deposit</span>
            <strong className="text-teal-700">{formatTaka(profile?.lockedSavingsBalance ?? 0)}</strong>
          </div>
        </div>
      </div>

      {/* Security & Regulatory Notice */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-2">
        <div className="flex items-center gap-2 font-bold text-slate-800">
          <Info className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>Security & Accounting Policy</span>
        </div>
        <p className="leading-relaxed text-[11px]">
          {t('virtualCardNotice')}
        </p>
        <p className="leading-relaxed text-[11px] text-slate-500">
          Balances and transactions cannot be modified directly from user devices. All credit/debit operations require authorized institutional ledger confirmation.
        </p>
      </div>
    </div>
  );
};

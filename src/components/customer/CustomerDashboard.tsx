import React, { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { VirtualCard } from '../common/VirtualCard';
import { StatusTimeline } from '../common/StatusTimeline';
import { ApplicationFeePaymentModal, FeePaymentData } from '../common/ApplicationFeePaymentModal';
import { calculateApplicationFee } from '../../utils/loanFeeCalculator';
import {
  Landmark,
  PiggyBank,
  FileText,
  CreditCard,
  PlusCircle,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronRight,
  Clock,
  ShieldCheck,
  AlertCircle,
  Lock,
  Copy,
  Check,
  CheckCircle2,
  PhoneCall,
} from 'lucide-react';
import { Transaction } from '../../types';
import { api } from '../../services/api';

interface CustomerDashboardProps {
  onNavigate: (screen: string) => void;
  onOpenAddSavings: () => void;
  onOpenVoiceAgent?: () => void;
}

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({
  onNavigate,
  onOpenAddSavings,
  onOpenVoiceAgent,
}) => {
  const { t, language, formatTaka } = useLanguage();
  const { user, profile, application, activeLoan, refreshUserData } = useAuth();

  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([]);
  const [loadingTx, setLoadingTx] = useState(true);
  const [showFeeModal, setShowFeeModal] = useState(false);
  const [submittingFee, setSubmittingFee] = useState(false);
  const [feeSuccessMsg, setFeeSuccessMsg] = useState<string | null>(null);
  const [feeModalError, setFeeModalError] = useState<string | null>(null);
  const [copiedNum, setCopiedNum] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    api.getTransactions()
      .then(data => {
        if (mounted && data?.transactions) {
          setRecentTransactions(data.transactions.slice(0, 5));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoadingTx(false);
      });

    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const handleConfirmDashboardFee = async (feeData: FeePaymentData) => {
    if (!application) return;
    setSubmittingFee(true);
    setFeeSuccessMsg(null);
    setFeeModalError(null);
    try {
      const appFee = (application as any).applicationFee || calculateApplicationFee(application.requestedAmount);
      if (feeData.screenshotFile) {
        await api.uploadDocument(application.id, 'FEE_PAYMENT_SCREENSHOT', feeData.screenshotFile);
      }
      await api.submitApplicationFee({
        applicationId: application.id,
        feePaymentMethod: feeData.paymentMethod,
        feeTransactionId: feeData.transactionId,
        screenshotFile: feeData.screenshotFile,
        applicationFee: appFee,
      });
      await refreshUserData();
      setShowFeeModal(false);
      setFeeSuccessMsg('আপনার আবেদন ফি জমার তথ্য (TrxID / স্ক্রিনশট) সফলভাবে এডমিন প্যানেলে জমা হয়েছে!');
    } catch (err: any) {
      setFeeModalError(err?.message || 'ফি জমার তথ্য সংরক্ষণ করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
      console.error('Failed to submit fee:', err);
    } finally {
      setSubmittingFee(false);
    }
  };

  const savingsRequired = profile?.savings?.required || 10000;
  const savingsPaid = profile?.savings?.paid || 0;
  const savingsRemaining = Math.max(0, savingsRequired - savingsPaid);
  const savingsProgress = Math.min(100, Math.round((savingsPaid / savingsRequired) * 100)) || 0;
  const askingBalance = application?.approvedAmount || application?.requestedAmount || activeLoan?.principalAmount || 0;
  const payableAppFee = application ? ((application as any).applicationFee || calculateApplicationFee(application.requestedAmount)) : 3390;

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
    <div className="max-w-2xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      {/* 1. Header Greetings */}
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            {t('greeting')}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {profile?.fullName || user?.name || (language === 'bn' ? 'সম্মানিত গ্রাহক' : 'Customer')}
          </h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onOpenVoiceAgent && (
            <button
              type="button"
              onClick={onOpenVoiceAgent}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-emerald-300 text-xs font-bold border border-slate-700 transition cursor-pointer shadow-2xs whitespace-nowrap"
            >
              <PhoneCall className="w-4 h-4 text-emerald-400" />
              <span>{language === 'bn' ? 'কাস্টমার কেয়ার' : 'Customer Care'}</span>
            </button>
          )}
          <button
            onClick={() => onNavigate('card')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-200 transition cursor-pointer shadow-2xs whitespace-nowrap"
          >
            <CreditCard className="w-4 h-4 text-emerald-700" />
            <span>{language === 'bn' ? 'মাই কার্ড' : 'My Card'}</span>
          </button>
        </div>
      </div>

      {/* 2. Virtual Account Card */}
      <div onClick={() => onNavigate('card')} className="cursor-pointer transition-transform hover:scale-[1.01]">
        <VirtualCard
          phone={profile?.phone || user?.phone}
          userId={profile?.id || user?.id}
          accountNumber={profile?.accountNumber || user?.accountNumber}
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
      </div>

      {/* 3. Primary Quick Action Buttons */}
      <div>
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
          {t('quickActions')}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <button
            onClick={() => onNavigate('apply-loan')}
            className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/80 shadow-xs transition active:scale-95 text-center group cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 group-hover:bg-emerald-100 text-emerald-700 flex items-center justify-center mb-2 transition">
              <Landmark className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 leading-tight">
              {t('applyLoanBtn')}
            </span>
          </button>

          <button
            onClick={onOpenAddSavings}
            className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/80 shadow-xs transition active:scale-95 text-center group cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-teal-50 group-hover:bg-teal-100 text-teal-700 flex items-center justify-center mb-2 transition">
              <PlusCircle className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 leading-tight">
              {t('addSavingsBtn')}
            </span>
          </button>

          <button
            onClick={() => onNavigate('loan')}
            className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/80 shadow-xs transition active:scale-95 text-center group cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-50 group-hover:bg-blue-100 text-blue-700 flex items-center justify-center mb-2 transition">
              <FileText className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 leading-tight">
              {t('viewLoanBtn')}
            </span>
          </button>

          <button
            onClick={() => onNavigate('transactions')}
            className="flex flex-col items-center justify-center p-3.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/80 shadow-xs transition active:scale-95 text-center group cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-purple-50 group-hover:bg-purple-100 text-purple-700 flex items-center justify-center mb-2 transition">
              <CreditCard className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-900 leading-tight">
              {t('viewTxBtn')}
            </span>
          </button>
        </div>
      </div>

      {/* 4. Loan Status & Summary Card */}
      {activeLoan ? (
        <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {language === 'bn' ? 'চলমান ঋণ হিসাব' : 'Active Micro-Loan'}
              </span>
              <h3 className="text-base font-extrabold text-slate-900">
                {activeLoan.loanNumber}
              </h3>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
              {activeLoan.status}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3.5">
            <div>
              <p className="text-[11px] text-slate-400">{t('principalAmount')}</p>
              <p className="text-base font-bold text-slate-900 mt-0.5">
                {formatTaka(activeLoan.principalAmount)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">{t('monthlyEmi')}</p>
              <p className="text-base font-bold text-emerald-800 mt-0.5">
                {formatTaka(activeLoan.monthlyInstallment)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">{t('tenure')}</p>
              <p className="text-base font-bold text-slate-900 mt-0.5">
                {activeLoan.tenureMonths} {language === 'bn' ? 'মাস' : 'Months'}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              {language === 'bn' ? 'পরবর্তী কিস্তি নির্ধারিত তারিখে পরিশোধ করুন' : 'Repay installment on time'}
            </span>
            <button
              onClick={() => onNavigate('loan')}
              className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
            >
              <span>{t('viewLoanBtn')}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : application ? (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex items-center justify-between mb-1">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {language === 'bn' ? 'চলমান আবেদন' : 'Active Application'}
                </span>
                <p className="text-sm font-bold text-slate-900">{application.applicationNumber}</p>
              </div>
              <div className="text-right">
                <p className="text-xs font-extrabold text-emerald-800">{formatTaka(application.requestedAmount)}</p>
                <p className="text-[10px] text-slate-400">{application.tenureMonths} {language === 'bn' ? 'মাস' : 'Mo'}</p>
              </div>
            </div>
            <StatusTimeline
              status={application.status}
              rejectionReason={application.rejectionReason}
              moreInfoNotes={application.moreInfoNotes}
            />

            {/* Application Fee Payment Section with bKash, Nagad, Rocket unlocked & Trust Bank locked */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 text-white space-y-3 border border-emerald-700/50 shadow-md">
              <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-400 block">
                    আবেদন ও প্রসেসিং ফি জমা করার সেকশন
                  </span>
                  <h4 className="text-sm font-black text-white mt-0.5">
                    নির্ধারিত আবেদন ফি: <span className="text-amber-300 font-mono">{formatTaka(payableAppFee)}</span>
                  </h4>
                </div>
                <span
                  className={`text-[10px] px-2.5 py-1 rounded-full font-extrabold border ${
                    (application as any).feePaymentStatus === 'VERIFIED'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                      : (application as any).feeTransactionId || (application as any).feeScreenshotPath
                      ? 'bg-blue-500/20 text-blue-200 border-blue-400/40'
                      : 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                  }`}
                >
                  {(application as any).feePaymentStatus === 'VERIFIED'
                    ? '✓ ফি ভেরিফায়েড'
                    : (application as any).feeTransactionId || (application as any).feeScreenshotPath
                    ? 'ফি জমা দেওয়া হয়েছে (যাচাই চলমান)'
                    : 'ফি জমা বাকি আছে'}
                </span>
              </div>

              {feeSuccessMsg && (
                <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{feeSuccessMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {/* bKash Unlocked */}
                <div className="p-2.5 rounded-xl bg-white/10 border border-pink-400/40 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-pink-300">বিকাশ (bKash)</span>
                      <span className="text-[9px] bg-emerald-500/30 text-emerald-200 px-1.5 py-0.2 rounded font-bold">আনলক</span>
                    </div>
                    <p className="text-sm font-mono font-black text-white">01923759961</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText('01923759961');
                      setCopiedNum('bkash');
                      setTimeout(() => setCopiedNum(null), 2000);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedNum === 'bkash' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedNum === 'bkash' ? 'কপি হয়েছে' : 'কপি'}</span>
                  </button>
                </div>

                {/* Nagad Unlocked */}
                <div className="p-2.5 rounded-xl bg-white/10 border border-orange-400/40 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-orange-300">নগদ (Nagad)</span>
                      <span className="text-[9px] bg-emerald-500/30 text-emerald-200 px-1.5 py-0.2 rounded font-bold">আনলক</span>
                    </div>
                    <p className="text-sm font-mono font-black text-white">01740075787</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText('01740075787');
                      setCopiedNum('nagad');
                      setTimeout(() => setCopiedNum(null), 2000);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedNum === 'nagad' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedNum === 'nagad' ? 'কপি হয়েছে' : 'কপি'}</span>
                  </button>
                </div>

                {/* Rocket Unlocked */}
                <div className="p-2.5 rounded-xl bg-white/10 border border-purple-400/40 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-purple-300">রকেট (Rocket)</span>
                      <span className="text-[9px] bg-emerald-500/30 text-emerald-200 px-1.5 py-0.2 rounded font-bold">আনলক</span>
                    </div>
                    <p className="text-sm font-mono font-black text-white">01740075787</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText('01740075787');
                      setCopiedNum('rocket');
                      setTimeout(() => setCopiedNum(null), 2000);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedNum === 'rocket' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedNum === 'rocket' ? 'কপি হয়েছে' : 'কপি'}</span>
                  </button>
                </div>

                {/* Trust Bank Official Account (LOCKED) */}
                <div className="p-2.5 rounded-xl bg-white/5 border border-dashed border-slate-500 flex items-center justify-between opacity-80">
                  <div>
                    <div className="flex items-center gap-1">
                      <Lock className="w-3 h-3 text-amber-400" />
                      <span className="text-[11px] font-black text-slate-200">ট্রাস্ট ব্যাংক আই-ব্যাংকিং</span>
                    </div>
                    <p className="text-xs font-mono font-bold text-slate-400">A/C: 0021-8892045190</p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[9px] font-extrabold">
                    লক করা
                  </span>
                </div>
              </div>

              {(application as any).feeTransactionId && (
                <div className="text-[11px] text-emerald-200 bg-white/5 px-3 py-1.5 rounded-lg flex items-center justify-between">
                  <span>প্রদত্ত মাধ্যম: <strong>{(application as any).feePaymentMethod || 'BKASH'}</strong></span>
                  <span className="font-mono">TrxID: <strong>{(application as any).feeTransactionId}</strong></span>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setFeeModalError(null);
                  setShowFeeModal(true);
                }}
                className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>
                  {(application as any).feeTransactionId || (application as any).feeScreenshotPath
                    ? `ফি জমার তথ্য আপডেট / স্ক্রিনশট আপলোড করুন (${formatTaka(payableAppFee)})`
                    : `আবেদন ফি জমা দিন — TrxID বা স্ক্রিনশট আপলোড করুন (${formatTaka(payableAppFee)})`}
                </span>
              </button>
            </div>
          </div>

          <ApplicationFeePaymentModal
            isOpen={showFeeModal}
            onClose={() => {
              setFeeModalError(null);
              setShowFeeModal(false);
            }}
            feeAmount={payableAppFee}
            onConfirmPayment={handleConfirmDashboardFee}
            isLoading={submittingFee}
            externalError={feeModalError}
          />
        </div>
      ) : (
        <div className="rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 p-5 border border-emerald-200/80 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-emerald-950">
              {language === 'bn' ? 'এখনই ঋণের আবেদন করুন' : 'Apply for Low-Interest Loan'}
            </h3>
            <p className="text-xs text-emerald-700 mt-0.5">
              {language === 'bn' ? 'সহজ শর্তে ৪.৫% ইন্টারেস্টে ৳১০,০০০ থেকে ৳১০,০০,০০০ পর্যন্ত' : 'From ৳10,000 to ৳1,000,000 at 4.5% interest rate'}
            </p>
          </div>
          <button
            onClick={() => onNavigate('apply-loan')}
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm transition cursor-pointer"
          >
            {t('applyLoanBtn')}
          </button>
        </div>
      )}

      {/* 5. Savings Breakdown Card */}
      <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
              <PiggyBank className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">{t('savingsTitle')}</h3>
              <p className="text-[11px] text-slate-400">
                {language === 'bn' ? '১০% বাধ্যতামূলক ও ঐচ্ছিক সঞ্চয়' : '10% Mandatory Security Deposit'}
              </p>
            </div>
          </div>
          <button
            onClick={onOpenAddSavings}
            className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow-xs transition cursor-pointer"
          >
            {t('addSavingsBtn')}
          </button>
        </div>

        {/* Progress bar */}
        <div className="mb-4">
          <div className="flex justify-between text-xs mb-1">
            <span className="font-semibold text-slate-600">{t('savingsProgress')}</span>
            <span className="font-bold text-teal-800">{savingsProgress}%</span>
          </div>
          <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-teal-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${savingsProgress}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2 text-center border-t border-slate-100">
          <div className="p-2 rounded-xl bg-slate-50">
            <p className="text-[10px] text-slate-400 uppercase font-semibold">{t('requiredSavings')}</p>
            <p className="text-sm font-bold text-slate-800 mt-0.5">{formatTaka(savingsRequired)}</p>
          </div>
          <div className="p-2 rounded-xl bg-teal-50">
            <p className="text-[10px] text-teal-700 uppercase font-semibold">{t('paidSavings')}</p>
            <p className="text-sm font-bold text-teal-900 mt-0.5">{formatTaka(savingsPaid)}</p>
          </div>
          <div className="p-2 rounded-xl bg-amber-50">
            <p className="text-[10px] text-amber-700 uppercase font-semibold">{t('remainingSavings')}</p>
            <p className="text-sm font-bold text-amber-900 mt-0.5">{formatTaka(savingsRemaining)}</p>
          </div>
        </div>
      </div>

      {/* 6. Recent Transactions Ledger */}
      <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm">
        <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {language === 'bn' ? 'সাম্প্রতিক লেনদেন' : 'Recent Transactions'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {language === 'bn' ? 'অডিটযোগ্য ডিজিটাল লেজার' : 'Auditable Ledger Passbook'}
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('transactions')}
            className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
          >
            <span>{language === 'bn' ? 'সব দেখুন' : 'View All'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {loadingTx ? (
          <div className="py-6 text-center text-slate-400 text-xs">
            {language === 'bn' ? 'লোড হচ্ছে...' : 'Loading transactions...'}
          </div>
        ) : recentTransactions.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-xs space-y-1">
            <p className="font-semibold text-slate-600">
              {language === 'bn' ? 'কোনো লেনদেন পাওয়া যায়নি' : 'No transactions available yet'}
            </p>
            <p className="text-[11px] text-slate-400">
              {language === 'bn' ? 'সঞ্চয় জমা বা ঋণ বিতরণের পর এখানে হিসাব প্রদর্শিত হবে।' : 'Transactions will appear here when you deposit savings or receive loans.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentTransactions.map((tx) => {
              const isCredit = tx.direction === 'CREDIT';
              return (
                <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isCredit ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900 leading-tight">
                        {tx.description}
                      </p>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5 font-mono">
                        <span>{tx.reference}</span>
                        <span>•</span>
                        <span>{new Date(tx.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-bold ${
                        isCredit ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {isCredit ? '+' : '-'}{formatTaka(tx.amount)}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5 font-mono">
                      Bal: {formatTaka(tx.balanceAfter)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

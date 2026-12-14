import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { StatusTimeline } from '../common/StatusTimeline';
import { ApplicationFeePaymentModal, FeePaymentData } from '../common/ApplicationFeePaymentModal';
import { calculateApplicationFee } from '../../utils/loanFeeCalculator';
import {
  Landmark,
  Calendar,
  CheckCircle2,
  Clock,
  ArrowRight,
  AlertCircle,
  CreditCard,
  X,
  FileCheck2,
  Lock,
  Copy,
  Check,
} from 'lucide-react';
import { Loan, LoanInstallment, LoanApplication, LoanScheduleCalculation } from '../../types';
import { LoanScheduleBreakdown } from './LoanScheduleBreakdown';

interface LoanDetailsScreenProps {
  onApplyNewLoan: () => void;
}

export const LoanDetailsScreen: React.FC<LoanDetailsScreenProps> = ({ onApplyNewLoan }) => {
  const { t, language, formatTaka } = useLanguage();
  const { user, refreshUserData } = useAuth();

  const [loading, setLoading] = useState(true);
  const [hasActiveLoan, setHasActiveLoan] = useState(false);
  const [loan, setLoan] = useState<Loan | null>(null);
  const [application, setApplication] = useState<LoanApplication | null>(null);
  const [installments, setInstallments] = useState<LoanInstallment[]>([]);
  const [schedule, setSchedule] = useState<LoanScheduleCalculation | null>(null);
  
  // Payment Modal State
  const [selectedInstallment, setSelectedInstallment] = useState<LoanInstallment | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('ACCOUNT_BALANCE');
  const [trxId, setTrxId] = useState('');
  const [isPaying, setIsPaying] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState<string | null>(null);

  // Application Fee Payment Modal State
  const [showFeeModal, setShowFeeModal] = useState(false);
  const [submittingFee, setSubmittingFee] = useState(false);
  const [feeSuccessMsg, setFeeSuccessMsg] = useState<string | null>(null);
  const [feeModalError, setFeeModalError] = useState<string | null>(null);
  const [copiedNum, setCopiedNum] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.getLoanDetails();
      setHasActiveLoan(res.hasActiveLoan);
      if (res.schedule) {
        setSchedule(res.schedule);
      }
      if (res.hasActiveLoan && res.loan) {
        setLoan(res.loan);
        setInstallments(res.installments || []);
      } else {
        setApplication(res.application || null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmLoanScreenFee = async (feeData: FeePaymentData) => {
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
      await loadData();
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

  useEffect(() => {
    loadData();
  }, [user?.id]);

  const handlePayInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInstallment) return;
    setIsPaying(true);
    setPaymentError(null);

    try {
      const res = await api.payInstallment(
        selectedInstallment.id,
        paymentMethod,
        trxId || `PAY-${Date.now()}`
      );
      setPaymentSuccess(res.message);
      await loadData();
      await refreshUserData();
      setTimeout(() => {
        setSelectedInstallment(null);
        setPaymentSuccess(null);
      }, 1500);
    } catch (err: any) {
      setPaymentError(err?.message || 'Payment failed.');
    } finally {
      setIsPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center text-slate-400 text-sm">
        Loading loan records...
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('loanDetailsTitle')}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {language === 'bn' ? 'আপনার ঋণের স্থিতি ও কিস্তির হিসাব' : 'Overview of current microfinance loan'}
          </p>
        </div>
        {!hasActiveLoan && !application && (
          <button
            onClick={onApplyNewLoan}
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs"
          >
            {t('applyLoanBtn')}
          </button>
        )}
      </div>

      {/* Case 1: Has Active Loan */}
      {hasActiveLoan && loan ? (
        <div className="space-y-6">
          {/* Active Loan Master Card */}
          <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center font-bold">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Loan Reference
                  </span>
                  <h3 className="text-base font-extrabold text-slate-900 font-mono">
                    {loan.loanNumber}
                  </h3>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                {loan.status}
              </span>
            </div>

            {/* Core Financial Numbers */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-3 rounded-xl bg-slate-50">
                <p className="text-[10px] text-slate-400 uppercase font-semibold">{t('principalAmount')}</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">{formatTaka(loan.principalAmount)}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <p className="text-[10px] text-slate-400 uppercase font-semibold">{t('totalPayable')}</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">{formatTaka(loan.totalPayable)}</p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50">
                <p className="text-[10px] text-emerald-700 uppercase font-semibold">{t('monthlyEmi')}</p>
                <p className="text-base font-extrabold text-emerald-900 mt-0.5">{formatTaka(loan.monthlyInstallment)}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50">
                <p className="text-[10px] text-slate-400 uppercase font-semibold">{t('interestRate')}</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">{loan.interestRate}%</p>
              </div>
            </div>

            {/* Dates & Purpose */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 text-xs border-t border-slate-100 text-slate-600">
              <div>
                <span className="text-slate-400 block text-[10px]">Start Date</span>
                <span>{loan.startDate}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">End Date</span>
                <span>{loan.endDate}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Tenure</span>
                <span>{loan.tenureMonths} Months</span>
              </div>
            </div>
          </div>

          {/* Installments Schedule Table (Prompt Requirement 13) */}
          <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                {t('installmentSchedule')}
              </h3>
              <span className="text-xs text-slate-500">
                {loan.paidInstallmentsCount || 0} of {loan.tenureMonths} Paid
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-semibold uppercase text-[10px]">
                    <th className="py-2.5 px-2">{t('installmentNo')}</th>
                    <th className="py-2.5 px-2">{t('dueDate')}</th>
                    <th className="py-2.5 px-2">{t('txAmount')}</th>
                    <th className="py-2.5 px-2">{t('status')}</th>
                    <th className="py-2.5 px-2 text-right">{t('action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {installments.map((item) => {
                    const isPaid = item.status === 'PAID';
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/60 transition">
                        <td className="py-3 px-2 font-bold text-slate-900">
                          #{item.installmentNumber}
                        </td>
                        <td className="py-3 px-2 text-slate-600 font-mono">
                          {item.dueDate}
                        </td>
                        <td className="py-3 px-2 font-bold text-slate-900">
                          {formatTaka(item.amount)}
                        </td>
                        <td className="py-3 px-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isPaid
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {isPaid ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                            <span>{isPaid ? t('paid') : t('pending')}</span>
                          </span>
                        </td>
                        <td className="py-3 px-2 text-right">
                          {isPaid ? (
                            <span className="text-[11px] text-slate-400">Paid on {item.paidAt?.slice(0, 10)}</span>
                          ) : (
                            <button
                              onClick={() => setSelectedInstallment(item)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] shadow-xs cursor-pointer"
                            >
                              {t('payNow')}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : application ? (
        /* Case 2: In-Progress Application */
        <div className="space-y-6">
          <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm space-y-4">
            <div className="flex items-center justify-between mb-1 pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Application Under Review
                </span>
                <h3 className="text-base font-bold text-slate-900">{application.applicationNumber}</h3>
              </div>
              <div className="text-right">
                <p className="text-sm font-extrabold text-emerald-800">{formatTaka(application.requestedAmount)}</p>
                <p className="text-xs text-slate-500">{application.tenureMonths} Months</p>
              </div>
            </div>

            <StatusTimeline
              status={application.status}
              rejectionReason={application.rejectionReason}
              moreInfoNotes={application.moreInfoNotes}
            />

            {/* Application Fee Payment Section (bKash, Nagad, Rocket unlocked & Trust Bank locked) */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 text-white space-y-3 border border-emerald-700/50 shadow-md">
              <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-400 block">
                    আবেদন ও প্রসেসিং ফি জমা করার নাম্বারসমূহ
                  </span>
                  <h4 className="text-sm font-black text-white mt-0.5">
                    নির্ধারিত আবেদন ফি:{' '}
                    <span className="text-amber-300 font-mono">
                      {formatTaka((application as any).applicationFee || calculateApplicationFee(application.requestedAmount))}
                    </span>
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
                    ? 'ফি জমা দেওয়া হয়েছে'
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
                  আবেদন ফি জমা দিন — TrxID বা স্ক্রিনশট আপলোড করুন ({formatTaka((application as any).applicationFee || calculateApplicationFee(application.requestedAmount))})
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
            feeAmount={(application as any).applicationFee || calculateApplicationFee(application.requestedAmount)}
            onConfirmPayment={handleConfirmLoanScreenFee}
            isLoading={submittingFee}
            externalError={feeModalError}
          />

          {/* OFFICIAL LOAN SANCTION & APPROVAL LETTER (Displayed when approved) */}
          {application.status === 'APPROVED' && (
            <div className="rounded-2xl bg-gradient-to-br from-emerald-900 via-slate-900 to-teal-950 text-white p-6 shadow-xl border-2 border-emerald-500/40 space-y-4 animate-in fade-in">
              <div className="flex items-center justify-between pb-3 border-b border-emerald-700/60">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center justify-center font-bold">
                    <FileCheck2 className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
                      অফিসিয়াল অনুমোদনপত্র • LOAN SANCTION LETTER
                    </span>
                    <h3 className="text-base font-black text-white">
                      ঋণ মঞ্জুরিপত্র ও সঞ্চয় নির্দেশনা
                    </h3>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-500 text-slate-950 shadow-xs">
                  APPROVED
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                  <span className="text-[10px] text-slate-400 block uppercase">অনুমোদিত ঋণ</span>
                  <strong className="text-base font-extrabold text-emerald-300 mt-0.5 block font-mono">
                    {formatTaka(application.approvedAmount || application.requestedAmount)}
                  </strong>
                </div>

                <div className="p-3 rounded-xl bg-amber-500/20 border border-amber-400/40">
                  <span className="text-[10px] text-amber-300 block uppercase font-bold">নির্ধারিত সঞ্চয় আমানত</span>
                  <strong className="text-base font-extrabold text-amber-300 mt-0.5 block font-mono">
                    {formatTaka(application.savingsRequired || Math.round((application.approvedAmount || application.requestedAmount) * 0.1))}
                  </strong>
                </div>

                <div className="p-3 rounded-xl bg-white/5 border border-white/10 col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-slate-400 block uppercase">সুদের হার ও মেয়াদ</span>
                  <span className="text-sm font-bold text-white mt-0.5 block">
                    ৪.৫% • {application.tenureMonths} মাস
                  </span>
                </div>
              </div>

              {application.officerNotes && (
                <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 text-xs text-slate-200">
                  <strong className="text-emerald-400 block text-[11px] mb-0.5">ক্রেডিট অফিসারের মন্তব্য:</strong>
                  <span>{application.officerNotes}</span>
                </div>
              )}

              <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-600/40 text-xs text-emerald-200 leading-relaxed">
                <p>
                  ✓ <strong>পরবর্তী করণীয়:</strong> আপনার ঋণের চেক বা কার্ড ব্যালেন্স উত্তোলনের জন্য মঞ্জুরিপত্রে উল্লেখিত সঞ্চয় আমানত আপনার অ্যাকাউন্টে জমা করুন। সঞ্চয় জমা নিশ্চিত হওয়ামাত্র আপনার নির্বাচিত ব্যাংক বা ওয়ালেটে অর্থ ছাড় করা হবে।
                </p>
              </div>
            </div>
          )}

          {/* 4.5% Loan Schedule Breakdown with 6-month preview & 1st-10th payment window */}
          {schedule && (
            <LoanScheduleBreakdown
              schedule={schedule}
              applicationNumber={application.applicationNumber}
            />
          )}
        </div>
      ) : (
        /* Case 3: No Loan / No Application */
        <div className="rounded-2xl bg-white p-8 text-center border border-slate-200/80 shadow-sm space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <Landmark className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            {language === 'bn' ? 'আপনার কোনো সক্রিয় ঋণ নেই' : 'No Active Loan Record'}
          </h2>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {language === 'bn'
              ? 'সহজ শর্তে মাত্র ৫ মিনিটে প্রয়োজনীয় আর্থিক সহায়তার জন্য আবেদন করুন।'
              : 'Apply in 5 minutes for easy low-interest microfinance credit.'}
          </p>
          <button
            onClick={onApplyNewLoan}
            className="px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition"
          >
            {t('applyLoanBtn')}
          </button>
        </div>
      )}

      {/* Repay Installment Modal */}
      {selectedInstallment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl relative text-slate-900 animate-in fade-in zoom-in duration-150">
            <button
              onClick={() => setSelectedInstallment(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">
              Repay Installment #{selectedInstallment.installmentNumber}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Amount Due: <strong className="text-emerald-800 font-bold">{formatTaka(selectedInstallment.amount)}</strong>
            </p>

            {paymentError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{paymentError}</span>
              </div>
            )}

            {paymentSuccess && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{paymentSuccess}</span>
              </div>
            )}

            <form onSubmit={handlePayInstallment} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Payment Source
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none"
                >
                  <option value="ACCOUNT_BALANCE">Deduct from Account Balance</option>
                  <option value="BKASH">bKash (MFS Transfer)</option>
                  <option value="NAGAD">Nagad (MFS Transfer)</option>
                  <option value="BANK_TRANSFER">Bank Deposit</option>
                  <option value="CASH_AGENT">Cash at Branch Agent</option>
                </select>
              </div>

              {paymentMethod !== 'ACCOUNT_BALANCE' && (
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    TrxID / Receipt Ref (Optional)
                  </label>
                  <input
                    type="text"
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    placeholder="e.g. 9K2840192A"
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none"
                  />
                </div>
              )}

              <p className="text-[11px] text-slate-500">
                Payment updates the loan ledger atomically and reduces total outstanding principal.
              </p>

              <button
                type="submit"
                disabled={isPaying}
                className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-md transition disabled:opacity-60 cursor-pointer"
              >
                {isPaying ? 'Processing Ledger...' : `Confirm ৳${selectedInstallment.amount.toLocaleString()} Payment`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

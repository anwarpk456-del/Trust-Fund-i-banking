import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  CreditCard,
  Lock,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Upload,
  X,
  ShieldCheck,
  ArrowRight,
  Info
} from 'lucide-react';

export interface FeePaymentData {
  paymentMethod: 'BKASH' | 'NAGAD' | 'ROCKET';
  transactionId: string;
  screenshotFile: File | null;
}

interface ApplicationFeePaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  feeAmount: number;
  onConfirmPayment: (data: FeePaymentData) => void | Promise<void>;
  isLoading?: boolean;
  externalError?: string | null;
}

export const ApplicationFeePaymentModal: React.FC<ApplicationFeePaymentModalProps> = ({
  isOpen,
  onClose,
  feeAmount,
  onConfirmPayment,
  isLoading = false,
  externalError = null,
}) => {
  const { language, formatTaka } = useLanguage();
  const isBn = language === 'bn';

  const [selectedMethod, setSelectedMethod] = useState<'BKASH' | 'NAGAD' | 'ROCKET'>('BKASH');
  const [transactionId, setTransactionId] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [copiedNumber, setCopiedNumber] = useState<string | null>(null);
  const [lockedNotice, setLockedNotice] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  // Designated Payment Numbers provided by User:
  // 01923759961 - Bkash Personal
  // 01740075787 - Nagad, Rocket
  const getMethodDetails = () => {
    switch (selectedMethod) {
      case 'BKASH':
        return {
          name: isBn ? 'বিকাশ পার্সোনাল (bKash Personal)' : 'bKash Personal',
          number: '01923759961',
          type: isBn ? 'পার্সোনাল (Send Money)' : 'Personal (Send Money)',
          instructions: isBn
            ? 'বিকাশ অ্যাপ বা *247# ডায়াল করে "Send Money" অপশনে গিয়ে নিচের নম্বরে সঠিক ফি পাঠিয়ে দিন।'
            : 'Open bKash app or dial *247# and choose "Send Money" to the number below.',
          color: 'from-pink-600 to-rose-700',
          badgeColor: 'bg-pink-100 text-pink-800 border-pink-200'
        };
      case 'NAGAD':
        return {
          name: isBn ? 'নগদ পার্সোনাল (Nagad Personal)' : 'Nagad Personal',
          number: '01740075787',
          type: isBn ? 'পার্সোনাল (Send Money)' : 'Personal (Send Money)',
          instructions: isBn
            ? 'নগদ অ্যাপ বা *167# ডায়াল করে "Send Money" অপশনে গিয়ে নিচের নম্বরে সঠিক ফি পাঠিয়ে দিন।'
            : 'Open Nagad app or dial *167# and choose "Send Money" to the number below.',
          color: 'from-orange-600 to-amber-700',
          badgeColor: 'bg-orange-100 text-orange-800 border-orange-200'
        };
      case 'ROCKET':
        return {
          name: isBn ? 'রকেট পার্সোনাল (Rocket Personal)' : 'Rocket Personal',
          number: '01740075787',
          type: isBn ? 'পার্সোনাল (Send Money)' : 'Personal (Send Money)',
          instructions: isBn
            ? 'রকেট অ্যাপ বা *322# ডায়াল করে "Send Money" অপশনে গিয়ে নিচের নম্বরে সঠিক ফি পাঠিয়ে দিন।'
            : 'Open Rocket app or dial *322# and choose "Send Money" to the number below.',
          color: 'from-purple-600 to-indigo-700',
          badgeColor: 'bg-purple-100 text-purple-800 border-purple-200'
        };
    }
  };

  const handleCopyNumber = (num: string) => {
    navigator.clipboard.writeText(num);
    setCopiedNumber(num);
    setTimeout(() => setCopiedNumber(null), 2500);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanTrx = transactionId.trim().toUpperCase();
    if (!cleanTrx && !screenshotFile) {
      setErrorMessage(
        isBn
          ? 'অনুগ্রহ করে ট্রানজেকশন আইডি (TrxID) লিখুন অথবা পেমেন্ট সফল হওয়ার স্ক্রিনশট আপলোড করুন।'
          : 'Please enter the Transaction ID (TrxID) OR upload a payment screenshot.'
      );
      return;
    }

    onConfirmPayment({
      paymentMethod: selectedMethod,
      transactionId: cleanTrx || 'SCREENSHOT-UPLOADED',
      screenshotFile,
    });
  };

  const methodDetails = getMethodDetails();

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 relative my-auto max-h-[95vh] flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-900 via-slate-900 to-teal-950 text-white p-4 sm:p-5 relative shrink-0">
          <button
            onClick={onClose}
            disabled={isLoading}
            className="absolute top-4 right-4 text-slate-300 hover:text-white p-1 rounded-full hover:bg-white/10 transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
              <CreditCard className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-400 block">
                {isBn ? 'বাধ্যতামূলক আবেদন ও প্রসেসিং ফি' : 'MANDATORY APPLICATION & PROCESSING FEE'}
              </span>
              <h2 className="text-base sm:text-lg font-black text-white">
                {isBn ? 'আবেদন ফি জমা দেওয়ার অফিশিয়াল পেমেন্ট গেটওয়ে' : 'Official Application Fee Deposit'}
              </h2>
            </div>
          </div>

          {/* Exact Amount Display */}
          <div className="mt-3.5 p-3 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-emerald-200 block font-bold">
                {isBn ? 'আপনার ঋণের জন্য নির্ধারিত জমা ফি:' : 'Required Deposit Amount:'}
              </span>
              <span className="text-[11px] text-amber-200 font-semibold">
                {isBn ? 'উল্লেখিত সমপরিমাণ টাকা সেন্ড মানি করুন' : 'Send exact amount shown'}
              </span>
            </div>
            <div className="text-right">
              <span className="text-2xl font-black text-amber-300 font-mono block">
                {formatTaka(feeAmount)}
              </span>
              <span className="text-[10px] text-emerald-300 font-semibold">
                {isBn ? '১০০% অটোমেটিক এডমিন ভেরিফিকেশন' : 'Instant Admin Verification'}
              </span>
            </div>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {/* Channel Selector (3 Unlocked: bKash, Nagad, Rocket + 1 Locked: Trust Bank Official Account) */}
          <div>
            <label className="block text-xs font-extrabold text-slate-800 mb-2">
              {isBn ? 'টাকা পাঠানোর মাধ্যম নির্বাচন করুন (বিকাশ, নগদ ও রকেট আনলক করা আছে):' : 'Select Payment Method:'}
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {/* 1. bKash (UNLOCKED) */}
              <button
                type="button"
                onClick={() => {
                  setSelectedMethod('BKASH');
                  setLockedNotice(false);
                }}
                className={`p-3 rounded-xl border text-left transition flex flex-col justify-between gap-1 cursor-pointer ${
                  selectedMethod === 'BKASH'
                    ? 'border-pink-600 bg-pink-50/90 text-pink-950 ring-2 ring-pink-500/40 shadow-sm'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-black text-pink-700">বিকাশ (bKash)</span>
                  <span className="text-[9px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">আনলক</span>
                </div>
                <span className="text-xs font-mono font-black text-slate-900">01923759961</span>
                <span className="text-[10px] text-slate-500">পার্সোনাল (Send Money)</span>
              </button>

              {/* 2. Nagad (UNLOCKED) */}
              <button
                type="button"
                onClick={() => {
                  setSelectedMethod('NAGAD');
                  setLockedNotice(false);
                }}
                className={`p-3 rounded-xl border text-left transition flex flex-col justify-between gap-1 cursor-pointer ${
                  selectedMethod === 'NAGAD'
                    ? 'border-orange-600 bg-orange-50/90 text-orange-950 ring-2 ring-orange-500/40 shadow-sm'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-black text-orange-700">নগদ (Nagad)</span>
                  <span className="text-[9px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">আনলক</span>
                </div>
                <span className="text-xs font-mono font-black text-slate-900">01740075787</span>
                <span className="text-[10px] text-slate-500">পার্সোনাল (Send Money)</span>
              </button>

              {/* 3. Rocket (UNLOCKED) */}
              <button
                type="button"
                onClick={() => {
                  setSelectedMethod('ROCKET');
                  setLockedNotice(false);
                }}
                className={`p-3 rounded-xl border text-left transition flex flex-col justify-between gap-1 cursor-pointer ${
                  selectedMethod === 'ROCKET'
                    ? 'border-purple-600 bg-purple-50/90 text-purple-950 ring-2 ring-purple-500/40 shadow-sm'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-black text-purple-700">রকেট (Rocket)</span>
                  <span className="text-[9px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">আনলক</span>
                </div>
                <span className="text-xs font-mono font-black text-slate-900">01740075787</span>
                <span className="text-[10px] text-slate-500">পার্সোনাল (Send Money)</span>
              </button>

              {/* 4. Trust Bank i-Banking Official Bank Account (LOCKED) */}
              <button
                type="button"
                onClick={() => setLockedNotice(true)}
                className="p-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-100 text-slate-500 text-left flex flex-col justify-between gap-1 cursor-pointer hover:bg-slate-200/70 transition relative"
                title="লক করা আছে"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-[11px] font-black text-slate-700 flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    ট্রাস্ট ব্যাংক আই-ব্যাংকিং
                  </span>
                  <span className="text-[9px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.5 rounded">
                    লক করা
                  </span>
                </div>
                <span className="text-[11px] font-mono font-bold text-slate-400">A/C: 0021-8892045190</span>
                <span className="text-[9px] text-amber-800 font-semibold">অফিশিয়াল ব্যাংক অ্যাকাউন্ট (লকড)</span>
              </button>
            </div>

            {/* Locked Notice when clicking Trust Bank i-Banking */}
            {lockedNotice && (
              <div className="mt-2.5 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2 animate-in fade-in">
                <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="leading-snug">
                  <strong className="block font-bold mb-0.5">ট্রাস্ট ব্যাংক আই-ব্যাংকিং অফিশিয়াল ব্যাংক অ্যাকাউন্ট লক করা আছে:</strong>
                  <span>
                    আবেদন ও প্রসেসিং ফি শুধুমাত্র আনলক করা <strong>বিকাশ (01923759961)</strong>, <strong>নগদ (01740075787)</strong> অথবা <strong>রকেট (01740075787)</strong> নাম্বারে জমা দিতে হবে।
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Selected Payment Account Details Box */}
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-black text-emerald-950 block">
                  {methodDetails.name}
                </span>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {methodDetails.instructions}
                </p>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${methodDetails.badgeColor}`}>
                {methodDetails.type}
              </span>
            </div>

            {/* Official Mobile Number with Copy Button */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-white border border-emerald-300 shadow-xs">
              <div>
                <span className="text-[10px] text-slate-500 block font-bold uppercase">
                  {isBn ? `${methodDetails.name} নাম্বার (টাকা পাঠান ${formatTaka(feeAmount)}):` : 'Send Money Number:'}
                </span>
                <span className="text-lg sm:text-xl font-mono font-black text-slate-900 tracking-wider">
                  {methodDetails.number}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleCopyNumber(methodDetails.number)}
                className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                {copiedNumber === methodDetails.number ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>নাম্বার কপি হয়েছে!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>নাম্বার কপি করুন</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Verification Form: TrxID OR Screenshot */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-[11px] text-blue-950 font-semibold flex items-center gap-2">
              <Info className="w-4 h-4 text-blue-700 shrink-0" />
              <span>
                টাকা পাঠানোর পর নিচে <strong>ট্রানজেকশন আইডি (TrxID) লিখুন</strong> অথবা <strong>স্ক্রিনশট আপলোড করুন</strong> (যেকোনো একটি বা উভয়টি দিলেই সরাসরি এডমিন প্যানেলে চলে যাবে)।
              </span>
            </div>

            {/* Transaction ID Input */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                {isBn ? '১. ট্রানজেকশন আইডি (Transaction ID / TrxID)' : '1. Transaction ID (TrxID)'}
              </label>
              <input
                type="text"
                value={transactionId}
                onChange={(e) => {
                  setTransactionId(e.target.value);
                  setErrorMessage(null);
                }}
                placeholder={isBn ? 'ট্রানজেকশন আইডি লিখুন (যেমন: BK92849102)...' : 'Enter Transaction ID...'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 outline-none uppercase tracking-wider"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="h-px bg-slate-200 flex-1" />
              <span className="text-[10px] font-extrabold text-slate-400 uppercase">অথবা / এবং (OR / AND)</span>
              <div className="h-px bg-slate-200 flex-1" />
            </div>

            {/* Screenshot Upload */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                {isBn ? '২. পেমেন্টের স্ক্রিনশট / রসিদের ছবি আপলোড করুন' : '2. Upload Payment Screenshot / Receipt'}
              </label>

              <div
                className={`p-3 rounded-xl border-2 border-dashed transition flex items-center justify-between ${
                  screenshotFile
                    ? 'border-emerald-500 bg-emerald-50/50'
                    : 'border-slate-300 hover:border-emerald-500 bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 shrink-0">
                    <Upload className="w-5 h-5 text-emerald-700" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {screenshotFile ? screenshotFile.name : (isBn ? 'স্ক্রিনশট ছবি নির্বাচন করুন' : 'Select Screenshot')}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {screenshotFile
                        ? `${(screenshotFile.size / 1024).toFixed(1)} KB — আপলোডের জন্য প্রস্তুত`
                        : (isBn ? 'টাকা পাঠানোর স্ক্রিনশট বা ছবি' : 'Screenshot of payment')}
                    </p>
                  </div>
                </div>

                <label className="cursor-pointer px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs transition shrink-0">
                  {screenshotFile ? (isBn ? 'পরিবর্তন' : 'Change') : (isBn ? 'স্ক্রিনশট দিন' : 'Upload')}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.[0]) {
                        setScreenshotFile(e.target.files[0]);
                        setErrorMessage(null);
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Error Message */}
            {(errorMessage || externalError) && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-red-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{errorMessage || externalError}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={isLoading}
                className="w-1/3 py-3 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs transition cursor-pointer"
              >
                {isBn ? 'ফিরে যান' : 'Back'}
              </button>

              <button
                type="submit"
                disabled={isLoading}
                className="w-2/3 py-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-bold text-xs sm:text-sm shadow-md transition disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <span>{isBn ? 'এডমিন প্যানেলে জমা হচ্ছে...' : 'Submitting...'}</span>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isBn ? 'ফি জমা নিশ্চিত করুন ও সাবমিট করুন' : 'Confirm Fee & Submit'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

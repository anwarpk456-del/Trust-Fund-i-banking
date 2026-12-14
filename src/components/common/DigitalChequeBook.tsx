import React, { useState } from 'react';
import { numberToBanglaWords } from '../../utils/numberToBanglaWords';
import { ShieldCheck, CheckCircle2, Building, Printer, Copy, Check, Lock, Sparkles } from 'lucide-react';

interface DigitalChequeBookProps {
  customerName: string;
  bankName: string;
  branchName?: string;
  bankAccountNumber: string;
  accountHolderName?: string;
  amount: number;
  requiredSavings?: number;
  chequeNumber?: string;
  date?: string;
  status?: string;
  onDepositSavings?: () => void;
  onEditBankDetails?: () => void;
}

export const DigitalChequeBook: React.FC<DigitalChequeBookProps> = ({
  customerName,
  bankName,
  branchName = 'প্রধান শাখা / Head Branch',
  bankAccountNumber,
  accountHolderName,
  amount,
  requiredSavings = Math.round(amount * 0.1),
  chequeNumber = 'TF-CHQ-7829104',
  date = new Date().toLocaleDateString('bn-BD', { year: 'numeric', month: 'long', day: 'numeric' }),
  status = 'PENDING_SAVINGS',
  onDepositSavings,
  onEditBankDetails,
}) => {
  const [copied, setCopied] = useState(false);

  const amountInWords = numberToBanglaWords(amount);
  const formattedAmount = Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const handleCopyChequeNumber = () => {
    navigator.clipboard?.writeText(chequeNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-4">
      {/* Notice Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-amber-500/10 via-emerald-500/10 to-teal-500/10 border-2 border-emerald-600/30 p-4 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Sparkles className="w-5 h-5 text-amber-300" />
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>লোন বিতরণের ডিজিটাল চেক রেডি</span>
              <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full border border-emerald-300">
                যাচাইকৃত
              </span>
            </h4>
            <p className="text-xs text-slate-700 font-medium leading-relaxed">
              একটি নির্দিষ্ট সঞ্চয় (<strong className="text-emerald-800 font-bold">৳ {Number(requiredSavings).toLocaleString('en-IN')}</strong>) জমা করে লোনটি আপনার অ্যাকাউন্টে গ্রহণ করুন।
            </p>
          </div>
        </div>
      </div>

      {/* Realistic Cheque UI */}
      <div className="relative rounded-2xl border-2 border-emerald-800/40 bg-[#fdfbf7] p-5 sm:p-7 shadow-lg overflow-hidden text-slate-800 font-sans print:shadow-none print:border-slate-800">
        {/* Background Watermark & Micro-print Pattern */}
        <div className="absolute inset-0 opacity-[0.04] pointer-events-none select-none flex items-center justify-center">
          <div className="text-6xl font-black text-emerald-950 uppercase rotate-[-20deg] tracking-widest whitespace-nowrap">
            TRUST FUND i-BANKING • OFFICIAL CHEQUE
          </div>
        </div>

        {/* Cheque Header */}
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-3 border-b-2 border-emerald-900/20 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-900 text-amber-300 font-black text-base flex items-center justify-center shadow-xs border border-emerald-700">
              TF
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-base tracking-tight text-emerald-950">
                  ট্রাস্ট ফান্ড আই-ব্যাঙ্কিং লিমিটেড
                </span>
              </div>
              <p className="text-[11px] text-slate-600 font-medium">
                TRUST FUND i-BANKING MICROFINANCE CORP.
              </p>
              <p className="text-[10px] text-slate-500">
                শাখা: {branchName} • বিতরণকারী হিসাব
              </p>
            </div>
          </div>

          {/* Cheque Date Box */}
          <div className="text-right">
            <div className="inline-block bg-white/90 border border-emerald-800/30 px-3 py-1.5 rounded-lg shadow-2xs">
              <span className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider">
                তারিখ / DATE
              </span>
              <span className="font-mono text-xs font-bold text-slate-900">
                {date}
              </span>
            </div>
          </div>
        </div>

        {/* Cheque Body */}
        <div className="relative z-10 py-5 space-y-4">
          {/* Payee / Receiver */}
          <div className="flex flex-col sm:flex-row sm:items-baseline gap-2">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider sm:w-28 shrink-0">
              প্রাপক / PAY TO:
            </span>
            <div className="flex-1 border-b-2 border-dotted border-slate-400 pb-1 flex items-baseline justify-between">
              <span className="font-bold text-base text-slate-950 tracking-wide">
                {customerName || 'সম্মানিত গ্রাহক'}
              </span>
              <span className="text-[11px] text-slate-500 font-medium">বা বাহককে / Or Bearer</span>
            </div>
          </div>

          {/* Amount in Words */}
          <div className="flex flex-col sm:flex-row sm:items-baseline gap-2">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider sm:w-28 shrink-0">
              কথায় / AMOUNT:
            </span>
            <div className="flex-1 border-b-2 border-dotted border-slate-400 pb-1">
              <span className="font-semibold text-sm text-slate-900">
                {amountInWords}
              </span>
            </div>
          </div>

          {/* Bank Account & Amount Box */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 items-center">
            {/* Account Details Box */}
            <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-3">
              <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
                গ্রাহকের প্রাপ্তি ব্যাংক ও একাউন্ট
              </span>
              <div className="mt-1 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-900">{bankName || 'ব্যাংক হিসাব'}</p>
                  <p className="font-mono text-sm font-bold text-emerald-900 mt-0.5">
                    A/C: {bankAccountNumber || '—'}
                  </p>
                  {accountHolderName && (
                    <p className="text-[10px] text-slate-600">হিসাবধারী: {accountHolderName}</p>
                  )}
                </div>
                <Building className="w-5 h-5 text-emerald-700 opacity-60" />
              </div>
            </div>

            {/* Figures Amount Box */}
            <div className="flex justify-start sm:justify-end">
              <div className="inline-flex items-center gap-2 bg-white border-2 border-emerald-800/60 px-4 py-2.5 rounded-xl shadow-xs">
                <span className="text-lg font-black text-emerald-950">৳</span>
                <span className="font-mono text-xl sm:text-2xl font-black text-emerald-900 tracking-tight">
                  {formattedAmount} /-
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Cheque Footer & Signatures */}
        <div className="relative z-10 pt-4 border-t-2 border-emerald-900/20 flex flex-wrap items-end justify-between gap-4">
          {/* Security Barcode & Cheque Number */}
          <div className="space-y-1">
            <div className="font-mono text-xs font-bold text-slate-700 tracking-wider flex items-center gap-2">
              <span>⑈{chequeNumber}⑈ 010260024⑆ 00192837⑈ 10</span>
              <button
                type="button"
                onClick={handleCopyChequeNumber}
                className="text-slate-400 hover:text-slate-700 p-0.5 transition cursor-pointer print:hidden"
                title="Copy Cheque Number"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>বাংলাদেশ ব্যাংক অনুমোদিত ইলেকট্রনিক ক্লিয়ারিং সিকিউরড</span>
            </div>
          </div>

          {/* Institutional Signature & Seal */}
          <div className="text-right space-y-1">
            <div className="inline-block border-b-2 border-slate-700 w-36 text-center pb-1">
              <span className="font-serif italic text-xs text-emerald-900 font-bold">
                M. Rahman
              </span>
            </div>
            <p className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">
              অনুমোদিত স্বাক্ষরকারী / AUTHORIZED SIGNATURE
            </p>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row gap-3 pt-2 print:hidden">
        {onDepositSavings && (
          <button
            type="button"
            onClick={onDepositSavings}
            className="flex-1 py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-200" />
            <span>সঞ্চয় জমা করে লোন গ্রহণ করুন</span>
          </button>
        )}

        <button
          type="button"
          onClick={handlePrint}
          className="py-3 px-4 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-sm transition flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>প্রিন্ট / সেভ করুন</span>
        </button>

        {onEditBankDetails && (
          <button
            type="button"
            onClick={onEditBankDetails}
            className="py-3 px-4 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition flex items-center justify-center cursor-pointer"
          >
            <span>ব্যাংক একাউন্ট পরিবর্তন</span>
          </button>
        )}
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  Percent,
  ChevronDown,
  ChevronUp,
  Printer,
  Sparkles,
  ShieldCheck,
  Landmark
} from 'lucide-react';
import { LoanScheduleCalculation } from '../../types';
import { calculateApplicationFee } from '../../utils/loanFeeCalculator';

interface LoanScheduleBreakdownProps {
  schedule: LoanScheduleCalculation;
  applicationNumber?: string;
  onContinue?: () => void;
  continueButtonText?: string;
}

export const LoanScheduleBreakdown: React.FC<LoanScheduleBreakdownProps> = ({
  schedule,
  applicationNumber,
  onContinue,
  continueButtonText,
}) => {
  const { language, formatTaka } = useLanguage();
  const [showAllInstallments, setShowAllInstallments] = useState(false);

  const displayedInstallments = showAllInstallments
    ? schedule.allInstallments || schedule.upcomingInstallments
    : schedule.upcomingInstallments;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 text-slate-800 animate-in fade-in duration-300">
      {/* Top Banner / Confirmation */}
      <div className="rounded-2xl bg-gradient-to-br from-emerald-800 to-teal-900 text-white p-6 sm:p-7 shadow-lg relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-wrap items-center justify-between gap-4 relative z-10 pb-4 border-b border-emerald-700/60">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center text-emerald-300 border border-white/10">
              <CheckCircle2 className="w-7 h-7 text-emerald-300" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-700/80 text-[11px] font-bold text-emerald-200 uppercase tracking-wider mb-1 border border-emerald-500/30">
                <Percent className="w-3 h-3" />
                ৪.৫% ফিক্সড ইন্টারেস্ট রেট
              </div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                {language === 'bn' ? 'ঋণের কিস্তি হিসাব ও সময়সূচী' : 'Loan Installment Schedule'}
              </h2>
            </div>
          </div>

          {applicationNumber && (
            <div className="bg-emerald-950/60 backdrop-blur-md px-3.5 py-2 rounded-xl border border-emerald-600/40 text-right">
              <p className="text-[10px] uppercase font-bold text-emerald-300 tracking-wider">আবেদন নম্বর</p>
              <p className="font-mono font-black text-sm text-white">{applicationNumber}</p>
            </div>
          )}
        </div>

        {/* 4.5% Interest Calculation Headline */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 relative z-10">
          <div className="bg-white/10 backdrop-blur-sm p-3.5 rounded-xl border border-white/10">
            <p className="text-[11px] text-emerald-200 uppercase font-semibold">
              {language === 'bn' ? 'মূল ঋণ' : 'Principal Amount'}
            </p>
            <p className="text-lg sm:text-xl font-black text-white mt-0.5">
              {formatTaka(schedule.principalAmount)}
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-sm p-3.5 rounded-xl border border-white/10">
            <p className="text-[11px] text-emerald-200 uppercase font-semibold">
              {language === 'bn' ? 'ইন্টারেস্ট রেট' : 'Interest Rate'}
            </p>
            <p className="text-lg sm:text-xl font-black text-emerald-300 mt-0.5 flex items-center gap-1">
              <span>৪.৫%</span>
              <span className="text-xs font-normal text-emerald-200">/বার্ষিক</span>
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-sm p-3.5 rounded-xl border border-white/10">
            <p className="text-[11px] text-emerald-200 uppercase font-semibold">
              {language === 'bn' ? 'মোট সুদ (৪.৫%)' : 'Total 4.5% Interest'}
            </p>
            <p className="text-lg sm:text-xl font-black text-white mt-0.5">
              {formatTaka(schedule.totalInterest)}
            </p>
          </div>

          <div className="bg-emerald-500/20 backdrop-blur-sm p-3.5 rounded-xl border border-emerald-400/30">
            <p className="text-[11px] text-emerald-200 uppercase font-semibold">
              {language === 'bn' ? 'প্রতি মাসের কিস্তি' : 'Monthly Installment'}
            </p>
            <p className="text-lg sm:text-2xl font-black text-white mt-0.5">
              {formatTaka(schedule.monthlyInstallment)}
            </p>
          </div>
        </div>
      </div>

      {/* Real-time Application Fee & Admin-Specified Savings Info */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-amber-900 block">
              বাধ্যতামূলক আবেদন ও প্রসেসিং ফি
            </span>
            <span className="text-sm font-black text-amber-950">
              {formatTaka(calculateApplicationFee(schedule.principalAmount))}
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-amber-200 text-amber-900 text-[10px] font-extrabold">
            অ-ফেরতযোগ্য
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-300 text-xs flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-teal-900 block">
              বাধ্যতামূলক সঞ্চয় আমানত
            </span>
            <span className="text-xs font-bold text-teal-950">
              এডমিন কর্তৃক অ্যাপ্রুভাল লেটারে নির্ধারিত
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-teal-200 text-teal-900 text-[10px] font-extrabold">
            মঞ্জুরিপত্র দ্রষ্টব্য
          </span>
        </div>
      </div>

      {/* Critical Rule Notice: 1st to 10th of Next Month */}
      <div className="p-4 sm:p-5 rounded-2xl bg-amber-50 border-2 border-amber-300/80 shadow-sm flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5">
          <Calendar className="w-5 h-5 stroke-[2.5]" />
        </div>
        <div className="space-y-1">
          <h4 className="text-sm font-bold text-amber-950 flex items-center gap-2">
            <span>কিস্তি পরিশোধের বাধ্যতামূলক নিয়মাবলী</span>
            <span className="px-2 py-0.5 rounded-md bg-amber-200 text-amber-900 text-[10px] font-extrabold uppercase">
              গুরুত্বপূর্ণ
            </span>
          </h4>
          <p className="text-xs text-amber-900 leading-relaxed font-medium">
            পরের মাস থেকে প্রতি ইংরেজি মাসের <strong>১ থেকে ১০ তারিখের মাঝেই</strong> কিস্তির টাকা জমা করতে হবে।
            নির্ধারিত ১-১০ তারিখের পর কিস্তি জমা দিলে সিস্টেম অনুসারে বিলম্বে ফি আরোপিত হতে পারে।
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-3 text-[11px] text-amber-800">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              পরিশোধ সময়: প্রতি মাসের ০১ - ১০ তারিখ
            </span>
            <span className="inline-flex items-center gap-1 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              মুনাফার হার: মাত্র ৪.৫%
            </span>
          </div>
        </div>
      </div>

      {/* 6 Months Installment List (Prompt: ৬ মাসের একটা সিরিয়াল বা তালিকা) */}
      <div className="rounded-2xl bg-white border border-slate-200/90 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-extrabold text-slate-900">
                {showAllInstallments
                  ? `সম্পূর্ণ ${schedule.tenureMonths} মাসের কিস্তির তালিকা`
                  : `প্রথম ৬ মাসের কিস্তির তালিকা (সিরিয়াল নং ১ - ৬)`}
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                {displayedInstallments.length}টি কিস্তি
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {schedule.tenureMonths > 6 && !showAllInstallments
                ? `মোট মেয়াদ ${schedule.tenureMonths} মাস। সহজে দেখার জন্য প্রথম ৬ মাসের কিস্তির তালিকা নিচে দেওয়া হলো:`
                : `প্রতিটি কিস্তি ১ থেকে ১০ তারিখের মধ্যে প্রদেয়`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              title="Print Schedule"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">প্রিন্ট</span>
            </button>
          </div>
        </div>

        {/* Installment Cards / Rows */}
        <div className="divide-y divide-slate-100">
          {displayedInstallments.map((item) => (
            <div
              key={item.installmentNumber}
              className="py-3 sm:py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 hover:bg-slate-50/70 transition px-2 rounded-xl"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-800 font-extrabold text-xs flex items-center justify-center shrink-0 border border-emerald-100">
                  #{item.installmentNumber}
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    কিস্তি নং {item.installmentNumber} ({item.monthNameBn})
                  </p>
                  <p className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1 mt-0.5">
                    <Calendar className="w-3 h-3 text-emerald-600" />
                    পরিশোধের সময়: <strong>{item.dueWindowBn}</strong>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 ml-auto sm:ml-0">
                <div className="text-right">
                  <p className="text-sm font-black text-slate-900 font-mono">
                    {formatTaka(item.amount)}
                  </p>
                  <p className="text-[10px] text-slate-400">প্রতি মাসের কিস্তি</p>
                </div>

                <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold shrink-0">
                  আসন্ন
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Notice for Loans longer than 6 months (e.g. 12, 24, 36 months) */}
        {schedule.hasMoreInstallments && (
          <div className="mt-3 pt-3 border-t border-slate-100">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 space-y-0.5">
                <p className="font-bold text-slate-800">
                  💡 অবশিষ্ট {schedule.tenureMonths - 6} মাসের কিস্তির নিয়ম:
                </p>
                <p className="text-[11px] text-slate-500">
                  {schedule.tenureMonths} মাস মেয়াদী ঋণের বাকি কিস্তিগুলোও পরবর্তী মাসগুলোতে পর্যায়ক্রমে <strong>১ থেকে ১০ তারিখের মধ্যে</strong> একই কিস্তির হারে (৳{schedule.monthlyInstallment.toLocaleString()}) জমা করতে হবে।
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowAllInstallments(!showAllInstallments)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-1 transition cursor-pointer shadow-2xs"
              >
                <span>{showAllInstallments ? 'শুধুমাত্র ৬ মাসের তালিকা দেখুন' : `সম্পূর্ণ ${schedule.tenureMonths} মাসের তালিকা দেখুন`}</span>
                {showAllInstallments ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Action button */}
      {onContinue && (
        <div className="pt-2">
          <button
            type="button"
            onClick={onContinue}
            className="w-full py-4 px-6 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-bold text-sm shadow-md hover:shadow-lg transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{continueButtonText || (language === 'bn' ? 'ড্যাশবোর্ডে ফিরে যান' : 'Go to Dashboard')}</span>
          </button>
        </div>
      )}
    </div>
  );
};

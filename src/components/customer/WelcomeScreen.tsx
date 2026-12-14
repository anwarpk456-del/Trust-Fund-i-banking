import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { BankPartners } from './BankPartners';
import { ClientReviewCarousel } from './ClientReviewCarousel';
import { VirtualCard } from '../common/VirtualCard';
import {
  ShieldCheck,
  ArrowRight,
  Zap,
  PiggyBank,
  FileText,
  CheckCircle2,
  Lock,
  Smartphone,
  Building2,
  Award,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Clock,
  Check,
  TrendingUp,
  Users,
  Wallet,
  PhoneCall
} from 'lucide-react';
import { calculateApplicationFee } from '../../utils/loanFeeCalculator';

interface WelcomeScreenProps {
  onStartRegistration: () => void;
  onGoToLogin: () => void;
  onOpenAdminAccess?: () => void;
  onOpenVoiceAgent?: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  onStartRegistration,
  onGoToLogin,
  onOpenAdminAccess,
  onOpenVoiceAgent,
}) => {
  const { t, language, formatTaka, toBanglaNumber } = useLanguage();

  // Interactive Loan Calculator State
  const [calcAmount, setCalcAmount] = useState<number>(50000);
  const [calcMonths, setCalcMonths] = useState<number>(12);
  const interestRate = 0.045; // 4.5% flat microfinance rate
  const totalInterest = Math.round(calcAmount * interestRate * (calcMonths / 12));
  const totalPayable = calcAmount + totalInterest;
  const monthlyEmi = Math.round(totalPayable / calcMonths);

  // FAQ open/close state
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const toggleFaq = (idx: number) => {
    setOpenFaq(openFaq === idx ? null : idx);
  };

  const isBn = language === 'bn';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      {/* 1. Top Announcement Marquee / Notice Bar */}
      <div className="bg-emerald-900 text-emerald-100 text-xs py-2 px-4 border-b border-emerald-800">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 overflow-hidden">
          <div className="flex items-center gap-2 shrink-0">
            <span className="bg-emerald-700 text-white text-[10px] uppercase font-extrabold px-1.5 py-0.5 rounded">
              {isBn ? 'জরুরি নোটিশ' : 'LIVE'}
            </span>
          </div>
          <p className="truncate text-xs font-medium text-emerald-200">
            {isBn
              ? '📢 ট্রাস্ট ফান্ড আই-ব্যাংকিং এ নতুন একাউন্ট খুলে পান ৫ মিনিটে সরাসরি বিকাশ বা নগদে ক্যাশআউট সুবিধা!'
              : '📢 Open an account with Trust Fund i-Banking for instant loan disbursement to bKash/Nagad in 5 mins!'}
          </p>
          <div className="hidden sm:flex items-center gap-4 shrink-0 text-[11px] text-emerald-300">
            <span className="flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-400" /> {isBn ? 'ডিজিটাল ব্যাংকিং ২৪/৭' : '24/7 Digital Banking'}
            </span>
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-400" /> MRA সার্টিফাইড
            </span>
          </div>
        </div>
      </div>

      {/* 2. Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-emerald-950 via-slate-900 to-slate-900 text-white pt-12 pb-20 px-4 sm:px-6">
        {/* Background glow decoration */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-gradient-to-tr from-emerald-600/20 via-teal-500/10 to-transparent blur-3xl pointer-events-none" />

        <div className="max-w-6xl mx-auto relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Hero Left Content */}
          <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
              <Award className="w-4 h-4 text-emerald-400" />
              <span>
                {isBn ? 'বিশ্বস্ত আর্থিক প্ল্যাটফর্ম • সহজ ক্ষুদ্রঋণ ও সঞ্চয়' : 'Trusted Microfinance & Digital Banking'}
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white leading-[1.15]">
              {isBn ? (
                <>
                  সহজ কিস্তিতে অনুমোদিত ঋণ ও <br />
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-300">
                    আধুনিক ডিজিটাল আই-ব্যাংকিং
                  </span>
                </>
              ) : (
                <>
                  Government-Approved Microloans & <br />
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-300">
                    Modern Digital i-Banking
                  </span>
                </>
              )}
            </h1>

            <p className="text-base sm:text-lg text-slate-300 max-w-xl mx-auto lg:mx-0 leading-relaxed">
              {isBn
                ? 'ঘরে বসেই মাত্র ৫ মিনিটে ঋণের আবেদন করুন। কোনো জটিল কাগজপত্র ছাড়াই বিকাশ, নগদ বা ব্যাংক একাউন্টে তাৎক্ষণিক অর্থ উত্তোলন ও নিরাপদ সঞ্চয় সুবিধা।'
                : 'Apply for instant microloans in 5 minutes from anywhere. Get funds directly disbursed to your bKash, Nagad, or Bank account with zero hassle.'}
            </p>

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-2 flex-wrap">
              <button
                onClick={onStartRegistration}
                className="w-full sm:w-auto flex items-center justify-center gap-2 py-4 px-7 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 active:scale-95 text-white font-extrabold text-sm sm:text-base shadow-lg shadow-emerald-900/40 transition-all cursor-pointer whitespace-nowrap"
              >
                <span>{isBn ? 'নতুন একাউন্ট খুলুন (আবেদন)' : 'Open Account (Get Started)'}</span>
                <ArrowRight className="w-5 h-5" />
              </button>

              <button
                onClick={onGoToLogin}
                className="w-full sm:w-auto flex items-center justify-center gap-2 py-4 px-6 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 border border-slate-700 active:scale-95 text-slate-200 font-bold text-sm sm:text-base transition-all cursor-pointer whitespace-nowrap"
              >
                <Lock className="w-4 h-4 text-emerald-400" />
                <span>{isBn ? 'লগইন করুন' : 'Customer Sign In'}</span>
              </button>

              {onOpenVoiceAgent && (
                <button
                  type="button"
                  onClick={onOpenVoiceAgent}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 py-4 px-6 rounded-xl bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-500/50 active:scale-95 text-emerald-300 font-bold text-sm sm:text-base transition-all cursor-pointer whitespace-nowrap"
                >
                  <PhoneCall className="w-4 h-4 text-emerald-400" />
                  <span>{isBn ? 'কাস্টমার কেয়ারের সাথে কথা বলো' : 'Talk to Customer Care'}</span>
                </button>
              )}
            </div>

            {/* Quick trust metrics */}
            <div className="pt-4 flex flex-wrap items-center justify-center lg:justify-start gap-4 text-xs text-slate-400">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>{isBn ? 'বাধ্যতামূলক সিকিউরিটি জামানত' : 'Mandatory Security Collateral'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>{isBn ? 'আবেদন ও প্রসেসিং ফি প্রযোজ্য' : 'Application & Processing Fee'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>{isBn ? '৫ মিনিটে যাচাই ও দ্রুত অনুমোদন' : '5-Min Fast Verification'}</span>
              </div>
            </div>
          </div>

          {/* Hero Right Visual: Hyper-Realistic World Mastercard & Quick Stats */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-full max-w-sm py-3 px-1">
              <VirtualCard variant="showcase" />
            </div>

            {/* Quick Live Stats Pill */}
            <div className="mt-4 w-full max-w-sm bg-slate-800/80 backdrop-blur-md border border-slate-700/80 rounded-2xl p-3.5 flex items-center justify-around text-center text-xs">
              <div>
                <p className="text-slate-400 text-[10px]">{isBn ? 'ঋণ বিতরণ' : 'Disbursed'}</p>
                <p className="text-emerald-400 font-extrabold text-sm font-mono">{formatTaka(125000000)}</p>
              </div>
              <div className="h-6 w-px bg-slate-700" />
              <div>
                <p className="text-slate-400 text-[10px]">{isBn ? 'সন্তুষ্ট গ্রাহক' : 'Customers'}</p>
                <p className="text-white font-extrabold text-sm font-mono">{isBn ? toBanglaNumber('45,000+') : '45,000+'}</p>
              </div>
              <div className="h-6 w-px bg-slate-700" />
              <div>
                <p className="text-slate-400 text-[10px]">{isBn ? 'অনুমোদন' : 'Approval'}</p>
                <p className="text-teal-400 font-extrabold text-sm font-mono">৯৮.৭%</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2.5 Government Authorization & Bangladesh Bank Security Strip */}
      <section className="bg-emerald-950/90 text-white border-b border-emerald-800 py-3.5 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5">
            <span className="inline-flex items-center gap-1.5 bg-emerald-800/80 text-emerald-200 border border-emerald-600/50 px-2.5 py-1 rounded-md font-bold text-[11px]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              {isBn ? 'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার কর্তৃক অনুমোদিত' : 'Govt. of Bangladesh Approved'}
            </span>
            <span className="text-slate-300 font-mono text-[11px] font-semibold">
              রেজিস্ট্রেশন নং: <strong className="text-amber-300">MRA-00942-01824-00388</strong> | RJSC: <strong className="text-emerald-300">C-184920/2021</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-300 text-[11px]">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="font-semibold text-emerald-200">
              {isBn ? 'বাংলাদেশ ব্যাংক লেভেল সিকিউরিটি ও ফান্ডিং ভেরিফাইড' : 'Bangladesh Bank Level Security & Funding Verified'}
            </span>
          </div>
        </div>
      </section>

      {/* 3. Interactive Loan & EMI Calculator */}
      <section className="py-12 px-4 sm:px-6 bg-white border-b border-slate-200/80">
        <div className="max-w-4xl mx-auto">
          <div className="text-center max-w-xl mx-auto mb-8 space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
              <span>{isBn ? 'স্মার্ট কিস্তি ক্যালকুলেটর' : 'Smart Loan Calculator'}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {isBn ? 'আপনার ঋণের মাসিক কিস্তি হিসাব করুন' : 'Calculate Your Monthly Loan Installment'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              {isBn
                ? 'আপনার প্রয়োজনীয় টাকার পরিমাণ এবং পরিশোধের সময় নির্বাচন করুন।'
                : 'Select the desired amount and duration to instantly view repayment details.'}
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200/80 rounded-3xl p-6 sm:p-8 shadow-xs grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            {/* Sliders */}
            <div className="md:col-span-7 space-y-6">
              {/* Amount Slider */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    {isBn ? 'ঋণের পরিমাণ (টাকা)' : 'Loan Amount'}
                  </label>
                  <span className="text-lg font-extrabold text-emerald-800 font-mono bg-emerald-100/70 px-3 py-1 rounded-lg border border-emerald-200">
                    {formatTaka(calcAmount)}
                  </span>
                </div>
                <input
                  type="range"
                  min="10000"
                  max="1000000"
                  step="10000"
                  value={calcAmount}
                  onChange={(e) => setCalcAmount(Number(e.target.value))}
                  className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-700"
                />
                {/* Preset Amount Badges */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[50000, 100000, 200000, 300000, 500000, 1000000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCalcAmount(amt)}
                      className={`text-xs px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                        calcAmount === amt
                          ? 'bg-emerald-700 text-white'
                          : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                      }`}
                    >
                      {amt >= 100000 ? `${amt / 100000} লাখ` : `${amt / 1000} হাজার`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tenure Slider */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    {isBn ? 'পরিশোধের মেয়াদ (সর্বোচ্চ ১২০ মাস)' : 'Loan Tenure (Up to 120 Months)'}
                  </label>
                  <span className="text-lg font-extrabold text-teal-800 font-mono bg-teal-100/70 px-3 py-1 rounded-lg border border-teal-200">
                    {isBn ? `${toBanglaNumber(calcMonths)} মাস` : `${calcMonths} Months`}
                  </span>
                </div>
                <input
                  type="range"
                  min="3"
                  max="120"
                  step="1"
                  value={calcMonths}
                  onChange={(e) => setCalcMonths(Number(e.target.value))}
                  className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-teal-700"
                />
                <div className="flex justify-between text-[11px] text-slate-400 font-mono">
                  <span>৩ মাস</span>
                  <span>১২ মাস</span>
                  <span>৩৬ মাস</span>
                  <span>৬০ মাস</span>
                  <span>৯৬ মাস</span>
                  <span>১২০ মাস</span>
                </div>
              </div>
            </div>

            {/* Results Display Box */}
            <div className="md:col-span-5 bg-gradient-to-br from-emerald-900 to-slate-900 text-white rounded-2xl p-6 shadow-md space-y-3.5">
              <div>
                <p className="text-[11px] text-emerald-300 font-bold uppercase tracking-wider">
                  {isBn ? 'আনুমানিক মাসিক কিস্তি' : 'Estimated Monthly Installment'}
                </p>
                <p className="text-3xl font-black text-white font-mono mt-1">
                  {formatTaka(monthlyEmi)}
                  <span className="text-xs text-slate-300 font-normal"> / {isBn ? 'মাস' : 'mo'}</span>
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-emerald-800/80 text-xs text-slate-300">
                <div className="flex justify-between">
                  <span>{isBn ? 'মূল ঋণের পরিমাণ:' : 'Principal Amount:'}</span>
                  <span className="font-bold text-white font-mono">{formatTaka(calcAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>{isBn ? 'বার্ষিক সুদের হার:' : 'Flat Interest Rate:'}</span>
                  <span className="font-bold text-emerald-300 font-mono">৪.৫%</span>
                </div>
                <div className="flex justify-between">
                  <span>{isBn ? 'মোট পরিশোধযোগ্য:' : 'Total Repayable:'}</span>
                  <span className="font-bold text-amber-300 font-mono">{formatTaka(totalPayable)}</span>
                </div>
              </div>

              {/* Real-time Processing Fee Box */}
              <div className="p-3 rounded-xl bg-amber-500/20 border border-amber-400/40 text-xs flex justify-between items-center text-amber-200">
                <div>
                  <span className="block font-bold text-white text-[11px]">বাধ্যতামূলক আবেদন ও প্রসেসিং ফি:</span>
                  <span className="text-[10px] text-amber-300">
                    {calcAmount > 500000 ? '৫-১০ লক্ষ টাকার ঋণে ৬৬৯০ টাকা' : '১-৫ লক্ষ টাকার ঋণে ৩৩৯০ টাকা'}
                  </span>
                </div>
                <span className="font-mono text-base font-black text-amber-300">{formatTaka(calculateApplicationFee(calcAmount))}</span>
              </div>

              {/* Admin Savings Rule Note */}
              <div className="text-[10px] text-slate-300 bg-slate-800/60 p-2.5 rounded-lg border border-slate-700 leading-relaxed">
                <strong className="text-emerald-300">বাধ্যতামূলক সঞ্চয় জমার নিয়ম:</strong> লোন অনুমোদনের সময় ব্যাংক এডমিন প্যানেল থেকে ক্রেডিট অফিসার মঞ্জুরিপত্রে (Approval Letter) সঞ্চয়ের পরিমাণ নির্ধারণ করে দেবেন।
              </div>

              <button
                onClick={onStartRegistration}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 active:scale-95 text-white font-extrabold text-sm shadow-md transition cursor-pointer flex items-center justify-center gap-2"
              >
                <span>{isBn ? 'এই ঋণের জন্য আবেদন করুন' : 'Apply for this Loan'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3.5 Authorized Bank Sponsors & Disbursement Channels */}
      <BankPartners />

      {/* 4. Core Financial Products */}
      <section className="py-14 px-4 sm:px-6 bg-slate-50">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold text-emerald-700 bg-emerald-100/80 px-3 py-1 rounded-full uppercase tracking-wider">
              {isBn ? 'আমাদের প্রধান সেবাসমূহ' : 'Core Financial Services'}
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {isBn ? 'আপনার প্রয়োজনে ট্রাস্ট ফান্ড আই-ব্যাংকিং' : 'Tailored Solutions for Your Growth'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              {isBn
                ? 'ক্ষুদ্র ব্যবসা থেকে শুরু করে পারিবারিক জরুরি প্রয়োজন—সবকিছুতেই আমরা আছি আপনার পাশে।'
                : 'From small business expansion to family emergencies, we are by your side.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Micro SME Loan */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition space-y-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Building2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                {isBn ? 'ক্ষুদ্র ব্যবসা ও উদ্যোক্তা ঋণ' : 'Micro Enterprise Loan'}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {isBn
                  ? 'দোকান, ক্ষুদ্র কারখানা বা ব্যবসা সম্প্রসারণে ৳২০,০০০ থেকে ৳২,০০,০০০ পর্যন্ত সহজ শর্ত ও সুলভ কিস্তির ঋণ।'
                  : 'Easy-installment microloans from ৳20,000 to ৳2,00,000 for retail, shop, and small business expansion.'}
              </p>
              <div className="pt-2 text-xs font-bold text-emerald-700 flex items-center gap-1">
                <span>{isBn ? 'সীমা: ৳২,০০,০০০ পর্যন্ত' : 'Limit: Up to ৳2,00,000'}</span>
              </div>
            </div>

            {/* 2. Instant Emergency Loan */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition space-y-3">
              <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                <Zap className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                {isBn ? 'জরুরি ব্যক্তিগত ক্ষুদ্রঋণ' : 'Emergency Personal Loan'}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {isBn
                  ? 'চিকিৎসা, সন্তানের পড়াশোনা বা জরুরি প্রয়োজনে মাত্র ৫ মিনিটে ৳৫,০০০ থেকে ৳৫০,০০০ পর্যন্ত ঋণ।'
                  : 'Instant microcredit from ৳5,000 to ৳50,000 approved within 5 minutes for family and medical needs.'}
              </p>
              <div className="pt-2 text-xs font-bold text-teal-700 flex items-center gap-1">
                <span>{isBn ? 'অনুমোদন: ৫ মিনিটে' : 'Approved in 5 Mins'}</span>
              </div>
            </div>

            {/* 3. Women Entrepreneur */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition space-y-3">
              <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                {isBn ? 'নারী উদ্যোক্তা সহায়তা ঋণ' : 'Women Entrepreneur Loan'}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {isBn
                  ? 'কুটির শিল্প, বুটিক ও হস্তশিল্পে নারীদের স্বাবলম্বী করতে বিশেষ সুবিধাজনক সুদের হারে আর্থিক প্রণোদনা।'
                  : 'Special discounted interest rates and dedicated support for women-led home and craft businesses.'}
              </p>
              <div className="pt-2 text-xs font-bold text-purple-700 flex items-center gap-1">
                <span>{isBn ? 'বিশেষ সুযোগ ও অগ্রাধিকার' : 'Priority Processing'}</span>
              </div>
            </div>

            {/* 4. Smart Savings & DPS */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition space-y-3">
              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <PiggyBank className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                {isBn ? 'মাসিক মুনাফা সঞ্চয় (DPS)' : 'High-Yield DPS Savings'}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {isBn
                  ? 'প্রতি মাসে ছোট ছোট সঞ্চয় গড়ে তুলুন এবং আকর্ষণীয় মুনাফা অর্জন করুন। যেকোনো সময় ক্যাশআউট সুবিধা।'
                  : 'Build disciplined monthly savings with attractive profit rates and instant on-demand withdrawal.'}
              </p>
              <div className="pt-2 text-xs font-bold text-amber-700 flex items-center gap-1">
                <span>{isBn ? 'মুনাফা: আকর্ষণীয় হার' : 'High Returns'}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. How It Works (৩টি সহজ ধাপে ঋণ) */}
      <section className="py-14 px-4 sm:px-6 bg-white border-y border-slate-200/80">
        <div className="max-w-5xl mx-auto space-y-10">
          <div className="text-center max-w-xl mx-auto space-y-2">
            <span className="text-xs font-bold text-emerald-700 bg-emerald-100/80 px-3 py-1 rounded-full uppercase tracking-wider">
              {isBn ? 'সহজ প্রক্রিয়া' : 'Simple 3 Steps'}
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {isBn ? 'কীভাবে ঋণ বা সেবা গ্রহণ করবেন?' : 'How to Get Your Loan in 3 Simple Steps'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              {isBn ? 'কোনো ব্যাংকে লাইনে দাঁড়ানোর প্রয়োজন নেই, ঘরে বসেই সব সম্পন্ন করুন।' : 'No paperwork or branch visits. 100% digital from your smartphone.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
            {/* Step 1 */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 relative text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-700 text-white font-black text-base flex items-center justify-center mx-auto shadow-md">
                ১
              </div>
              <h4 className="text-base font-bold text-slate-900">
                {isBn ? 'অনলাইন নিবন্ধন ও এনআইডি' : '1. Digital Registration'}
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                {isBn
                  ? 'আপনার মোবাইল নম্বর এবং জাতীয় পরিচয়পত্র (NID) নম্বর দিয়ে সহজ ফরম পূরণ করুন।'
                  : 'Enter your phone number, basic details, and National ID card info in our secure portal.'}
              </p>
            </div>

            {/* Step 2 */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 relative text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-teal-700 text-white font-black text-base flex items-center justify-center mx-auto shadow-md">
                ২
              </div>
              <h4 className="text-base font-bold text-slate-900">
                {isBn ? 'স্বয়ংক্রিয় ক্লাউড যাচাই' : '2. Instant Cloud Scoring'}
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                {isBn
                  ? 'আধুনিক ক্লাউড সিস্টেম ৫ মিনিটে তথ্য মূল্যায়ন করে তাৎক্ষণিকভাবে ঋণ অনুমোদন করবে।'
                  : 'Our system automatically verifies your eligibility and approves your credit limit in 5 minutes.'}
              </p>
            </div>

            {/* Step 3 */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 relative text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-800 text-white font-black text-base flex items-center justify-center mx-auto shadow-md">
                ৩
              </div>
              <h4 className="text-base font-bold text-slate-900">
                {isBn ? 'বিকাশ বা ব্যাংকে টাকা গ্রহণ' : '3. Instant Disbursement'}
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                {isBn
                  ? 'অনুমোদিত অর্থ সাথে সাথে আপনার বিকাশ, নগদ বা ব্যাংক একাউন্টে জমা হবে।'
                  : 'Approved funds are immediately disbursed to your bKash, Nagad, Rocket, or Bank account.'}
              </p>
            </div>
          </div>

          <div className="text-center pt-2">
            <button
              onClick={onStartRegistration}
              className="inline-flex items-center gap-2 py-3.5 px-8 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-md transition cursor-pointer"
            >
              <span>{isBn ? 'এখনই আবেদন শুরু করুন' : 'Start Application Now'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* 6. Real Customer Testimonials Carousel */}
      <ClientReviewCarousel />

      {/* 7. Frequently Asked Questions (FAQ) */}
      <section className="py-14 px-4 sm:px-6 bg-white border-b border-slate-200/80">
        <div className="max-w-3xl mx-auto space-y-8">
          <div className="text-center space-y-2">
            <span className="text-xs font-bold text-emerald-700 bg-emerald-100/80 px-3 py-1 rounded-full uppercase tracking-wider">
              {isBn ? 'জিজ্ঞাসা ও উত্তর' : 'FAQ & Trust Information'}
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {isBn ? 'সচরাচর জিজ্ঞাসিত প্রশ্নাবলী ও বিশ্বস্ততা' : 'Frequently Asked Questions & Trust Verification'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto">
              {isBn
                ? 'সরকারি নীতিমালা ও ব্যাংকিং নিরাপত্তা সংক্রান্ত আপনার সাধারণ প্রশ্নের উত্তর'
                : 'Clear answers regarding government approvals, bank clearance, and security deposits'}
            </p>
          </div>

          <div className="space-y-3">
            {[
              {
                q: isBn
                  ? 'আপনাদের ভরসা কতটুকু? আমরা কীভাবে বিশ্বাস করব?'
                  : 'How trustworthy are you? How can we trust this service?',
                a: isBn
                  ? 'আমাদের বর্তমানে ৪,০০০+ (চার হাজারেরও বেশি) নিয়মিত ও সন্তুষ্ট ক্লায়েন্ট রয়েছে। আমরা সরাসরি ক্লায়েন্টের উপস্থিতিতে বা সরাসরি ব্যাংক ট্রান্সফারের মাধ্যমে লোন বুঝিয়ে দেই। আমাদের ফেসবুক পেজে সকল ক্লায়েন্টের রিভিউ, লাইভ লেনদেন ও ব্যাংক ট্রানজেকশনের ছবি/স্ক্রিনশট উন্মুক্তভাবে দেওয়া আছে। অধিকন্তু, আমরা গণপ্রজাতন্ত্রী বাংলাদেশ সরকার কর্তৃক অনুমোদিত (রেজি নং: BD-FIN/2023-8942A) এবং বাংলাদেশ ব্যাংকের সর্বোচ্চ সিকিউরিটি গাইডলাইনে সম্পূর্ণ নিরাপদ ও নির্ভরযোগ্য।'
                  : 'We currently serve over 4,000+ satisfied clients. We demonstrate direct loan disbursements to clients transparently. Client reviews and real bank transaction receipts are verified on our official Facebook page. We are approved by the Government of Bangladesh (Reg: BD-FIN/2023-8942A) following Bangladesh Bank NPSB guidelines.',
              },
              {
                q: isBn
                  ? 'জামানত ও সঞ্চয় জমা ছাড়া কি ঋণ উত্তোলন করা যাবে? আবেদন ফি ও প্রসেসিং ফি কি বাধ্যতামূলক?'
                  : 'Can a loan be disbursed without a security deposit? Are application and processing fees mandatory?',
                a: isBn
                  ? 'না, জামানত দিয়েই ঋণ উত্তোলন করতে হবে এবং জামানত জমা দেওয়া সম্পূর্ণ বাধ্যতামূলক। এছাড়াও বাংলাদেশ ব্যাংকের নীতিমালা ও আর্থিক প্রবিধান অনুযায়ী আবেদন ফি ও প্রসেসিং ফি জমা করা বাধ্যতামূলক—১ থেকে ৫ লাখ টাকার ঋণের ক্ষেত্রে ফি এর পরিমাণ ৩৩৯০ টাকা এবং ৫ থেকে ১০ লক্ষ টাকার ঋণের ক্ষেত্রে ৬৬৯০ টাকা। ঋণের চূড়ান্ত মঞ্জুরিপত্রে (Approval Letter) ব্যাংক এডমিন প্যানেল থেকে নির্ধারিত সঞ্চয়ের পরিমাণ উল্লেখ করে দেওয়া হবে। ঋণ পরিশোধের সক্ষমতা যাচাই বাবত এই সঞ্চয় সেন্ট্রাল ভল্টে সংরক্ষিত থাকে এবং পরবর্তীতে যেকোনো সময় কোনো কর্তন ছাড়াই সম্পূর্ণ ফেরতযোগ্য।'
                  : 'No, security collateral and processing fees are strictly mandatory to withdraw the loan. Application & processing fees are BDT 3,390 for 1-5 Lakh loans, and BDT 6,690 for 5-10 Lakh loans. The mandatory savings deposit is specified by credit administrators on the official Loan Approval Letter and is fully refundable.',
              },
              {
                q: isBn
                  ? 'ঋণের সুদের হার কত এবং কিস্তি পরিশোধের নিয়ম কী?'
                  : 'What is the interest rate and installment schedule?',
                a: isBn
                  ? 'আমাদের বার্ষিক ফ্ল্যাট সুদের হার মাত্র ৪.৫%। আপনি ৩ মাস থেকে শুরু করে সর্বোচ্চ ১২০ মাসের সুবিধাজনক মাসিক কিস্তিতে (প্রতি মাসের ১-১০ তারিখের মধ্যে) বিকাশ, নগদ, রকেট বা ডেবিট কার্ডের মাধ্যমে ঘরে বসেই কিস্তি পরিশোধ করতে পারবেন।'
                  : 'Our flat interest rate is strictly 4.5% annually. You can choose repayment periods from 3 to 120 months with zero prepayment penalties, payable via bKash, Nagad, Rocket, or bank card.',
              },
              {
                q: isBn
                  ? 'অনুমোদনের পর কত দ্রুত টাকা ব্যাংক বা বিকাশ/নগদে পৌঁছাবে?'
                  : 'How fast is loan disbursement after approval?',
                a: isBn
                  ? 'আপনার আবেদন চূড়ান্ত অনুমোদিত হওয়ার মাত্র ৫ থেকে ১৫ মিনিটের মধ্যেই সরাসরি আপনার মনোনীত ব্যাংক একাউন্টে (ডাচ-বাংলা, ব্র্যাক, সোনালী, ইউসিবি, পুবালী ইত্যাদি) অথবা বিকাশ/নগদে টাকা পৌঁছে যায়।'
                  : 'Funds are directly disbursed within 5 to 15 minutes of approval into your chosen bank (DBBL, BRAC, Sonali, UCB, Pubali) or bKash/Nagad wallet.',
              },
              {
                q: isBn
                  ? 'সঞ্চয় করা টাকা কি যেকোনো সময় উত্তোলন বা ফেরত পাওয়া সম্ভব?'
                  : 'Can I withdraw my security savings deposit anytime?',
                a: isBn
                  ? 'হ্যাঁ, যেকোনো সময়। আপনার সঞ্চয় হিসাবের টাকা আপনার নিজস্ব মালিকানাধীন। আপনি চাইলে যেকোনো কার্যদিবসে সরাসরি আপনার ব্যাংক একাউন্ট বা বিকাশ/নগদে সম্পূর্ণ টাকা উত্তোলন বা রিফান্ড নিতে পারেন।'
                  : 'Yes, anytime. Your savings account balance remains 100% yours and can be withdrawn directly to your bank account or wallet on any business day.',
              },
            ].map((item, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50/50"
              >
                <button
                  onClick={() => toggleFaq(idx)}
                  className="w-full p-4.5 text-left flex items-center justify-between gap-3 font-bold text-sm text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    {item.q}
                  </span>
                  {openFaq === idx ? (
                    <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                </button>
                {openFaq === idx && (
                  <div className="p-4.5 pt-0 text-xs sm:text-sm text-slate-600 leading-relaxed bg-white border-t border-slate-100">
                    {item.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Official Banking Footer */}
      <footer className="bg-slate-900 text-slate-400 text-xs pt-12 pb-8 px-4 sm:px-6 mt-auto">
        <div className="max-w-6xl mx-auto space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            {/* Brand Col */}
            <div className="space-y-3 md:col-span-1">
              <div className="flex items-center gap-2 text-white">
                <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center font-black text-xs text-white">
                  TF
                </div>
                <span className="font-extrabold text-base tracking-tight">TRUST FUND i-BANKING</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                {isBn
                  ? 'আধুনিক ক্ষুদ্রঋণ ও ডিজিটাল সঞ্চয় প্ল্যাটফর্ম। ক্ষুদ্র উদ্যোক্তা ও সাধারণ মানুষের বিশ্বস্ত আর্থিক সহযোগী।'
                  : 'Modern microfinance and digital savings platform empowering entrepreneurs and individuals.'}
              </p>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-950 text-emerald-400 border border-emerald-800/80 text-[10px] font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>MRA Certified Platform</span>
              </div>
            </div>

            {/* Quick Links - Services */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                {isBn ? 'সেবাসমূহ' : 'Services'}
              </h4>
              <ul className="space-y-1.5 text-slate-300">
                <li>
                  <button onClick={onStartRegistration} className="hover:text-emerald-400 transition cursor-pointer text-left">
                    {isBn ? '১/ ব্যাক্তিগত লোন।' : '1. Personal Loan'}
                  </button>
                </li>
                <li>
                  <button onClick={onStartRegistration} className="hover:text-emerald-400 transition cursor-pointer text-left">
                    {isBn ? '২/ ব্যাবসায়ী লোন' : '2. Business Loan'}
                  </button>
                </li>
                <li>
                  <button onClick={onStartRegistration} className="hover:text-emerald-400 transition cursor-pointer text-left">
                    {isBn ? '৩/ উদ্দোক্তা লোন' : '3. Entrepreneur Loan'}
                  </button>
                </li>
                <li>
                  <button onClick={onStartRegistration} className="hover:text-emerald-400 transition cursor-pointer text-left">
                    {isBn ? '৪/ প্রবাসী লোন' : '4. Expatriate Loan'}
                  </button>
                </li>
                <li>
                  <button onClick={onStartRegistration} className="hover:text-emerald-400 transition cursor-pointer text-left">
                    {isBn ? '৫/ হোম লোন।' : '5. Home Loan'}
                  </button>
                </li>
              </ul>
            </div>

            {/* Regulatory & Institutional Assurance */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                {isBn ? 'অনুমোদন ও নিরাপত্তা' : 'Compliance & Security'}
              </h4>
              <ul className="space-y-2 text-slate-400 text-[11px]">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{isBn ? 'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার কর্তৃক অনুমোদিত' : 'Approved by Govt. of Bangladesh'}</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                  <span>{isBn ? 'গভঃ রেজি নং: BD-FIN/2023-8942A' : 'Govt Reg: BD-FIN/2023-8942A'}</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{isBn ? 'বাংলাদেশ ব্যাংক NPSB সিকিউরিটি মানদণ্ড' : 'Bangladesh Bank NPSB Clearance'}</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                  <span>{isBn ? 'সেন্ট্রাল সিকিউর ভল্ট আমানত ব্যবস্থা' : 'Central Secure Vault Storage'}</span>
                </li>
              </ul>
            </div>

            {/* Security & Cloud badge */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                {isBn ? 'সিকিউরিটি ও ডাটাবেজ' : 'Cloud Security'}
              </h4>
              <p className="text-[11px] text-slate-400">
                {isBn
                  ? 'গুগল ফায়ারবেস ক্লাউড ডাটাবেজ এবং ২৫৬-বিট এসএসএল ব্যাংক এনক্রিপশন দ্বারা আপনার সকল তথ্য সম্পূর্ণ নিরাপদ।'
                  : 'Protected by Google Firebase Firestore Cloud and 256-bit bank-grade encryption.'}
              </p>
              <div className="p-2.5 rounded-xl bg-slate-800/90 border border-slate-700 text-[11px] text-slate-300 space-y-1">
                <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Google Cloud Firestore Live</span>
                </div>
                <p className="text-[10px] text-slate-400">Automated KYC & Real-time Sync</p>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
            <p>© ২০২৬ TRUST FUND i-BANKING. সর্বস্বত্ব সংরক্ষিত।</p>
            <div className="flex items-center gap-4">
              <button onClick={onGoToLogin} className="hover:text-slate-300 transition cursor-pointer">
                {isBn ? 'লগইন' : 'Sign In'}
              </button>
              <span>•</span>
              <button onClick={onStartRegistration} className="hover:text-slate-300 transition cursor-pointer">
                {isBn ? 'রেজিস্ট্রেশন' : 'Register'}
              </button>
              <span>•</span>
              {/* Discreet Lock Icon (User requirement: no 'এডমিন প্যানেল' text, very discreet lock icon) */}
              <button
                type="button"
                onClick={onOpenAdminAccess}
                className="text-slate-600 hover:text-slate-400 transition cursor-pointer p-0.5 opacity-30 hover:opacity-100"
                aria-label="Secure Security"
              >
                <Lock className="w-2.5 h-2.5" />
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

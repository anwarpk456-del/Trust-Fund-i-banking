import React from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { ShieldCheck, Landmark, CheckCircle2, Sparkles } from 'lucide-react';

interface BankPartnerItem {
  id: string;
  nameBn: string;
  nameEn: string;
  logo: string;
  channel: string;
  accentBar: string;
  hoverBorder: string;
  badgeClass: string;
  logoScale?: string;
}

const AUTHORIZED_BANKS: BankPartnerItem[] = [
  {
    id: 'dbbl',
    nameBn: 'ডাচ-বাংলা ব্যাংক',
    nameEn: 'Dutch-Bangla Bank',
    logo: '/assets/aistudio/Dutch_c47368e8.png',
    channel: 'Rocket / BEFTN',
    accentBar: 'from-blue-600 via-red-500 to-emerald-600',
    hoverBorder: 'hover:border-emerald-400/80',
    badgeClass: 'text-emerald-700 bg-emerald-50 border-emerald-200/80',
    logoScale: 'scale-110',
  },
  {
    id: 'brac',
    nameBn: 'ব্র্যাক ব্যাংক পিএলসি',
    nameEn: 'BRAC Bank PLC',
    logo: '/assets/aistudio/Brac_94ceac57.jpg',
    channel: 'NPSB Instant',
    accentBar: 'from-sky-600 via-blue-600 to-amber-400',
    hoverBorder: 'hover:border-sky-400/80',
    badgeClass: 'text-sky-700 bg-sky-50 border-sky-200/80',
    logoScale: 'scale-105',
  },
  {
    id: 'islami',
    nameBn: 'ইসলামী ব্যাংক বাংলাদেশ',
    nameEn: 'Islami Bank Bangladesh',
    logo: '/assets/aistudio/Islami_1365c8ac.jpg',
    channel: 'CellFin / MFS',
    accentBar: 'from-emerald-700 via-green-600 to-emerald-500',
    hoverBorder: 'hover:border-green-500/80',
    badgeClass: 'text-emerald-800 bg-emerald-50 border-emerald-200/80',
    logoScale: 'scale-105',
  },
  {
    id: 'pubali',
    nameBn: 'পূবালী ব্যাংক পিএলসি',
    nameEn: 'Pubali Bank PLC',
    logo: '/assets/aistudio/Pubali_7439fa4a.png',
    channel: 'Fast RTGS',
    accentBar: 'from-green-700 via-emerald-600 to-teal-500',
    hoverBorder: 'hover:border-teal-400/80',
    badgeClass: 'text-teal-800 bg-teal-50 border-teal-200/80',
    logoScale: 'scale-110',
  },
  {
    id: 'ucb',
    nameBn: 'ইউনাইটেড কমার্শিয়াল ব্যাংক',
    nameEn: 'UCB Bank PLC',
    logo: '/assets/aistudio/UCB_fffa84ce.jpg',
    channel: 'Upay / Instant',
    accentBar: 'from-red-600 via-rose-500 to-slate-600',
    hoverBorder: 'hover:border-rose-400/80',
    badgeClass: 'text-rose-700 bg-rose-50 border-rose-200/80',
    logoScale: 'scale-100',
  },
];

// Repeat 2x per track half so ultra-wide screens stay completely filled,
// then render two identical halves for a 100% seamless infinite marquee loop.
const TRACK_ITEMS = [...AUTHORIZED_BANKS, ...AUTHORIZED_BANKS];

export const BankPartners: React.FC = () => {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  return (
    <section className="py-14 bg-gradient-to-b from-white via-slate-50/60 to-white border-y border-slate-200/80 overflow-hidden">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto space-y-2.5">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200 shadow-2xs">
            <Landmark className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              {isBn
                ? 'অনুমোদিত ব্যাংকিং ও ডিসবার্সমেন্ট পার্টনার'
                : 'Authorized Banking & Settlement Partners'}
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {isBn
              ? 'বাংলাদেশ ব্যাংক অনুমোদিত শীর্ষ ব্যাংক চ্যানেল'
              : 'Direct Disbursement via Bangladesh’s Top Scheduled Banks'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            {isBn
              ? 'আপনার অনুমোদিত ঋণের টাকা সরাসরি স্থানান্তরিত হয় দেশের শীর্ষস্থানীয় তফসিলি ব্যাংক সমূহে।'
              : 'Instant BEFTN / NPSB credit into your personal account across premier commercial banks.'}
          </p>
        </div>
      </div>

      {/* Smooth Infinite Flowing Bank Logo Carousel */}
      <div className="relative mt-8 mb-8">
        {/* Soft left & right edge fade gradients */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-28 z-10 bg-gradient-to-r from-white via-white/85 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-28 z-10 bg-gradient-to-l from-white via-white/85 to-transparent"
        />

        <div className="bank-marquee-wrapper overflow-hidden py-3">
          <div className="bank-marquee-track">
            {[0, 1].map((halfIndex) => (
              <div
                key={halfIndex}
                aria-hidden={halfIndex === 1}
                className="flex items-stretch gap-4 sm:gap-5 pr-4 sm:pr-5 shrink-0"
              >
                {TRACK_ITEMS.map((bank, idx) => (
                  <div
                    key={`${halfIndex}-${bank.id}-${idx}`}
                    className={`group relative w-56 sm:w-64 shrink-0 rounded-2xl bg-white border border-slate-200/90 ${bank.hoverBorder} shadow-sm hover:shadow-xl hover:-translate-y-1.5 transition-all duration-300 overflow-hidden flex flex-col`}
                  >
                    {/* Top subtle brand shimmer bar */}
                    <div
                      className={`h-1 w-full bg-gradient-to-r ${bank.accentBar} opacity-75 group-hover:opacity-100 transition-opacity`}
                    />

                    {/* Official Original Bank Logo Showcase */}
                    <div className="px-5 pt-5 pb-3 flex items-center justify-center">
                      <div className="w-full h-20 sm:h-22 rounded-xl bg-white flex items-center justify-center px-3 py-2 overflow-hidden">
                        <img
                          src={bank.logo}
                          alt={`${bank.nameEn} Official Logo`}
                          loading="eager"
                          draggable={false}
                          className={`max-h-16 max-w-full w-auto object-contain select-none transition-transform duration-300 group-hover:scale-110 ${bank.logoScale || ''}`}
                        />
                      </div>
                    </div>

                    {/* Divider */}
                    <div className="mx-4 h-px bg-slate-100" />

                    {/* Bank Title & Channel Metadata */}
                    <div className="px-4 py-3 flex items-center justify-between gap-2 bg-slate-50/50 group-hover:bg-white transition-colors mt-auto">
                      <div className="min-w-0">
                        <p className="font-extrabold text-xs text-slate-900 truncate">
                          {isBn ? bank.nameBn : bank.nameEn}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono truncate">
                          {bank.nameEn}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full border ${bank.badgeClass}`}
                      >
                        <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                        <span>{bank.channel}</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Subtle interactive caption */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-1 flex items-center justify-center gap-2 text-[11px] text-slate-400">
          <Sparkles className="w-3 h-3 text-emerald-500" />
          <span>
            {isBn
              ? 'ডাচ-বাংলা • ব্র্যাক • ইসলামী ব্যাংক • পূবালী • ইউসিবি — ২৪/৭ স্বয়ংক্রিয় চ্যানেল সক্রিয়'
              : 'DBBL • BRAC • Islami Bank • Pubali • UCB — 24/7 Automated Disbursement Active'}
          </span>
        </div>
      </div>

      {/* Security / Bangladesh Bank Compliance Note */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-2 text-slate-700">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="font-semibold">
              {isBn
                ? 'বাংলাদেশ ব্যাংক টিয়ার-৪ সিকিউরিটি প্রটোকল এবং NPSB / BEFTN সরাসরি নিয়ন্ত্রিত'
                : 'Secured via Bangladesh Bank Tier-4 Financial Security Protocol & NPSB/BEFTN'}
            </span>
          </div>
          <span className="font-mono text-[11px] text-emerald-800 font-bold bg-white px-3 py-1 rounded-lg border border-slate-200">
            BB-CSF COMPLIANT • 256-BIT SSL
          </span>
        </div>
      </div>
    </section>
  );
};

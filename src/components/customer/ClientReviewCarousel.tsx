import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  Star,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
  Building2,
  Clock,
  ArrowRight,
  Quote
} from 'lucide-react';

interface ReviewItem {
  id: number;
  name: string;
  location: string;
  profession: string;
  gender: 'male' | 'female';
  amount: number;
  bankName: string;
  bankChannel: string;
  txId: string;
  rating: number;
  reviewBn: string;
  reviewEn: string;
  date: string;
}

const REVIEWS_DATA: ReviewItem[] = [
  {
    id: 1,
    name: 'মোঃ রফিকুল ইসলাম',
    location: 'বগুড়া সদর',
    profession: 'মুদি ও পাইকারি ব্যবসায়ী',
    gender: 'male',
    amount: 150000,
    bankName: 'ডাচ-বাংলা ব্যাংক (DBBL)',
    bankChannel: 'ডাচ-বাংলা ব্যাংক একাউন্টে জমা',
    txId: 'DBBL-982410',
    rating: 5,
    reviewBn:
      'দোকানের জন্য জরুরি মালামাল তোলার জন্য দেড় লাখ টাকা প্রয়োজন ছিল। নির্ধারিত জামানত ও প্রসেসিং ফি জমা করার পর মাত্র ১৫ মিনিটে আমার ডাচ-বাংলা ব্যাংক একাউন্টে সরাসরি ফান্ড ট্রান্সফার করে দেয়। সরকারি অনুমোদন ও মাত্র ৪.৫% কিস্তির সুবিধা পেয়ে আমি সম্পূর্ণ সন্তুষ্ট ও নিশ্চিন্ত।',
    reviewEn:
      'Needed 150k for shop inventory. After completing mandatory security deposit and processing fee, received funds directly into my Dutch-Bangla Bank account in 15 mins. Truly trusted and legally compliant.',
    date: '২ দিন আগে'
  },
  {
    id: 2,
    name: 'সুলতানা রাজিয়া',
    location: 'চৌদ্দগ্রাম, কুমিল্লা',
    profession: 'বুটিক ও অনলাইন উদ্যোক্তা',
    gender: 'female',
    amount: 80000,
    bankName: 'ব্র্যাক ব্যাংক (BRAC Bank)',
    bankChannel: 'ব্র্যাক ব্যাংক সেভিংস একাউন্ট',
    txId: 'BRAC-441892',
    rating: 5,
    reviewBn:
      'নারী উদ্যোক্তা প্রকল্পে কম সুদে ৮০ হাজার টাকা লোন পেয়েছি। আগে অন্য জায়গায় অনেক ঝামেলা দেখেছি, কিন্তু ট্রাস্ট ফান্ডে ঘরে বসেই সব সম্পন্ন হলো। পরের মাস থেকে ১-১০ তারিখের মধ্যে কিস্তি পরিশোধ করার নিয়মটাও খুব সুবিধাজনক।',
    reviewEn:
      'Received 80,000 taka women entrepreneur loan directly in my BRAC Bank account. Transparent 4.5% interest and very easy mobile EMI payment.',
    date: '৩ দিন আগে'
  },
  {
    id: 3,
    name: 'ইঞ্জিনিয়ার তানভীর আহমেদ',
    location: 'যশোর সদর',
    profession: 'ডেইরি ও পোল্ট্রি খামারী',
    gender: 'male',
    amount: 250000,
    bankName: 'সোনালী ব্যাংক পিএলসি',
    bankChannel: 'সোনালী ব্যাংক পিএলসি কর্পোরেট',
    txId: 'SNBL-819035',
    rating: 5,
    reviewBn:
      'খামার সম্প্রসারণের জন্য সোনালী ব্যাংকে সরাসরি ২.৫ লাখ টাকা ঋণ গ্রহণ করেছি। সরকারি রেজিস্ট্রেশন নাম্বার ও বাংলাদেশ ব্যাংকের সিকিউরিটি গাইডলাইন দেখে সম্পূর্ণ আস্থা পাই। এদের কাস্টমার কেয়ার প্রতিনিধিরাও সবসময় সহযোগিতা করেন।',
    reviewEn:
      'Direct 250k funding disbursed to my Sonali Bank PLC account for farm expansion. Completely verified under Bangladesh Bank framework.',
    date: '৪ দিন আগে'
  },
  {
    id: 4,
    name: 'ফারহানা আক্তার',
    location: 'রংপুর',
    profession: 'স্কুল শিক্ষিকা ও ক্ষুদ্র উদ্যোক্তা',
    gender: 'female',
    amount: 50000,
    bankName: 'ইউসিবি ব্যাংক (UCB)',
    bankChannel: 'ইউসিবি ব্যাংক একাউন্ট ও Upay',
    txId: 'UCB-772184',
    rating: 5,
    reviewBn:
      'পরিবারের জরুরি চিকিৎসার প্রয়োজনে ৫০ হাজার টাকা ঋণ নিই। মাত্র ১০ মিনিটের মধ্যে আমার ইউসিবি একাউন্টে টাকা চলে আসে। ভার্চুয়াল কার্ড দিয়ে ব্যালেন্স দেখতে পারি। এদের স্বচ্ছতায় আমি সত্যিই মুগ্ধ!',
    reviewEn:
      'Got 50,000 BDT in my UCB account in 10 minutes during a family emergency. Instant scoring, zero hidden charges.',
    date: '৫ দিন আগে'
  },
  {
    id: 5,
    name: 'মোঃ আশরাফুল আলম',
    location: 'জিন্দাবাজার, সিলেট',
    profession: 'হার্ডওয়্যার ব্যবসায়ী',
    gender: 'male',
    amount: 120000,
    bankName: 'পূবালী ব্যাংক পিএলসি',
    bankChannel: 'পূবালী ব্যাংক কারেন্ট একাউন্ট',
    txId: 'PBL-613490',
    rating: 5,
    reviewBn:
      'সিলেটে ব্যবসা পরিচালনার জন্য ১ লাখ ২০ হাজার টাকা পূবালী ব্যাংকের মাধ্যমে রিসিভ করেছি। কোনো বাড়তি হিডেন চার্জ নেই। ফেসবুক পেজে অন্যান্য ক্লায়েন্টদের লাইভ ট্রানজেকশন দেখে ভরসা পেয়েছিলাম, এখন নিজে নিয়ে বিশ্বাস আরও বেড়ে গেছে।',
    reviewEn:
      'Received 120k through Pubali Bank PLC for my hardware business. Saw live verified client reviews on their official page before applying.',
    date: '১ সপ্তাহ আগে'
  },
  {
    id: 6,
    name: 'আমেনা বেগম',
    location: 'আগ্রাবাদ, চট্টগ্রাম',
    profession: 'হস্তশিল্প ও সেলাই প্রশিক্ষণ',
    gender: 'female',
    amount: 70000,
    bankName: 'ইসলামী ব্যাংক বাংলাদেশ',
    bankChannel: 'ইসলামী ব্যাংক একাউন্ট ও CellFin',
    txId: 'IBBL-509812',
    rating: 5,
    reviewBn:
      'ঘরে বসে শুধু এনআইডি কার্ড দিয়ে ৭০ হাজার টাকা সরাসরি ইসলামী ব্যাংকে পেয়েছি। ব্যাংকের লম্বা লাইনে দাঁড়াতে হয়নি। সঞ্চয়ের টাকাও ভল্টে নিরাপদ থাকে এবং প্রয়োজনে উঠিয়ে নেওয়া যায়, যা সত্যিই খুব ভরসা জুগিয়েছে।',
    reviewEn:
      'Got 70k BDT directly in my Islami Bank CellFin/Account using only National ID. Safe security deposit that can be withdrawn anytime.',
    date: '১ সপ্তাহ আগে'
  }
];

export const ClientReviewCarousel: React.FC = () => {
  const { language, formatTaka } = useLanguage();
  const isBn = language === 'bn';

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Auto slide every 5.5s unless paused
  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % REVIEWS_DATA.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [isPaused]);

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + REVIEWS_DATA.length) % REVIEWS_DATA.length);
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % REVIEWS_DATA.length);
  };

  const current = REVIEWS_DATA[currentIndex];

  return (
    <section className="py-14 px-4 sm:px-6 bg-slate-50 border-b border-slate-200/80 overflow-hidden">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100/80 text-emerald-800 text-xs font-bold border border-emerald-200/80">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>
                {isBn ? '৪,০০০+ সন্তুষ্ট ক্লায়েন্টের আস্থা ও বাস্তব রিভিউ' : '4,000+ Verified Borrowers & Reviews'}
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {isBn ? 'সরাসরি ব্যাংক ফান্ডিং পাওয়া গ্রাহকদের অভিজ্ঞতা' : 'Real Stories of Successfully Disbursed Borrowers'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              {isBn
                ? 'ডাচ-বাংলা, ব্র্যাক, সোনালী, ইউসিবি ও পূবালী ব্যাংকে সরাসরি ঋণ গ্রহণকারী সম্মানিত সদস্যদের অভিমত।'
                : 'Verified borrower experiences across Bangladesh receiving funds into premier banking accounts.'}
            </p>
          </div>

          {/* Carousel Controls */}
          <div className="flex items-center gap-2.5 self-start md:self-auto">
            <span className="text-xs font-mono text-slate-400 font-semibold mr-2">
              {currentIndex + 1} / {REVIEWS_DATA.length}
            </span>
            <button
              onClick={handlePrev}
              className="w-10 h-10 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 transition shadow-xs cursor-pointer active:scale-95"
              title="Previous Review"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={handleNext}
              className="w-10 h-10 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white flex items-center justify-center transition shadow-md cursor-pointer active:scale-95"
              title="Next Review"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Carousel Card */}
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="bg-white rounded-3xl border border-slate-200/90 shadow-md p-6 sm:p-8 lg:p-10 relative overflow-hidden transition-all duration-300"
        >
          {/* Subtle Background Watermark */}
          <div className="absolute right-6 -bottom-8 text-slate-100 pointer-events-none select-none">
            <Quote className="w-48 h-48 opacity-40 rotate-180" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
            {/* Left side: Borrower Avatar & Transaction Proof */}
            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-700 to-teal-600 text-white font-extrabold text-xl flex items-center justify-center shadow-md shadow-emerald-900/20 shrink-0">
                  {current.name.split(' ')[0][0] || 'গ'}
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-base sm:text-lg font-black text-slate-900">
                      {current.name}
                    </h3>
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      ভেরিফাইড
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium">
                    {current.profession} • {current.location}
                  </p>
                </div>
              </div>

              {/* Transaction Receipt Card */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-2 text-xs">
                <div className="flex justify-between items-center pb-2 border-b border-slate-200/60">
                  <span className="text-slate-500 text-[11px]">বিতরণকৃত ঋণের পরিমাণ:</span>
                  <span className="text-emerald-900 font-black text-base font-mono">
                    {formatTaka(current.amount)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-slate-500">ব্যাংক একাউন্ট চ্যানেল:</span>
                  <span className="font-bold text-slate-800 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                    {current.bankName}
                  </span>
                </div>
                <div className="flex justify-between items-center text-[10px] text-slate-400 font-mono pt-1">
                  <span>ট্রানজেকশন আইডি: {current.txId}</span>
                  <span className="text-emerald-700 font-bold">✓ সফল ট্রান্সফার</span>
                </div>
              </div>
            </div>

            {/* Right side: Star Rating & Testimonial Quote */}
            <div className="lg:col-span-7 space-y-4 lg:pl-6 lg:border-l lg:border-slate-100">
              {/* Star Rating */}
              <div className="flex items-center gap-1 text-amber-400">
                {[...Array(current.rating)].map((_, i) => (
                  <Star key={i} className="w-5 h-5 fill-amber-400 text-amber-400" />
                ))}
                <span className="text-xs font-bold text-slate-700 ml-2">
                  ৫.০ / ৫.০ স্টার রেটিং
                </span>
                <span className="text-slate-300 ml-2">•</span>
                <span className="text-xs text-slate-400 ml-1">{current.date}</span>
              </div>

              {/* Review Text */}
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed font-medium italic">
                "{isBn ? current.reviewBn : current.reviewEn}"
              </p>

              {/* Trust Features Badge */}
              <div className="pt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  বাংলাদেশ সরকার অনুমোদিত (সি-১৮৯৪৬২/২০১৯)
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                  <Clock className="w-3.5 h-3.5 text-slate-600" />
                  ৪.৫% বার্ষিক ফিক্সড কিস্তি
                </span>
              </div>
            </div>
          </div>

          {/* Dots Indicator */}
          <div className="flex items-center justify-center gap-2 pt-6 mt-6 border-t border-slate-100">
            {REVIEWS_DATA.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setCurrentIndex(idx)}
                className={`transition-all rounded-full cursor-pointer ${
                  currentIndex === idx
                    ? 'w-7 h-2.5 bg-emerald-700'
                    : 'w-2.5 h-2.5 bg-slate-300 hover:bg-slate-400'
                }`}
                title={`Review ${idx + 1}`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

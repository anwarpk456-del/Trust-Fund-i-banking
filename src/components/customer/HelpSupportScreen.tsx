import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  HelpCircle,
  MessageSquare,
  ShieldCheck,
  ChevronDown,
  ArrowLeft,
  Send,
  CheckCircle2,
  PhoneCall
} from 'lucide-react';

interface HelpSupportScreenProps {
  onBack: () => void;
  onOpenVoiceAgent?: () => void;
}

export const HelpSupportScreen: React.FC<HelpSupportScreenProps> = ({ onBack, onOpenVoiceAgent }) => {
  const { t, language } = useLanguage();
  const isBn = language === 'bn';
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState(false);

  const faqs = [
    {
      qEn: 'How long does loan verification and approval take?',
      qBn: 'ঋণ যাচাই ও অনুমোদন হতে কত সময় লাগে?',
      aEn: 'Usually within 24 to 48 hours. Our credit officer reviews your submitted NID and occupation proof, and sends an update notification.',
      aBn: 'সাধারণত ২৪ থেকে ৪৮ ঘণ্টার মধ্যে। আমাদের ঋণ কর্মকর্তা আপনার জাতীয় পরিচয়পত্র ও পেশার প্রমাণপত্র যাচাই করে নোটিফিকেশন পাঠাবেন।'
    },
    {
      qEn: 'Why is there a 10% mandatory savings deposit requirement?',
      qBn: 'কেন ১০% বাধ্যতামূলক সঞ্চয় জমার প্রয়োজন হয়?',
      aEn: 'Mandatory savings serves as collateral security and builds your long-term capital fund. It earns annual profit and is fully refundable upon loan completion.',
      aBn: 'বাধ্যতামূলক সঞ্চয় আপনার ঋণের নিরাপত্তা এবং দীর্ঘমেয়াদি মূলধন তৈরির কাজ করে। এতে বাৎসরিক লাভ পাওয়া যায় এবং ঋণ সমাপ্তিতে সম্পূর্ণ ফেরতযোগ্য।'
    },
    {
      qEn: 'How can I pay my monthly loan installments?',
      qBn: 'আমি কীভাবে আমার মাসিক কিস্তি পরিশোধ করতে পারি?',
      aEn: 'You can pay instantly using your available account balance, or via bKash, Nagad, Rocket, Bank Transfer, or by cash at any authorized Trust Fund branch agent.',
      aBn: 'আপনি একাউন্ট ব্যালেন্স থেকে সরাসরি পরিশোধ করতে পারেন অথবা বিকাশ, নগদ, রকেট, ব্যাংক জমা বা নিকটস্থ শাখা এজেন্টের মাধ্যমে জমা দিতে পারেন।'
    },
    {
      qEn: 'Can I repay my loan early before the tenure ends?',
      qBn: 'মেয়াদ শেষ হওয়ার আগেই কি আমি ঋণ সম্পূর্ণ পরিশোধ করতে পারি?',
      aEn: 'Yes! Early repayment is allowed at any time without any early settlement penalty fees.',
      aBn: 'হ্যাঁ! কোনো বাড়তি জরিমানা ছাড়াই আপনি যেকোনো সময় নির্ধারিত মেয়াদের পূর্বে পূর্ণ ঋণ পরিশোধ করতে পারবেন।'
    }
  ];

  const handleSubmitQuery = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query) return;
    setSubmittedQuery(true);
    setQuery('');
  };

  return (
    <div className="max-w-xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>

      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t('helpTitle')}</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {language === 'bn' ? 'আমরা আপনাকে যেকোনো প্রয়োজনে সহায়তা করতে প্রস্তুত' : 'We are here to assist with any questions or support'}
        </p>
      </div>

      {/* Quick Digital Assistance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onOpenVoiceAgent && onOpenVoiceAgent()}
          className="p-4 rounded-2xl bg-emerald-950 text-white border border-emerald-800 shadow-xs flex items-center gap-3.5 text-left hover:bg-emerald-900 transition cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
            <PhoneCall className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider">{isBn ? 'সরাসরি কথা বলুন' : 'Direct Support Call'}</p>
            <p className="text-sm font-bold text-white">{isBn ? 'কাস্টমার কেয়ারের সাথে কথা বলো' : 'Talk to Customer Care'}</p>
            <p className="text-[10px] text-emerald-300">{isBn ? '২৪/৭ সার্বক্ষণিক কাস্টমার কেয়ার' : '24/7 Live Customer Care'}</p>
          </div>
        </button>

        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-800 flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{isBn ? 'অনলাইন সেবা' : 'Online Services'}</p>
            <p className="text-sm font-bold text-slate-900">{isBn ? 'ঋণ ও সঞ্চয় ট্র্যাকিং' : 'Loan & Savings Tracker'}</p>
            <p className="text-[10px] text-teal-700">{isBn ? 'সরাসরি অ্যাপ থেকেই সমাধান' : 'Direct In-App Solution'}</p>
          </div>
        </div>
      </div>

      {/* Frequently Asked Questions */}
      <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-xs space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          {t('faqTitle')}
        </h3>

        <div className="divide-y divide-slate-100">
          {faqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className="py-2.5">
                <button
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between text-left text-xs font-bold text-slate-800 hover:text-emerald-800 transition py-1"
                >
                  <span>{language === 'bn' ? faq.qBn : faq.qEn}</span>
                  <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed bg-slate-50 p-3 rounded-xl">
                    {language === 'bn' ? faq.aBn : faq.aEn}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Submit query */}
      <div className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
          {language === 'bn' ? 'সরাসরি প্রশ্ন বা বার্তা পাঠান' : 'Submit a Support Inquiry'}
        </h3>
        {submittedQuery ? (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {language === 'bn'
                ? 'আপনার বার্তা গৃহীত হয়েছে। আমাদের কর্মকর্তা দ্রুত যোগাযোগ করবেন।'
                : 'Your inquiry has been received. Our support officer will follow up.'}
            </span>
          </div>
        ) : (
          <form onSubmit={handleSubmitQuery} className="space-y-3">
            <textarea
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              rows={3}
              placeholder={language === 'bn' ? 'আপনার সমস্যা বা প্রশ্ন লিখুন...' : 'Describe your question or issue...'}
              required
              className="w-full p-3 rounded-xl border border-slate-300 text-xs focus:border-emerald-600 outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{language === 'bn' ? 'বার্তা পাঠান' : 'Send Inquiry'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import {
  PiggyBank,
  PlusCircle,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  X,
  CreditCard,
  Building,
  Smartphone,
  Wallet
} from 'lucide-react';

interface SavingsScreenProps {
  isOpenAddModalDefault?: boolean;
  onCloseAddModalDefault?: () => void;
}

export const SavingsScreen: React.FC<SavingsScreenProps> = ({
  isOpenAddModalDefault = false,
  onCloseAddModalDefault,
}) => {
  const { t, language, formatTaka } = useLanguage();
  const { profile, refreshUserData } = useAuth();

  const [showAddModal, setShowAddModal] = useState(isOpenAddModalDefault);
  const [depositAmount, setDepositAmount] = useState('2000');
  const [paymentMethod, setPaymentMethod] = useState<'BKASH' | 'NAGAD' | 'ROCKET' | 'BANK_TRANSFER' | 'CASH_AGENT'>('BKASH');
  const [providerRef, setProviderRef] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpenAddModalDefault) {
      setShowAddModal(true);
    }
  }, [isOpenAddModalDefault]);

  const required = profile?.savings?.required || 10000;
  const paid = profile?.savings?.paid || 0;
  const remaining = Math.max(0, required - paid);
  const progressPercent = Math.min(100, Math.round((paid / required) * 100)) || 0;

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setIsSubmitting(true);

    const num = parseFloat(depositAmount);
    if (!num || num <= 0) {
      setError('Please enter a valid deposit amount');
      setIsSubmitting(false);
      return;
    }

    try {
      const res = await api.addSavings(num, paymentMethod, providerRef || `MFS-${Date.now()}`);
      setSuccessMsg(res.message);
      await refreshUserData();
      setTimeout(() => {
        setShowAddModal(false);
        setSuccessMsg(null);
        if (onCloseAddModalDefault) onCloseAddModalDefault();
      }, 1500);
    } catch (err: any) {
      setError(err?.message || 'Savings deposit failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      {/* Title */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('savingsTitle')}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {language === 'bn' ? 'বাধ্যতামূলক ও ঐচ্ছিক সঞ্চয় তহবিল' : 'Mandatory reserve & voluntary wealth building'}
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 active:bg-teal-900 text-white font-bold text-xs shadow-sm transition cursor-pointer"
        >
          <PlusCircle className="w-4 h-4" />
          <span>{t('addSavingsBtn')}</span>
        </button>
      </div>

      {/* Core Savings Cards (Prompt Requirement 9) */}
      <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-6">
        {/* Progress Bar */}
        <div>
          <div className="flex justify-between items-baseline mb-2">
            <span className="text-xs font-bold text-slate-700">{t('savingsProgress')}</span>
            <span className="text-sm font-extrabold text-teal-800">{progressPercent}%</span>
          </div>
          <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden">
            <div
              className="bg-teal-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* 3 Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/60">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              {t('requiredSavings')}
            </span>
            <p className="text-xl font-extrabold text-slate-900 mt-1">
              {formatTaka(required)}
            </p>
            <span className="text-[10px] text-slate-400 mt-1 block">Institutional rule</span>
          </div>

          <div className="p-4 rounded-xl bg-teal-50 border border-teal-200/60">
            <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 block">
              {t('paidSavings')}
            </span>
            <p className="text-xl font-extrabold text-teal-900 mt-1">
              {formatTaka(paid)}
            </p>
            <span className="text-[10px] text-teal-700 mt-1 block">Verified deposited</span>
          </div>

          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200/60">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 block">
              {t('remainingSavings')}
            </span>
            <p className="text-xl font-extrabold text-amber-900 mt-1">
              {formatTaka(remaining)}
            </p>
            <span className="text-[10px] text-amber-700 mt-1 block">To be completed</span>
          </div>
        </div>

        {/* Policy information banner */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1.5">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>Savings Protection Guarantee</span>
          </div>
          <p className="text-[11px] leading-relaxed">
            {t('savingsPolicyNote')}
          </p>
        </div>
      </div>

      {/* Add Savings Modal (Screen 15) */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl relative text-slate-900 animate-in fade-in zoom-in duration-150">
            <button
              onClick={() => {
                setShowAddModal(false);
                if (onCloseAddModalDefault) onCloseAddModalDefault();
              }}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">
              {t('addSavingsModalTitle')}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              {language === 'bn' ? 'সঞ্চয় জমা দিলে তা স্বয়ংক্রিয়ভাবে লেজারে যুক্ত হয়' : 'Funds are credited to the institutional ledger'}
            </p>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleDepositSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('enterAmount')}
                </label>
                <input
                  type="number"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  min={100}
                  step={500}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base font-bold text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>

              {/* Payment Methods */}
              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-2">
                  {t('selectPaymentMethod')}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'BKASH', label: 'bKash MFS', icon: Smartphone },
                    { id: 'NAGAD', label: 'Nagad MFS', icon: Smartphone },
                    { id: 'ROCKET', label: 'Rocket DBBL', icon: Smartphone },
                    { id: 'BANK_TRANSFER', label: 'Bank Transfer', icon: Building },
                    { id: 'CASH_AGENT', label: 'Cash Agent', icon: Wallet },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPaymentMethod(item.id as any)}
                      className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition ${
                        paymentMethod === item.id
                          ? 'border-teal-700 bg-teal-50 text-teal-900 font-bold shadow-xs'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <item.icon className="w-4 h-4 text-teal-700 shrink-0" />
                      <span className="text-[11px] truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('providerRef')}
                </label>
                <input
                  type="text"
                  value={providerRef}
                  onChange={(e) => setProviderRef(e.target.value)}
                  placeholder="e.g. 8K491829BA or receipt slip no"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs focus:border-teal-600 outline-none font-mono"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm shadow-md transition disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? 'Verifying with Ledger...' : t('confirmPayment')}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

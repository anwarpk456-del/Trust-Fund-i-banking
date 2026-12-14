import React from 'react';
import { PhoneCall } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface FloatingCustomerCareButtonProps {
  onClick: () => void;
}

export const FloatingCustomerCareButton: React.FC<FloatingCustomerCareButtonProps> = ({
  onClick,
}) => {
  const { language } = useLanguage();
  const isBn = language === 'bn';

  return (
    <button
      type="button"
      onClick={onClick}
      className="fixed bottom-22 sm:bottom-6 right-4 z-30 min-h-[44px] px-4 py-2.5 rounded-2xl bg-emerald-800 hover:bg-emerald-900 active:scale-[0.98] text-white font-bold text-xs shadow-lg border border-emerald-500/40 flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
      aria-label={isBn ? 'কাস্টমার কেয়ারের সাথে কথা বলো' : 'Talk to Customer Care'}
    >
      <PhoneCall className="w-4 h-4 text-emerald-300 shrink-0" />
      <span>{isBn ? 'কাস্টমার কেয়ার' : 'Customer Care'}</span>
    </button>
  );
};

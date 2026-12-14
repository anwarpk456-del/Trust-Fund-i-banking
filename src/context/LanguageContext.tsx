import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Language, translations } from '../locales/translations';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: keyof typeof translations['en']) => string;
  formatTaka: (amount: number | string | undefined | null) => string;
  toBanglaNumber: (num: number | string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const banglaDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function convertToBanglaDigits(input: number | string): string {
  return String(input).replace(/[0-9]/g, (w) => banglaDigits[parseInt(w, 10)]);
}

export const LanguageProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    return (localStorage.getItem('trustfund_lang') as Language) || 'bn';
  });

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('trustfund_lang', lang);
  };

  const t = (key: keyof typeof translations['en']): string => {
    return translations[language][key] || translations['en'][key] || String(key);
  };

  const toBanglaNumber = (num: number | string): string => {
    return convertToBanglaDigits(num);
  };

  const formatTaka = (amount: number | string | undefined | null): string => {
    if (amount === undefined || amount === null || isNaN(Number(amount))) {
      return language === 'bn' ? '৳০' : '৳0';
    }
    const num = Number(amount);
    const formatted = Math.round(num).toLocaleString('en-US');
    if (language === 'bn') {
      return `৳${convertToBanglaDigits(formatted)}`;
    }
    return `৳${formatted}`;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, formatTaka, toBanglaNumber }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};

import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { PWAInstallButton } from './PWAInstallButton';
import { Globe, Bell, LogOut, User as UserIcon, ChevronDown, PhoneCall } from 'lucide-react';

interface HeaderProps {
  onOpenNotifications?: () => void;
  onOpenVoiceAgent?: () => void;
  activeScreen?: string;
  onNavigate: (screen: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenNotifications,
  onOpenVoiceAgent,
  activeScreen,
  onNavigate,
}) => {
  const { language, setLanguage, t } = useLanguage();
  const { user, profile, unreadNotifications, logout } = useAuth();
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Brand Logo & Name */}
        <div
          onClick={() => onNavigate('welcome')}
          className="flex items-center gap-2.5 cursor-pointer select-none"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-800 to-teal-900 flex items-center justify-center shadow-xs text-white font-black text-sm tracking-tighter border border-emerald-700/40">
            TF
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-sm sm:text-base tracking-tight text-slate-900">
                TRUST FUND
              </span>
              <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.2 rounded border border-emerald-200">
                i-BANKING
              </span>
            </div>
            <p className="text-[11px] text-slate-500 hidden sm:block">
              {language === 'bn' ? 'সহজ ও বিশ্বস্ত ক্ষুদ্রঋণ সেবা' : 'Simple & Secure Microfinance'}
            </p>
          </div>
        </div>

        {/* Center Desktop Navigation Links */}
        <nav className="hidden md:flex items-center gap-1 bg-slate-100/80 p-1 rounded-xl border border-slate-200/60 text-xs font-bold">
          <button
            onClick={() => onNavigate('welcome')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeScreen === 'welcome'
                ? 'bg-white text-emerald-800 shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {language === 'bn' ? 'হোম' : 'Home'}
          </button>

          {user && (
            <button
              onClick={() => onNavigate('dashboard')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                activeScreen === 'dashboard'
                  ? 'bg-white text-emerald-800 shadow-2xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {language === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard'}
            </button>
          )}

          <button
            onClick={() => onNavigate('card')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeScreen === 'card'
                ? 'bg-white text-emerald-800 shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {language === 'bn' ? 'মাই কার্ড' : 'My Card'}
          </button>

          <button
            onClick={() => onNavigate('apply-loan')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeScreen === 'apply-loan'
                ? 'bg-white text-emerald-800 shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {language === 'bn' ? 'ঋণের আবেদন' : 'Apply Loan'}
          </button>

          <button
            onClick={() => onNavigate('savings')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeScreen === 'savings'
                ? 'bg-white text-emerald-800 shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {language === 'bn' ? 'সঞ্চয়' : 'Savings'}
          </button>

          <button
            onClick={() => onNavigate('transactions')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeScreen === 'transactions'
                ? 'bg-white text-emerald-800 shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {language === 'bn' ? 'লেনদেন' : 'Transactions'}
          </button>
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {onOpenVoiceAgent && (
            <button
              type="button"
              onClick={onOpenVoiceAgent}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
              title={language === 'bn' ? 'কাস্টমার কেয়ারের সাথে কথা বলো' : 'Talk to Customer Care'}
            >
              <PhoneCall className="w-3.5 h-3.5 text-emerald-700" />
              <span className="hidden sm:inline">{language === 'bn' ? 'কাস্টমার কেয়ার' : 'Customer Care'}</span>
            </button>
          )}

          {/* PWA Install Button */}
          <PWAInstallButton />

          {/* Language Toggle */}
          <button
            onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
            title="Switch Language"
          >
            <Globe className="w-3.5 h-3.5 text-emerald-700" />
            <span>{language === 'en' ? 'বাংলা' : 'EN'}</span>
          </button>

          {/* User Logged In Actions */}
          {user ? (
            <>
              {/* Notifications Button */}
              {onOpenNotifications && (
                <button
                  onClick={onOpenNotifications}
                  className="relative p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                  title="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white ring-2 ring-white">
                      {unreadNotifications > 9 ? '9+' : unreadNotifications}
                    </span>
                  )}
                </button>
              )}

              {/* Profile Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setShowProfileMenu(!showProfileMenu)}
                  className="flex items-center gap-1.5 p-1 sm:px-2.5 sm:py-1.5 rounded-lg hover:bg-slate-100 transition border border-slate-200/60 cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-full bg-emerald-700 text-white flex items-center justify-center text-xs font-bold">
                    {profile?.fullName ? profile.fullName[0] : (user.name ? user.name[0] : 'U')}
                  </div>
                  <span className="text-xs font-semibold text-slate-800 hidden md:block max-w-[120px] truncate">
                    {profile?.fullName || user.name || 'Account'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {showProfileMenu && (
                  <div
                    className="absolute right-0 mt-2 w-56 rounded-xl bg-white shadow-lg border border-slate-200 p-1.5 z-50 text-slate-800 animate-in fade-in duration-100"
                    onClick={() => setShowProfileMenu(false)}
                  >
                    <div className="p-2 border-b border-slate-100">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {profile?.fullName || user.name || 'Customer'}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono mt-0.5">{user.phone}</p>
                    </div>

                    <div className="py-1">
                      <button
                        onClick={() => onNavigate('profile')}
                        className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 rounded-lg transition"
                      >
                        <UserIcon className="w-3.5 h-3.5 text-slate-500" />
                        <span>{t('navProfile')}</span>
                      </button>

                      <button
                        onClick={() => {
                          logout();
                          onNavigate('welcome');
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{t('logout')}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <button
              onClick={() => onNavigate('login')}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition shadow-xs cursor-pointer"
            >
              {language === 'bn' ? 'লগইন' : 'Sign In'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

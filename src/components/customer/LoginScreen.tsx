import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { Lock, Phone, ArrowLeft, AlertCircle, Shield, KeyRound } from 'lucide-react';
import { cleanBdPhone } from '../../utils/loanFeeCalculator';
import { api } from '../../services/api';

interface LoginScreenProps {
  onBack: () => void;
  onGoToRegister: () => void;
  onLoginSuccess: () => void;
  initialPhone?: string;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onBack,
  onGoToRegister,
  onLoginSuccess,
  initialPhone,
}) => {
  const { t, language } = useLanguage();
  const { loginAsCustomer, loginWithOtp } = useAuth();

  const [loginMode, setLoginMode] = useState<'password' | 'otp'>('password');
  const [phone, setPhone] = useState(initialPhone || '');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  React.useEffect(() => {
    if (initialPhone) setPhone(initialPhone);
  }, [initialPhone]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setIsLoading(true);

    const formatted = cleanBdPhone(phone);
    if (!formatted || formatted.length < 11) {
      setError(language === 'bn' ? 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)' : 'Please enter a valid 11-digit mobile number.');
      setIsLoading(false);
      return;
    }

    try {
      if (loginMode === 'password') {
        await loginAsCustomer(formatted, password);
        onLoginSuccess();
      } else {
        // OTP login mode
        if (!otpSent) {
          const res = await api.sendOtp(formatted, 'LOGIN');
          setOtpSent(true);
          if (res.devOtpCode) {
            setOtp(res.devOtpCode);
            setInfoMsg(language === 'bn' ? `আপনার ওটিপি কোড: ${res.devOtpCode}` : `OTP Code: ${res.devOtpCode}`);
          } else {
            setInfoMsg(language === 'bn' ? 'মোবাইলে পাঠানো ওটিপি কোডটি লিখুন।' : 'Please enter the OTP sent to your phone.');
          }
        } else {
          // Verify OTP and Login (persists trustfund_phone & syncs profile cleanly)
          await loginWithOtp(formatted, otp.trim());
          onLoginSuccess();
        }
      }
    } catch (err: any) {
      setError(err?.message || (language === 'bn' ? 'লগইন ব্যর্থ হয়েছে। মোবাইল নম্বর বা পাসওয়ার্ড পুনরায় পরীক্ষা করুন।' : 'Login failed. Please check your credentials.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-8 px-4 sm:px-6">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-6 transition cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{language === 'bn' ? 'ফিরে যান' : 'Back'}</span>
      </button>

      <div className="rounded-2xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-md">
        <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4">
          <Shield className="w-6 h-6" />
        </div>

        <h1 className="text-2xl font-bold text-slate-900">{t('loginTitle')}</h1>
        <p className="text-xs text-slate-500 mt-1 mb-5">{t('loginSubtitle')}</p>

        {/* Tab switch between Password & OTP */}
        <div className="flex bg-slate-100 p-1 rounded-xl mb-5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setLoginMode('password');
              setError(null);
            }}
            className={`flex-1 py-2 rounded-lg transition cursor-pointer ${
              loginMode === 'password' ? 'bg-white text-emerald-800 shadow-xs font-bold' : 'text-slate-600'
            }`}
          >
            {language === 'bn' ? 'পাসওয়ার্ড দিয়ে লগইন' : 'Password Login'}
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginMode('otp');
              setError(null);
              setOtpSent(false);
            }}
            className={`flex-1 py-2 rounded-lg transition cursor-pointer ${
              loginMode === 'otp' ? 'bg-white text-emerald-800 shadow-xs font-bold' : 'text-slate-600'
            }`}
          >
            {language === 'bn' ? 'ওটিপি (OTP) দিয়ে লগইন' : 'OTP Login'}
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {infoMsg && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
            <KeyRound className="w-4 h-4 shrink-0" />
            <span>{infoMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              {t('mobileNumber')}
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                required
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-slate-900 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 outline-none transition font-mono"
              />
            </div>
          </div>

          {loginMode === 'password' ? (
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                {t('password')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('passwordPlaceholder')}
                  required
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-slate-900 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 outline-none transition"
                />
              </div>
            </div>
          ) : (
            otpSent && (
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  {language === 'bn' ? '৬-ডিজিটের ওটিপি কোড' : '6-Digit OTP Code'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="123456"
                    required
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 text-slate-900 text-sm focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 outline-none transition font-mono tracking-widest text-center font-bold"
                  />
                </div>
              </div>
            )
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-bold text-sm shadow-md transition disabled:opacity-60 cursor-pointer"
          >
            {isLoading
              ? (language === 'bn' ? 'যাচাই করা হচ্ছে...' : 'Verifying...')
              : loginMode === 'otp' && !otpSent
              ? (language === 'bn' ? 'ওটিপি কোড পাঠান' : 'Send OTP Code')
              : t('signInBtn')}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100 text-center">
          <p className="text-xs text-slate-500">
            {language === 'bn' ? 'এখনো কোনো অ্যাকাউন্ট নেই?' : "Don't have an account yet?"}{' '}
            <button
              onClick={onGoToRegister}
              className="font-bold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
            >
              {language === 'bn' ? 'নিবন্ধন করুন' : 'Register Now'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};

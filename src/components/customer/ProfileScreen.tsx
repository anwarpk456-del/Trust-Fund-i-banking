import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import {
  User,
  Users,
  ShieldCheck,
  MapPin,
  Briefcase,
  Phone,
  FileText,
  Lock,
  HelpCircle,
  LogOut,
  ChevronRight,
  CheckCircle2,
  Edit2
} from 'lucide-react';

interface ProfileScreenProps {
  onNavigate: (screen: string) => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ onNavigate }) => {
  const { t, language, formatTaka } = useLanguage();
  const { user, profile, logout, refreshUserData } = useAuth();

  const [isEditing, setIsEditing] = useState(false);
  const [address, setAddress] = useState(profile?.address || '');
  const [district, setDistrict] = useState(profile?.district || '');
  const [upazila, setUpazila] = useState(profile?.upazila || '');
  const [occupation, setOccupation] = useState(profile?.occupation || '');
  const [monthlyExpenses, setMonthlyExpenses] = useState(profile?.monthlyExpenses || 0);
  const [nomineeName, setNomineeName] = useState(profile?.nomineeName || '');
  const [nomineeRelationship, setNomineeRelationship] = useState(profile?.nomineeRelationship || 'স্ত্রী / Wife');
  const [nomineePhone, setNomineePhone] = useState(profile?.nomineePhone || '');
  const [nomineeNid, setNomineeNid] = useState(profile?.nomineeNid || '');
  const [isSaving, setIsSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setMsg(null);
    try {
      await api.updateProfile({
        address,
        district,
        upazila,
        occupation,
        monthlyExpenses,
        nomineeName,
        nomineeRelationship,
        nomineePhone,
        nomineeNid,
      });
      await refreshUserData();
      setMsg(language === 'bn' ? 'প্রোফাইল ও নমিনির তথ্য সফলভাবে আপডেট হয়েছে' : 'Profile & Nominee updated successfully');
      setIsEditing(false);
    } catch (err: any) {
      setMsg(err?.message || (language === 'bn' ? 'আপডেট ব্যর্থ হয়েছে' : 'Update failed'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      {/* Header Profile Badge */}
      <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm flex items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-700 to-teal-800 text-white flex items-center justify-center font-extrabold text-2xl shadow-sm">
          {profile?.fullName ? profile.fullName[0] : (user?.name ? user.name[0] : 'U')}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 truncate">
              {profile?.fullName || user?.name || (language === 'bn' ? 'সম্মানিত গ্রাহক' : 'Customer')}
            </h1>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              <CheckCircle2 className="w-3 h-3" />
              <span>KYC Verified</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 font-mono mt-0.5">{profile?.phone || user?.phone || '—'}</p>
          <p className="text-[11px] text-slate-400 mt-1">
            Account: <span className="font-mono font-semibold text-slate-700">{profile?.accountNumber || user?.accountNumber || '—'}</span>
          </p>
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
          {msg}
        </div>
      )}

      {/* Profile Details Card */}
      <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">{t('personalInfoTitle')}</h2>
          <button
            onClick={() => setIsEditing(!isEditing)}
            className="flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>{isEditing ? (language === 'bn' ? 'বাতিল' : 'Cancel') : t('editProfile')}</span>
          </button>
        </div>

        {isEditing ? (
          <form onSubmit={handleSaveProfile} className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Occupation</label>
              <input
                type="text"
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none"
              />
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Present Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">District</label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Upazila</label>
                <input
                  type="text"
                  value={upazila}
                  onChange={(e) => setUpazila(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200">
              <span className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                Nominee Information
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Nominee Name</label>
                  <input
                    type="text"
                    value={nomineeName}
                    onChange={(e) => setNomineeName(e.target.value)}
                    placeholder="Nominee Full Name"
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Relationship</label>
                  <input
                    type="text"
                    value={nomineeRelationship}
                    onChange={(e) => setNomineeRelationship(e.target.value)}
                    placeholder="e.g. Wife, Mother, Brother"
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Nominee Phone</label>
                  <input
                    type="tel"
                    value={nomineePhone}
                    onChange={(e) => setNomineePhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Nominee NID</label>
                  <input
                    type="text"
                    value={nomineeNid}
                    onChange={(e) => setNomineeNid(e.target.value)}
                    placeholder="NID Number"
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none font-mono"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs cursor-pointer"
            >
              {isSaving ? 'Saving...' : (language === 'bn' ? 'সংরক্ষণ করুন' : 'Save Profile Changes')}
            </button>
          </form>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">National ID (Masked)</span>
              <span className="font-mono text-slate-800 font-semibold">{profile?.nidMasked || '—'}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Date of Birth</span>
              <span className="text-slate-800">{profile?.dateOfBirth || '—'}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Occupation</span>
              <span className="text-slate-800">{profile?.occupation || '—'}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Monthly Income</span>
              <strong className="text-emerald-800">{formatTaka(profile?.monthlyIncome ?? 0)}</strong>
            </div>
            <div className="sm:col-span-2">
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Address</span>
              <span className="text-slate-800">
                {profile?.address ? `${profile.address}, ${profile.upazila}, ${profile.district}` : '—'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Nominee Info Card */}
      {!isEditing && (
        <div className="rounded-2xl bg-white p-6 border border-teal-200/90 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-teal-100">
            <Users className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-bold text-slate-900">
              {language === 'bn' ? 'নমিনির বিবরণ (Nominee Details)' : 'Nominee Details'}
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Nominee Name</span>
              <span className="font-semibold text-slate-800">{profile?.nomineeName || '—'}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Relationship</span>
              <span className="text-slate-800">{profile?.nomineeRelationship || '—'}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Nominee Phone</span>
              <span className="font-mono text-slate-800">{profile?.nomineePhone || '—'}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Nominee NID</span>
              <span className="font-mono text-slate-800">{profile?.nomineeNid || '—'}</span>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Quick Links */}
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm divide-y divide-slate-100 overflow-hidden text-xs">
        <button
          onClick={() => onNavigate('card')}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-50 transition text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-slate-800">{t('virtualCardTitle')}</p>
              <p className="text-[11px] text-slate-400">Electronic passbook & membership</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onNavigate('security')}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-50 transition text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-slate-800">{t('securityTitle')}</p>
              <p className="text-[11px] text-slate-400">Password, credentials & privacy</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onNavigate('help')}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-50 transition text-left cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center">
              <HelpCircle className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-slate-800">{t('helpTitle')}</p>
              <p className="text-[11px] text-slate-400">Branch offices & hotline 16200</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      </div>

      {/* Log Out */}
      <button
        onClick={() => {
          logout();
          onNavigate('welcome');
        }}
        className="w-full py-3.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
        <span>{t('logout')}</span>
      </button>
    </div>
  );
};

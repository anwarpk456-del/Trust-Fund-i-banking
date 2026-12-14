import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { LoanScheduleCalculation } from '../../types';
import { LoanScheduleBreakdown } from './LoanScheduleBreakdown';
import { ApplicationFeePaymentModal, FeePaymentData } from '../common/ApplicationFeePaymentModal';
import {
  calculateApplicationFee,
  getFeeTierDescriptionBn,
  validateBdPhone,
  cleanBdPhone,
  validateBdNid,
  validateFullName,
  validateLocationField,
  validateMonthlyIncome,
} from '../../utils/loanFeeCalculator';
import {
  Landmark,
  ArrowLeft,
  ArrowRight,
  Upload,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  User,
  Users,
  FileText,
  Check,
  Calendar,
  AlertTriangle,
} from 'lucide-react';

interface ApplyLoanScreenProps {
  onBack: () => void;
  onSuccess: () => void;
}

export const ApplyLoanScreen: React.FC<ApplyLoanScreenProps> = ({ onBack, onSuccess }) => {
  const { t, language, formatTaka } = useLanguage();
  const { refreshUserData, profile, user } = useAuth();

  const cleanInit = (v?: string | null) => {
    if (!v) return '';
    const s = String(v).replace(/^—+/, '').trim();
    if (!s || s === '—' || s === '-' || s === 'সম্মানিত গ্রাহক' || s === 'Valued Customer') return '';
    return s;
  };

  // Inline Bio Completion for OTP / quick-login customers missing complete profile details
  const needsBioCompletion =
    !cleanInit(profile?.fullName) ||
    !cleanInit(profile?.nidNumber) ||
    !cleanInit(profile?.address) ||
    !cleanInit(profile?.district) ||
    !cleanInit(profile?.upazila) ||
    !cleanInit(profile?.occupation);

  const [fullName, setFullName] = useState(cleanInit(profile?.fullName));
  const [nidNumber, setNidNumber] = useState(cleanInit(profile?.nidNumber));
  const [dateOfBirth, setDateOfBirth] = useState(cleanInit((profile as any)?.dateOfBirth));
  const [address, setAddress] = useState(cleanInit(profile?.address));
  const [district, setDistrict] = useState(cleanInit(profile?.district));
  const [upazila, setUpazila] = useState(cleanInit(profile?.upazila));
  const [occupation, setOccupation] = useState(cleanInit(profile?.occupation));
  const [monthlyIncome, setMonthlyIncome] = useState<number | ''>(
    profile?.monthlyIncome ? Number(profile.monthlyIncome) : ''
  );

  const [requestedAmount, setRequestedAmount] = useState<number>(100000);
  const [tenureMonths, setTenureMonths] = useState<number>(12);
  const [purpose, setPurpose] = useState<'Business' | 'Education' | 'Medical' | 'Personal' | 'Home' | 'Agriculture' | 'Other'>('Business');
  const [purposeDetails, setPurposeDetails] = useState('');

  // Borrower Documents (Mandatory)
  const [docNidFront, setDocNidFront] = useState<File | null>(null);
  const [docNidBack, setDocNidBack] = useState<File | null>(null);
  const [docPhoto, setDocPhoto] = useState<File | null>(null);

  // Nominee Info & Documents
  const [nomineeName, setNomineeName] = useState(cleanInit(profile?.nomineeName));
  const [nomineeRelationship, setNomineeRelationship] = useState(cleanInit(profile?.nomineeRelationship) || 'স্ত্রী / Wife');
  const [nomineePhone, setNomineePhone] = useState(cleanInit(profile?.nomineePhone));
  const [nomineeNid, setNomineeNid] = useState(cleanInit(profile?.nomineeNid));
  const [docNomineeNidFront, setDocNomineeNidFront] = useState<File | null>(null);
  const [docNomineeNidBack, setDocNomineeNidBack] = useState<File | null>(null);
  const [docNomineePhoto, setDocNomineePhoto] = useState<File | null>(null);

  // Errors map for field-level red borders
  const [fieldErrors, setFieldErrors] = useState<{ [key: string]: string }>({});
  const [touched, setTouched] = useState<{ [key: string]: boolean }>({});

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feeModalError, setFeeModalError] = useState<string | null>(null);
  const uploadedFileKeysRef = useRef<Record<string, string>>({});

  // Post-submission schedule view
  const [submittedSchedule, setSubmittedSchedule] = useState<LoanScheduleCalculation | null>(null);
  const [submittedAppNumber, setSubmittedAppNumber] = useState<string>('');

  // Sync local profile fields cleanly if profile loads asynchronously
  useEffect(() => {
    if (!profile) return;
    if (!fullName && cleanInit(profile.fullName)) setFullName(cleanInit(profile.fullName));
    if (!nidNumber && cleanInit(profile.nidNumber)) setNidNumber(cleanInit(profile.nidNumber));
    if (!dateOfBirth && cleanInit((profile as any).dateOfBirth)) setDateOfBirth(cleanInit((profile as any).dateOfBirth));
    if (!address && cleanInit(profile.address)) setAddress(cleanInit(profile.address));
    if (!district && cleanInit(profile.district)) setDistrict(cleanInit(profile.district));
    if (!upazila && cleanInit(profile.upazila)) setUpazila(cleanInit(profile.upazila));
    if (!occupation && cleanInit(profile.occupation)) setOccupation(cleanInit(profile.occupation));
    if (monthlyIncome === '' && profile.monthlyIncome) setMonthlyIncome(Number(profile.monthlyIncome));
    if (!nomineeName && cleanInit(profile.nomineeName)) setNomineeName(cleanInit(profile.nomineeName));
    if (!nomineePhone && cleanInit(profile.nomineePhone)) setNomineePhone(cleanInit(profile.nomineePhone));
    if (!nomineeNid && cleanInit(profile.nomineeNid)) setNomineeNid(cleanInit(profile.nomineeNid));
    if (cleanInit(profile.nomineeRelationship)) setNomineeRelationship(cleanInit(profile.nomineeRelationship));
  }, [profile]);

  // Financial calculations (Fixed 4.5% annual interest)
  const estInterest = requestedAmount * 0.045 * (tenureMonths / 12);
  const estTotalPayable = Math.round(requestedAmount + estInterest);
  const estMonthlyEmi = Math.round(estTotalPayable / tenureMonths);

  // Real-time Application Fee Calculation (1-3 Lakh -> 2500-3390 BDT, 5-10 Lakh -> 6490 BDT)
  const realTimeApplicationFee = calculateApplicationFee(requestedAmount);

  const RELATIONSHIPS = [
    'স্ত্রী / Wife',
    'স্বামী / Husband',
    'মাতা / Mother',
    'পিতা / Father',
    'পুত্র / Son',
    'কন্যা / Daughter',
    'ভাই / Brother',
    'বোন / Sister',
    'অন্যান্য / Other',
  ];

  const setFieldError = (field: string, errorMsg: string) => {
    setFieldErrors((prev) => {
      if (!errorMsg) {
        const next = { ...prev };
        delete next[field];
        return next;
      }
      return { ...prev, [field]: errorMsg };
    });
  };

  const validateAll = (): boolean => {
    const errs: { [key: string]: string } = {};

    if (needsBioCompletion) {
      const nameRes = validateFullName(fullName);
      if (!nameRes.isValid) errs.fullName = nameRes.message;
      const nidRes = validateBdNid(nidNumber);
      if (!nidRes.isValid) errs.nidNumber = nidRes.message;
      const addrRes = validateLocationField(address, 'বর্তমান ঠিকানা');
      if (!addrRes.isValid) errs.address = addrRes.message;
      const distRes = validateLocationField(district, 'জেলা');
      if (!distRes.isValid) errs.district = distRes.message;
      const upzRes = validateLocationField(upazila, 'উপজেলা/থানা');
      if (!upzRes.isValid) errs.upazila = upzRes.message;
      if (!occupation || occupation.trim().length < 3) {
        errs.occupation = 'সঠিক পেশার নাম লিখুন।';
      }
      const incRes = validateMonthlyIncome(monthlyIncome);
      if (!incRes.isValid) errs.monthlyIncome = incRes.message;
    }

    if (requestedAmount < 10000 || requestedAmount > 1000000) {
      errs.requestedAmount = 'ঋণের পরিমাণ ১০,০০০ থেকে ১০,০০,০০০ টাকার মধ্যে হতে হবে।';
    }

    // Borrower files (NID Front and Photo mandatory)
    if (!docNidFront) errs.docNidFront = 'আবেদনকারীর এনআইডি (সামনের অংশ) আপলোড করা বাধ্যতামূলক।';
    if (!docPhoto) errs.docPhoto = 'আবেদনকারীর পাসপোর্ট সাইজ ছবি আপলোড করা বাধ্যতামূলক।';

    setFieldErrors(errs);
    setTouched({
      fullName: true,
      nidNumber: true,
      address: true,
      district: true,
      upazila: true,
      occupation: true,
      monthlyIncome: true,
      requestedAmount: true,
      docNidFront: true,
      docPhoto: true,
    });

    return Object.keys(errs).length === 0;
  };

  // Application Fee Payment Modal State
  const [showFeeModal, setShowFeeModal] = useState(false);

  const getFileIdentity = (file: File) => `${file.name}:${file.size}:${file.lastModified}`;

  const uploadDocIfNeeded = async (appId: string, docType: string, file: File): Promise<boolean> => {
    const idKey = getFileIdentity(file);
    if (uploadedFileKeysRef.current[docType] === idKey) {
      return true;
    }
    try {
      await api.uploadDocument(appId, docType, file);
      uploadedFileKeysRef.current[docType] = idKey;
      return true;
    } catch (err) {
      console.error(`Failed to upload ${docType}:`, err);
      return false;
    }
  };

  const buildProfilePayload = () => {
    const cleanNomPhone = nomineePhone ? cleanBdPhone(nomineePhone) : '';
    return {
      ...(fullName.trim() ? { fullName: fullName.trim() } : {}),
      ...(nidNumber.trim() ? { nidNumber: nidNumber.trim() } : {}),
      ...(dateOfBirth ? { dateOfBirth } : {}),
      ...(address.trim() ? { address: address.trim() } : {}),
      ...(district.trim() ? { district: district.trim() } : {}),
      ...(upazila.trim() ? { upazila: upazila.trim() } : {}),
      ...(occupation.trim() ? { occupation: occupation.trim() } : {}),
      ...(monthlyIncome !== '' ? { monthlyIncome: Number(monthlyIncome) } : {}),
      ...(nomineeName.trim() ? { nomineeName: nomineeName.trim() } : {}),
      ...(nomineeRelationship.trim() ? { nomineeRelationship: nomineeRelationship.trim() } : {}),
      ...(cleanNomPhone ? { nomineePhone: cleanNomPhone } : {}),
      ...(nomineeNid.trim() ? { nomineeNid: nomineeNid.trim() } : {}),
    };
  };

  // Validate, pre-save application & documents cleanly, and open payment modal ONLY if successful
  const handleInitiateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeeModalError(null);

    if (!validateAll()) {
      setError('অনুগ্রহ করে সকল বাধ্যতামূলক তথ্য ও ডকুমেন্ট সঠিকভাবে পূরণ করুন।');
      return;
    }

    setIsLoading(true);
    try {
      const profilePayload = buildProfilePayload();
      if (Object.keys(profilePayload).length > 0) {
        await api.updateProfile(profilePayload);
      }

      const appRes = await api.submitLoanApplication({
        requestedAmount,
        tenureMonths,
        purpose,
        purposeDetails: purposeDetails.trim() || purpose,
      });

      const appId = appRes.application?.id;
      if (!appId) {
        throw new Error('আবেদন রেকর্ড তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }

      const docTasks = [
        { type: 'NID_FRONT', file: docNidFront, required: true },
        { type: 'NID_BACK', file: docNidBack, required: false },
        { type: 'APPLICANT_PHOTO', file: docPhoto, required: true },
        { type: 'NOMINEE_NID_FRONT', file: docNomineeNidFront, required: false },
        { type: 'NOMINEE_NID_BACK', file: docNomineeNidBack, required: false },
        { type: 'NOMINEE_PHOTO', file: docNomineePhoto, required: false },
      ].filter((t) => !!t.file);

      const failedMandatory: string[] = [];
      for (const item of docTasks) {
        const ok = await uploadDocIfNeeded(appId, item.type, item.file!);
        if (!ok && item.required) {
          failedMandatory.push(item.type === 'NID_FRONT' ? 'এনআইডি সামনের ছবি' : 'আবেদনকারীর ছবি');
        }
      }

      if (failedMandatory.length > 0) {
        throw new Error(`${failedMandatory.join(' ও ')} আপলোড করতে ব্যর্থ হয়েছে। ফাইল পুনরায় নির্বাচন করে আবার চেষ্টা করুন।`);
      }

      setShowFeeModal(true);
    } catch (err: any) {
      setError(err?.message || (language === 'bn' ? 'আবেদন তথ্য ও ডকুমেন্ট সংরক্ষণে সমস্যা হয়েছে।' : 'Failed to save loan application and documents.'));
    } finally {
      setIsLoading(false);
    }
  };

  // Final Submit with Fee Payment Info
  const handleFinalSubmitWithFee = async (feeData: FeePaymentData) => {
    setError(null);
    setFeeModalError(null);
    setIsLoading(true);

    try {
      // 1. Update Profile & Nominee info cleanly
      const profilePayload = buildProfilePayload();
      if (Object.keys(profilePayload).length > 0) {
        await api.updateProfile(profilePayload);
      }

      // 2. Submit/Update loan application with Fee Payment details
      const appRes = await api.submitLoanApplication({
        requestedAmount,
        tenureMonths,
        purpose,
        purposeDetails: purposeDetails.trim() || purpose,
        feePaymentMethod: feeData.paymentMethod,
        feeTransactionId: feeData.transactionId,
      });

      const appId = appRes.application?.id;
      if (!appId) {
        throw new Error('আবেদন সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }

      // 3. Upload any un-cached documents + Fee Screenshot
      const docTasks = [
        { type: 'NID_FRONT', file: docNidFront, required: true },
        { type: 'NID_BACK', file: docNidBack, required: false },
        { type: 'APPLICANT_PHOTO', file: docPhoto, required: true },
        { type: 'NOMINEE_NID_FRONT', file: docNomineeNidFront, required: false },
        { type: 'NOMINEE_NID_BACK', file: docNomineeNidBack, required: false },
        { type: 'NOMINEE_PHOTO', file: docNomineePhoto, required: false },
      ].filter((t) => !!t.file);

      for (const item of docTasks) {
        const ok = await uploadDocIfNeeded(appId, item.type, item.file!);
        if (!ok && item.required) {
          throw new Error('বাধ্যতামূলক ডকুমেন্ট আপলোড সম্পন্ন হয়নি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
        }
      }

      if (feeData.screenshotFile) {
        const shotOk = await uploadDocIfNeeded(appId, 'FEE_PAYMENT_SCREENSHOT', feeData.screenshotFile);
        if (!shotOk) {
          throw new Error('পেমেন্ট স্ক্রিনশট আপলোড ব্যর্থ হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
        }
      }

      await api.submitApplicationFee({
        applicationId: appId,
        feePaymentMethod: feeData.paymentMethod,
        feeTransactionId: feeData.transactionId,
        screenshotFile: feeData.screenshotFile,
        applicationFee: realTimeApplicationFee,
      });

      await refreshUserData();
      setShowFeeModal(false);
      if (appRes.schedule) {
        setSubmittedSchedule(appRes.schedule);
        setSubmittedAppNumber(appRes.application.applicationNumber);
      } else {
        onSuccess();
      }
    } catch (err: any) {
      const msg = err?.message || (language === 'bn' ? 'ঋণের আবেদন জমা দিতে সমস্যা হয়েছে।' : 'Failed to submit loan application.');
      setFeeModalError(msg);
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  if (submittedSchedule) {
    return (
      <div className="max-w-2xl mx-auto py-6 px-4 sm:px-6">
        <LoanScheduleBreakdown
          schedule={submittedSchedule}
          applicationNumber={submittedAppNumber}
          onContinue={onSuccess}
          continueButtonText={language === 'bn' ? 'আবেদন সম্পন্ন হয়েছে — ড্যাশবোর্ডে যান' : 'Application Complete — Go to Dashboard'}
        />
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      {/* Back button */}
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{language === 'bn' ? 'ফিরে যান' : 'Back'}</span>
      </button>

      {/* Screen Title */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {language === 'bn' ? 'নতুন ঋণের আবেদন' : 'Apply for Loan'}
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {language === 'bn'
            ? 'আবেদনকারী ও নমিনির প্রয়োজনীয় তথ্য ও ডকুমেন্টস সম্পূর্ণ জমা দিন। কোনো ভুল বা ফাঁকা ডাটা রাখা যাবে না।'
            : 'Submit borrower and nominee details & mandatory documents for review'}
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border-2 border-red-300 text-red-900 text-xs flex items-start gap-2.5 shadow-sm animate-in fade-in">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <strong className="block font-bold mb-0.5">তথ্য যাচাইয়ে সমস্যা:</strong>
            <span>{error}</span>
          </div>
        </div>
      )}

      <form onSubmit={handleInitiateSubmit} className="space-y-6">
        {/* Inline Personal Bio & Address Section for Quick-Login Customers Missing Complete Profile */}
        {needsBioCompletion && (
          <div className="rounded-2xl bg-white p-6 border-2 border-emerald-200 shadow-sm space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-emerald-100">
              <User className="w-4 h-4 text-emerald-700" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {language === 'bn' ? 'আবেদনকারীর ব্যক্তিগত ও ঠিকানা তথ্য (আবশ্যক)' : 'Applicant Personal & Address Details (Required)'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  সঠিক অনুমোদন ও ভেরিফিকেশনের জন্য জাতীয় পরিচয়পত্র অনুযায়ী তথ্য দিন
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  পূর্ণ নাম (এনআইডি অনুযায়ী) *
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    const v = validateFullName(e.target.value);
                    setFieldError('fullName', v.isValid ? '' : v.message);
                  }}
                  placeholder="আবেদনকারীর পূর্ণ নাম"
                  className={`w-full px-3 py-2 rounded-xl text-xs outline-none transition ${
                    fieldErrors.fullName
                      ? 'border-2 border-red-500 bg-red-50/40 text-red-950'
                      : 'border border-slate-300 focus:border-emerald-600'
                  }`}
                />
                {fieldErrors.fullName && <p className="text-[11px] text-red-600 font-semibold mt-1">{fieldErrors.fullName}</p>}
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  জাতীয় পরিচয়পত্র (NID) নম্বর *
                </label>
                <input
                  type="text"
                  value={nidNumber}
                  onChange={(e) => {
                    setNidNumber(e.target.value);
                    const v = validateBdNid(e.target.value);
                    setFieldError('nidNumber', v.isValid ? '' : v.message);
                  }}
                  placeholder="১০ বা ১৭ সংখ্যার এনআইডি"
                  className={`w-full px-3 py-2 rounded-xl font-mono text-xs outline-none transition ${
                    fieldErrors.nidNumber
                      ? 'border-2 border-red-500 bg-red-50/40 text-red-950'
                      : 'border border-slate-300 focus:border-emerald-600'
                  }`}
                />
                {fieldErrors.nidNumber && <p className="text-[11px] text-red-600 font-semibold mt-1">{fieldErrors.nidNumber}</p>}
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  জন্ম তারিখ
                </label>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:border-emerald-600 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  বর্তমান পেশা *
                </label>
                <input
                  type="text"
                  value={occupation}
                  onChange={(e) => {
                    setOccupation(e.target.value);
                    setFieldError('occupation', e.target.value.trim().length < 3 ? 'সঠিক পেশার নাম লিখুন।' : '');
                  }}
                  placeholder="যেমন: ব্যবসা, চাকরি, কৃষি"
                  className={`w-full px-3 py-2 rounded-xl text-xs outline-none transition ${
                    fieldErrors.occupation
                      ? 'border-2 border-red-500 bg-red-50/40 text-red-950'
                      : 'border border-slate-300 focus:border-emerald-600'
                  }`}
                />
                {fieldErrors.occupation && <p className="text-[11px] text-red-600 font-semibold mt-1">{fieldErrors.occupation}</p>}
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  মাসিক আয় (টাকা) *
                </label>
                <input
                  type="number"
                  value={monthlyIncome}
                  onChange={(e) => {
                    const val = e.target.value === '' ? '' : Number(e.target.value);
                    setMonthlyIncome(val);
                    const v = validateMonthlyIncome(val);
                    setFieldError('monthlyIncome', v.isValid ? '' : v.message);
                  }}
                  placeholder="25000"
                  className={`w-full px-3 py-2 rounded-xl text-xs outline-none transition ${
                    fieldErrors.monthlyIncome
                      ? 'border-2 border-red-500 bg-red-50/40 text-red-950'
                      : 'border border-slate-300 focus:border-emerald-600'
                  }`}
                />
                {fieldErrors.monthlyIncome && <p className="text-[11px] text-red-600 font-semibold mt-1">{fieldErrors.monthlyIncome}</p>}
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  বর্তমান ঠিকানা (গ্রাম/বাড়ি) *
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    const v = validateLocationField(e.target.value, 'বর্তমান ঠিকানা');
                    setFieldError('address', v.isValid ? '' : v.message);
                  }}
                  placeholder="গ্রাম/মহল্লা, রোড, বাড়ি নং"
                  className={`w-full px-3 py-2 rounded-xl text-xs outline-none transition ${
                    fieldErrors.address
                      ? 'border-2 border-red-500 bg-red-50/40 text-red-950'
                      : 'border border-slate-300 focus:border-emerald-600'
                  }`}
                />
                {fieldErrors.address && <p className="text-[11px] text-red-600 font-semibold mt-1">{fieldErrors.address}</p>}
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  জেলা *
                </label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    const v = validateLocationField(e.target.value, 'জেলা');
                    setFieldError('district', v.isValid ? '' : v.message);
                  }}
                  placeholder="জেলা"
                  className={`w-full px-3 py-2 rounded-xl text-xs outline-none transition ${
                    fieldErrors.district
                      ? 'border-2 border-red-500 bg-red-50/40 text-red-950'
                      : 'border border-slate-300 focus:border-emerald-600'
                  }`}
                />
                {fieldErrors.district && <p className="text-[11px] text-red-600 font-semibold mt-1">{fieldErrors.district}</p>}
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  উপজেলা / থানা *
                </label>
                <input
                  type="text"
                  value={upazila}
                  onChange={(e) => {
                    setUpazila(e.target.value);
                    const v = validateLocationField(e.target.value, 'উপজেলা/থানা');
                    setFieldError('upazila', v.isValid ? '' : v.message);
                  }}
                  placeholder="উপজেলা/থানা"
                  className={`w-full px-3 py-2 rounded-xl text-xs outline-none transition ${
                    fieldErrors.upazila
                      ? 'border-2 border-red-500 bg-red-50/40 text-red-950'
                      : 'border border-slate-300 focus:border-emerald-600'
                  }`}
                />
                {fieldErrors.upazila && <p className="text-[11px] text-red-600 font-semibold mt-1">{fieldErrors.upazila}</p>}
              </div>
            </div>
          </div>
        )}

        {/* Loan Requirement Card */}
        <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-5">
          {/* Purpose */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              {t('loanPurpose')} *
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                { id: 'Business', label: language === 'bn' ? 'ব্যবসায়িক লোন' : 'Business' },
                { id: 'Agriculture', label: language === 'bn' ? 'কৃষি লোন' : 'Agriculture' },
                { id: 'Home', label: language === 'bn' ? 'হোম লোন' : 'Home Loan' },
                { id: 'Medical', label: language === 'bn' ? 'চিকিৎসা লোন' : 'Medical' },
                { id: 'Education', label: language === 'bn' ? 'শিক্ষা লোন' : 'Education' },
                { id: 'Personal', label: language === 'bn' ? 'ব্যক্তিগত লোন' : 'Personal' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPurpose(item.id as any)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    purpose === item.id
                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Amount Slider & Presets (Range: 10,000 to 10,00,000) */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">{t('requestedAmount')}</span>
              <span className="text-2xl font-black text-emerald-800">{formatTaka(requestedAmount)}</span>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5">
              {[50000, 100000, 200000, 300000, 500000, 1000000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setRequestedAmount(amt)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    requestedAmount === amt
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {amt >= 100000 ? `${amt / 100000} লাখ` : `${amt / 1000} হাজার`}
                </button>
              ))}
            </div>

            <input
              type="range"
              min={10000}
              max={1000000}
              step={10000}
              value={requestedAmount}
              onChange={(e) => setRequestedAmount(Number(e.target.value))}
              className="w-full accent-emerald-700 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-400 font-mono">
              <span>৳১০,০০০</span>
              <span>৳১,০০,০০০</span>
              <span>৳৩,০০,০০০</span>
              <span>৳৫,০০,০০০</span>
              <span>৳১০,০০,০০০</span>
            </div>
          </div>

          {/* REAL-TIME MANDATORY APPLICATION & PROCESSING FEE BOX */}
          <div className="p-4 rounded-2xl bg-amber-50/80 border-2 border-amber-300 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-600 text-white flex items-center justify-center font-bold text-xs">
                  ৳
                </div>
                <div>
                  <h3 className="text-xs font-bold text-amber-950 uppercase tracking-wider">
                    বাধ্যতামূলক আবেদন ও প্রসেসিং ফি (Real-Time Fee)
                  </h3>
                  <p className="text-[10px] text-amber-800">
                    {getFeeTierDescriptionBn(requestedAmount)}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xl font-black text-amber-950 block">
                  {formatTaka(realTimeApplicationFee)}
                </span>
                <span className="text-[10px] font-bold text-amber-700 bg-amber-200/80 px-2 py-0.5 rounded-full">
                  জমা বাধ্যতামূলক
                </span>
              </div>
            </div>

            <div className="text-[11px] text-amber-900 border-t border-amber-200/80 pt-2 space-y-1">
              <p className="flex items-start gap-1.5 leading-snug">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  <strong>১ থেকে ৫ লাখ টাকার ঋণের ক্ষেত্রে:</strong> বাধ্যতামূলক আবেদন ও প্রসেসিং ফি <strong>৳৩,৩৯০</strong> টাকা।
                </span>
              </p>
              <p className="flex items-start gap-1.5 leading-snug">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  <strong>৫ থেকে ১০ লক্ষ টাকার ঋণের ক্ষেত্রে:</strong> বাধ্যতামূলক আবেদন ও প্রসেসিং ফি <strong>৳৬,৬৯০</strong> টাকা।
                </span>
              </p>
            </div>
          </div>

          {/* Tenure (Up to 120 Months) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                {t('loanTenure')} (সর্বোচ্চ ১২০ মাস)
              </label>
              <span className="text-sm font-extrabold text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-lg border border-emerald-200">
                {tenureMonths} {language === 'bn' ? 'মাস' : 'Months'}
              </span>
            </div>
            <input
              type="range"
              min="3"
              max="120"
              step="1"
              value={tenureMonths}
              onChange={(e) => setTenureMonths(Number(e.target.value))}
              className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-700"
            />
            <div className="grid grid-cols-5 sm:grid-cols-9 gap-1.5">
              {[6, 12, 24, 36, 48, 60, 84, 96, 120].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTenureMonths(m)}
                  className={`py-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                    tenureMonths === m
                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  {m} {language === 'bn' ? 'মাস' : 'Mo'}
                </button>
              ))}
            </div>
          </div>

          {/* Purpose details */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              {t('purposeDetails')} *
            </label>
            <textarea
              value={purposeDetails}
              onChange={(e) => {
                setPurposeDetails(e.target.value);
                setFieldError('purposeDetails', e.target.value.trim().length < 5 ? 'ঋণ ব্যবহারের বিস্তারিত বিবরণ লিখুন (কমপক্ষে ৫ অক্ষর)।' : '');
              }}
              rows={2}
              placeholder={language === 'bn' ? 'ঋণ ব্যবহারের সুনির্দিষ্ট বিবরণ লিখুন...' : 'Briefly describe how you will use the loan...'}
              className={`w-full px-3.5 py-2.5 rounded-xl text-sm outline-none transition ${
                fieldErrors.purposeDetails
                  ? 'border-2 border-red-500 bg-red-50/30 text-red-950 ring-2 ring-red-100'
                  : 'border border-slate-300 text-slate-900 focus:border-emerald-600'
              }`}
            />
            {fieldErrors.purposeDetails && (
              <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{fieldErrors.purposeDetails}</span>
              </p>
            )}
          </div>

          {/* Financial summary (4.5% interest rate, Admin-Specified Savings Rule) */}
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-2.5 text-slate-700">
            <div className="flex justify-between items-center">
              <span className="text-slate-700 font-semibold">{t('estMonthlyInstallment')}:</span>
              <strong className="text-base text-emerald-900 font-black">{formatTaka(estMonthlyEmi)} / মাস</strong>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-emerald-200/60">
              <div>
                <span className="text-slate-500 block">সুদের হার (Interest):</span>
                <span className="font-bold text-emerald-800">৪.৫% (বার্ষিক ফিক্সড)</span>
              </div>
              <div>
                <span className="text-slate-500 block">{t('totalPayable')}:</span>
                <span className="font-bold text-slate-900">{formatTaka(estTotalPayable)}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-amber-900 bg-amber-100/70 p-2 rounded-lg font-medium border border-amber-200/60">
              <Calendar className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span>কিস্তি পরিশোধের সময়: <strong>পরের মাস থেকে প্রতি মাসের ০১ - ১০ তারিখ</strong></span>
            </div>

            {/* ADMIN SPECIFIED SAVINGS NOTICE */}
            <div className="border-t border-emerald-200/80 pt-2 text-[11px] text-slate-700 space-y-0.5">
              <div className="flex justify-between items-center font-bold text-emerald-950">
                <span>বাধ্যতামূলক সঞ্চয় জমার নিয়ম:</span>
                <span className="text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">এডমিন কর্তৃক নির্ধারিত</span>
              </div>
              <p className="text-slate-500 text-[10px] leading-relaxed">
                * ঋণের আবেদন পর্যালোচনার পর ব্যাংক ব্যাকএন্ড ও এডমিন প্যানেল থেকে ক্রেডিট অফিসার মঞ্জুরিপত্রে (Approval Letter) সঞ্চয়ের পরিমাণ নির্ধারণ করে দেবেন।
              </p>
            </div>
          </div>
        </div>

        {/* SECTION 1: Client Documents (Strictly Mandatory) */}
        <div className="rounded-2xl bg-white p-6 border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <User className="w-4 h-4 text-emerald-700" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {language === 'bn' ? '১. ক্লায়েন্টের নথিপত্র (বাধ্যতামূলক)' : '1. Client Documents (Mandatory)'}
              </h3>
              <p className="text-[11px] text-slate-500">
                আবেদনকারীর জাতীয় পরিচয়পত্র ও ছবি আপলোড করা আবশ্যক
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {/* NID Front */}
            <div
              className={`p-3.5 rounded-xl border transition flex items-center justify-between ${
                fieldErrors.docNidFront
                  ? 'border-2 border-red-500 bg-red-50/40'
                  : docNidFront
                  ? 'border-emerald-300 bg-emerald-50/30'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div>
                <p className="text-xs font-bold text-slate-800">
                  {t('nidFront')} <span className="text-red-600">*</span>
                </p>
                {docNidFront ? (
                  <p className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1 mt-0.5">
                    <Check className="w-3.5 h-3.5" /> {docNidFront.name}
                  </p>
                ) : (
                  <p className="text-[10px] text-slate-400">JPG, PNG বা PDF ফাইল (Max 5MB)</p>
                )}
                {fieldErrors.docNidFront && (
                  <p className="text-[11px] text-red-600 font-semibold mt-1">
                    {fieldErrors.docNidFront}
                  </p>
                )}
              </div>
              <label className="cursor-pointer px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 transition shrink-0">
                {docNidFront ? (language === 'bn' ? 'পরিবর্তন' : 'Change') : t('chooseFile')}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      setDocNidFront(e.target.files[0]);
                      setFieldError('docNidFront', '');
                    }
                  }}
                />
              </label>
            </div>

            {/* NID Back */}
            <div
              className={`p-3.5 rounded-xl border transition flex items-center justify-between ${
                fieldErrors.docNidBack
                  ? 'border-2 border-red-500 bg-red-50/40'
                  : docNidBack
                  ? 'border-emerald-300 bg-emerald-50/30'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div>
                <p className="text-xs font-bold text-slate-800">
                  {t('nidBack')} <span className="text-red-600">*</span>
                </p>
                {docNidBack ? (
                  <p className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1 mt-0.5">
                    <Check className="w-3.5 h-3.5" /> {docNidBack.name}
                  </p>
                ) : (
                  <p className="text-[10px] text-slate-400">পেছনের ঠিকানার স্পষ্ট কপি</p>
                )}
                {fieldErrors.docNidBack && (
                  <p className="text-[11px] text-red-600 font-semibold mt-1">
                    {fieldErrors.docNidBack}
                  </p>
                )}
              </div>
              <label className="cursor-pointer px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 transition shrink-0">
                {docNidBack ? (language === 'bn' ? 'পরিবর্তন' : 'Change') : t('chooseFile')}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      setDocNidBack(e.target.files[0]);
                      setFieldError('docNidBack', '');
                    }
                  }}
                />
              </label>
            </div>

            {/* Applicant Photo */}
            <div
              className={`p-3.5 rounded-xl border transition flex items-center justify-between ${
                fieldErrors.docPhoto
                  ? 'border-2 border-red-500 bg-red-50/40'
                  : docPhoto
                  ? 'border-emerald-300 bg-emerald-50/30'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div>
                <p className="text-xs font-bold text-slate-800">
                  {t('applicantPhoto')} <span className="text-red-600">*</span>
                </p>
                {docPhoto ? (
                  <p className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1 mt-0.5">
                    <Check className="w-3.5 h-3.5" /> {docPhoto.name}
                  </p>
                ) : (
                  <p className="text-[10px] text-slate-400">সামনের স্পষ্ট ছবি</p>
                )}
                {fieldErrors.docPhoto && (
                  <p className="text-[11px] text-red-600 font-semibold mt-1">
                    {fieldErrors.docPhoto}
                  </p>
                )}
              </div>
              <label className="cursor-pointer px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 transition shrink-0">
                {docPhoto ? (language === 'bn' ? 'পরিবর্তন' : 'Change') : t('chooseFile')}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      setDocPhoto(e.target.files[0]);
                      setFieldError('docPhoto', '');
                    }
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        {/* SECTION 2: Nominee Information & Documents (Strictly Mandatory) */}
        <div className="rounded-2xl bg-white p-6 border-2 border-teal-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-teal-100">
            <Users className="w-4 h-4 text-teal-700" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {language === 'bn' ? '২. নমিনির তথ্য ও নথিপত্র (বাধ্যতামূলক)' : '2. Nominee Details & Documents (Mandatory)'}
              </h3>
              <p className="text-[11px] text-slate-500">
                মনোনীত ব্যক্তির সঠিক পরিচয় ও ছবি আপলোড করুন
              </p>
            </div>
          </div>

          {/* Nominee Basic Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                নমিনির পুরো নাম *
              </label>
              <input
                type="text"
                value={nomineeName}
                onChange={(e) => {
                  setNomineeName(e.target.value);
                  const v = validateFullName(e.target.value);
                  setFieldError('nomineeName', v.isValid ? '' : 'নমিনির ' + v.message);
                }}
                placeholder="নমিনির পূর্ণ নাম"
                className={`w-full px-3 py-2 rounded-xl text-xs outline-none transition ${
                  fieldErrors.nomineeName
                    ? 'border-2 border-red-500 bg-red-50/40 text-red-950 ring-2 ring-red-100'
                    : 'border border-slate-300 focus:border-teal-600'
                }`}
              />
              {fieldErrors.nomineeName && (
                <p className="text-[11px] text-red-600 font-semibold mt-1">
                  {fieldErrors.nomineeName}
                </p>
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                সম্পর্ক *
              </label>
              <select
                value={nomineeRelationship}
                onChange={(e) => setNomineeRelationship(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:border-teal-600 outline-none text-xs bg-white"
              >
                {RELATIONSHIPS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                নমিনির মোবাইল নম্বর *
              </label>
              <input
                type="tel"
                value={nomineePhone}
                onChange={(e) => {
                  setNomineePhone(e.target.value);
                  const v = validateBdPhone(e.target.value);
                  setFieldError('nomineePhone', v.isValid ? '' : 'নমিনির ' + v.message);
                }}
                placeholder="01XXXXXXXXX"
                className={`w-full px-3 py-2 rounded-xl font-mono text-xs outline-none transition ${
                  fieldErrors.nomineePhone
                    ? 'border-2 border-red-500 bg-red-50/40 text-red-950 ring-2 ring-red-100'
                    : 'border border-slate-300 focus:border-teal-600'
                }`}
              />
              {fieldErrors.nomineePhone && (
                <p className="text-[11px] text-red-600 font-semibold mt-1">
                  {fieldErrors.nomineePhone}
                </p>
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                নমিনির এনআইডি নম্বর *
              </label>
              <input
                type="text"
                value={nomineeNid}
                onChange={(e) => {
                  setNomineeNid(e.target.value);
                  const v = validateBdNid(e.target.value);
                  setFieldError('nomineeNid', v.isValid ? '' : 'নমিনির ' + v.message);
                }}
                placeholder="১০ বা ১৭ ডিজিটের এনআইডি"
                className={`w-full px-3 py-2 rounded-xl font-mono text-xs outline-none transition ${
                  fieldErrors.nomineeNid
                    ? 'border-2 border-red-500 bg-red-50/40 text-red-950 ring-2 ring-red-100'
                    : 'border border-slate-300 focus:border-teal-600'
                }`}
              />
              {fieldErrors.nomineeNid && (
                <p className="text-[11px] text-red-600 font-semibold mt-1">
                  {fieldErrors.nomineeNid}
                </p>
              )}
            </div>
          </div>

          {/* Nominee Document Uploads */}
          <div className="space-y-3 pt-2">
            {/* Nominee NID Front */}
            <div
              className={`p-3.5 rounded-xl border transition flex items-center justify-between ${
                fieldErrors.docNomineeNidFront
                  ? 'border-2 border-red-500 bg-red-50/40'
                  : docNomineeNidFront
                  ? 'border-teal-300 bg-teal-50/40'
                  : 'border-teal-100 bg-teal-50/40'
              }`}
            >
              <div>
                <p className="text-xs font-bold text-slate-800">
                  নমিনির এনআইডি (সামনের অংশ) <span className="text-red-600">*</span>
                </p>
                {docNomineeNidFront ? (
                  <p className="text-[11px] text-teal-700 font-semibold flex items-center gap-1 mt-0.5">
                    <Check className="w-3.5 h-3.5" /> {docNomineeNidFront.name}
                  </p>
                ) : (
                  <p className="text-[10px] text-slate-400">JPG, PNG বা PDF ফাইল</p>
                )}
                {fieldErrors.docNomineeNidFront && (
                  <p className="text-[11px] text-red-600 font-semibold mt-1">
                    {fieldErrors.docNomineeNidFront}
                  </p>
                )}
              </div>
              <label className="cursor-pointer px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 transition shrink-0">
                {docNomineeNidFront ? (language === 'bn' ? 'পরিবর্তন' : 'Change') : t('chooseFile')}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      setDocNomineeNidFront(e.target.files[0]);
                      setFieldError('docNomineeNidFront', '');
                    }
                  }}
                />
              </label>
            </div>

            {/* Nominee NID Back */}
            <div
              className={`p-3.5 rounded-xl border transition flex items-center justify-between ${
                fieldErrors.docNomineeNidBack
                  ? 'border-2 border-red-500 bg-red-50/40'
                  : docNomineeNidBack
                  ? 'border-teal-300 bg-teal-50/40'
                  : 'border-teal-100 bg-teal-50/40'
              }`}
            >
              <div>
                <p className="text-xs font-bold text-slate-800">
                  নমিনির এনআইডি (পেছনের অংশ) <span className="text-red-600">*</span>
                </p>
                {docNomineeNidBack ? (
                  <p className="text-[11px] text-teal-700 font-semibold flex items-center gap-1 mt-0.5">
                    <Check className="w-3.5 h-3.5" /> {docNomineeNidBack.name}
                  </p>
                ) : (
                  <p className="text-[10px] text-slate-400">পেছনের ঠিকানার স্পষ্ট কপি</p>
                )}
                {fieldErrors.docNomineeNidBack && (
                  <p className="text-[11px] text-red-600 font-semibold mt-1">
                    {fieldErrors.docNomineeNidBack}
                  </p>
                )}
              </div>
              <label className="cursor-pointer px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 transition shrink-0">
                {docNomineeNidBack ? (language === 'bn' ? 'পরিবর্তন' : 'Change') : t('chooseFile')}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      setDocNomineeNidBack(e.target.files[0]);
                      setFieldError('docNomineeNidBack', '');
                    }
                  }}
                />
              </label>
            </div>

            {/* Nominee Photo */}
            <div
              className={`p-3.5 rounded-xl border transition flex items-center justify-between ${
                fieldErrors.docNomineePhoto
                  ? 'border-2 border-red-500 bg-red-50/40'
                  : docNomineePhoto
                  ? 'border-teal-300 bg-teal-50/40'
                  : 'border-teal-100 bg-teal-50/40'
              }`}
            >
              <div>
                <p className="text-xs font-bold text-slate-800">
                  নমিনির পাসপোর্ট ছবি <span className="text-red-600">*</span>
                </p>
                {docNomineePhoto ? (
                  <p className="text-[11px] text-teal-700 font-semibold flex items-center gap-1 mt-0.5">
                    <Check className="w-3.5 h-3.5" /> {docNomineePhoto.name}
                  </p>
                ) : (
                  <p className="text-[10px] text-slate-400">নমিনির পাসপোর্ট সাইজের ছবি</p>
                )}
                {fieldErrors.docNomineePhoto && (
                  <p className="text-[11px] text-red-600 font-semibold mt-1">
                    {fieldErrors.docNomineePhoto}
                  </p>
                )}
              </div>
              <label className="cursor-pointer px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 transition shrink-0">
                {docNomineePhoto ? (language === 'bn' ? 'পরিবর্তন' : 'Change') : t('chooseFile')}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      setDocNomineePhoto(e.target.files[0]);
                      setFieldError('docNomineePhoto', '');
                    }
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full py-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-bold text-sm shadow-md transition disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
        >
          {isLoading ? (
            <span>{language === 'bn' ? 'আবেদন যাচাই ও জমা হচ্ছে...' : 'Submitting Application...'}</span>
          ) : (
            <>
              <CheckCircle2 className="w-5 h-5" />
              <span>{language === 'bn' ? 'আবেদন ফি জমা দিন ও পাঠান' : 'Pay Application Fee & Submit'}</span>
            </>
          )}
        </button>
      </form>

      {/* Application Fee Payment Modal */}
      <ApplicationFeePaymentModal
        isOpen={showFeeModal}
        onClose={() => {
          setFeeModalError(null);
          setShowFeeModal(false);
        }}
        feeAmount={realTimeApplicationFee}
        onConfirmPayment={handleFinalSubmitWithFee}
        isLoading={isLoading}
        externalError={feeModalError}
      />
    </div>
  );
};

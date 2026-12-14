import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { api, setAuthToken } from '../../services/api';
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
  Phone,
  KeyRound,
  User,
  Users,
  Briefcase,
  FileText,
  Upload,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  HelpCircle,
  Clock,
  ShieldCheck,
  Check,
  Calendar,
  AlertTriangle,
  LogIn,
  Lock,
  Loader2,
} from 'lucide-react';

interface RegistrationFlowProps {
  onBackToWelcome: () => void;
  onCompleted: () => void;
  onGoToLogin?: (prefillPhone?: string) => void;
}

type Step = 'mobile' | 'otp' | 'personal' | 'financial' | 'loan' | 'documents' | 'review' | 'submitted';

const REG_DRAFT_KEY = 'trustfund_reg_draft_v1';

export const RegistrationFlow: React.FC<RegistrationFlowProps> = ({
  onBackToWelcome,
  onCompleted,
  onGoToLogin,
}) => {
  const { t, language, formatTaka } = useLanguage();
  const { refreshUserData } = useAuth();

  const [step, setStep] = useState<Step>('mobile');
  const [isLoading, setIsLoading] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [phoneAlreadyRegistered, setPhoneAlreadyRegistered] = useState(false);

  // Field-level error dictionary for real-time red borders
  const [fieldErrors, setFieldErrors] = useState<{ [key: string]: string }>({});
  const [touchedFields, setTouchedFields] = useState<{ [key: string]: boolean }>({});

  // Form State
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [password, setPassword] = useState('');

  // Personal Info
  const [fullName, setFullName] = useState('');
  const [nidNumber, setNidNumber] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('');
  const [upazila, setUpazila] = useState('');

  // Financial Info
  const [occupation, setOccupation] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState<number | ''>('');
  const [monthlyExpenses, setMonthlyExpenses] = useState<number | ''>('');
  const [existingLoans, setExistingLoans] = useState('');

  // Loan Requirement (Range: 10,000 to 10,00,000)
  const [requestedAmount, setRequestedAmount] = useState<number>(100000);
  const [tenureMonths, setTenureMonths] = useState<number>(12);
  const [purpose, setPurpose] = useState<'Business' | 'Education' | 'Medical' | 'Personal' | 'Home' | 'Agriculture' | 'Other'>('Business');
  const [purposeDetails, setPurposeDetails] = useState('');

  // Documents (Borrower - Strictly Mandatory)
  const [docNidFront, setDocNidFront] = useState<File | null>(null);
  const [docNidBack, setDocNidBack] = useState<File | null>(null);
  const [docPhoto, setDocPhoto] = useState<File | null>(null);
  const [docTrade, setDocTrade] = useState<File | null>(null);

  // Nominee Info & Documents (Strictly Mandatory)
  const [nomineeName, setNomineeName] = useState('');
  const [nomineeRelationship, setNomineeRelationship] = useState('স্ত্রী / Wife');
  const [nomineePhone, setNomineePhone] = useState('');
  const [nomineeNid, setNomineeNid] = useState('');
  const [docNomineeNidFront, setDocNomineeNidFront] = useState<File | null>(null);
  const [docNomineeNidBack, setDocNomineeNidBack] = useState<File | null>(null);
  const [docNomineePhoto, setDocNomineePhoto] = useState<File | null>(null);

  // Terms Agreement
  const [agreedTerms, setAgreedTerms] = useState(true);

  // Application Fee Payment Modal State
  const [showFeeModal, setShowFeeModal] = useState(false);
  const [feeModalError, setFeeModalError] = useState<string | null>(null);

  // Document upload status tracking & deduplication cache
  const [docUploadStatus, setDocUploadStatus] = useState<Record<string, 'uploading' | 'done' | 'error'>>({});
  const uploadedFileKeysRef = useRef<Record<string, string>>({});

  // Submitted info
  const [submittedAppNumber, setSubmittedAppNumber] = useState('');
  const [submittedSchedule, setSubmittedSchedule] = useState<LoanScheduleCalculation | null>(null);

  // Restore non-file draft from sessionStorage on mount
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(REG_DRAFT_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (!draft || typeof draft !== 'object') return;
      if (draft.phone) setPhone(draft.phone);
      if (draft.fullName) setFullName(draft.fullName);
      if (draft.nidNumber) setNidNumber(draft.nidNumber);
      if (draft.dateOfBirth) setDateOfBirth(draft.dateOfBirth);
      if (draft.address) setAddress(draft.address);
      if (draft.district) setDistrict(draft.district);
      if (draft.upazila) setUpazila(draft.upazila);
      if (draft.occupation) setOccupation(draft.occupation);
      if (draft.monthlyIncome !== undefined) setMonthlyIncome(draft.monthlyIncome);
      if (draft.monthlyExpenses !== undefined) setMonthlyExpenses(draft.monthlyExpenses);
      if (draft.existingLoans) setExistingLoans(draft.existingLoans);
      if (draft.requestedAmount) setRequestedAmount(Number(draft.requestedAmount));
      if (draft.tenureMonths) setTenureMonths(Number(draft.tenureMonths));
      if (draft.purpose) setPurpose(draft.purpose);
      if (draft.purposeDetails) setPurposeDetails(draft.purposeDetails);
      if (draft.nomineeName) setNomineeName(draft.nomineeName);
      if (draft.nomineeRelationship) setNomineeRelationship(draft.nomineeRelationship);
      if (draft.nomineePhone) setNomineePhone(draft.nomineePhone);
      if (draft.nomineeNid) setNomineeNid(draft.nomineeNid);
      if (draft.savedAppId) setSavedAppId(draft.savedAppId);
      if (draft.submittedAppNumber) setSubmittedAppNumber(draft.submittedAppNumber);
      const hasToken = !!localStorage.getItem('trustfund_token');
      if (
        hasToken &&
        draft.step &&
        ['personal', 'financial', 'loan', 'documents', 'review'].includes(draft.step)
      ) {
        setStep(draft.step);
      }
    } catch {
      // Ignore corrupt session draft
    }
  }, []);

  // Real-time Financial Calculations (Fixed 4.5% annual interest)
  const estInterest = requestedAmount * 0.045 * (tenureMonths / 12);
  const estTotalPayable = Math.round(requestedAmount + estInterest);
  const estMonthlyEmi = Math.round(estTotalPayable / tenureMonths);

  // Real-time Application Fee Calculation (1-3 Lakh -> 2500-3390 BDT, 5-10 Lakh -> 6490 BDT)
  const realTimeApplicationFee = calculateApplicationFee(requestedAmount);

  // Helper to mark touched
  const markTouched = (field: string) => {
    setTouchedFields((prev) => ({ ...prev, [field]: true }));
  };

  // Clear or set error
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

  // STEP 1 VALIDATION (Mobile & Password)
  const validateStep1 = (): boolean => {
    const errors: { [key: string]: string } = {};
    const phoneRes = validateBdPhone(phone);
    if (!phoneRes.isValid) {
      errors.phone = phoneRes.message;
    }
    if (!password || password.length < 6) {
      errors.password = 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।';
    }

    setFieldErrors(errors);
    setTouchedFields({ phone: true, password: true });
    return Object.keys(errors).length === 0;
  };

  // STEP 3 VALIDATION (Personal Info)
  const validateStep3 = (): boolean => {
    const errors: { [key: string]: string } = {};

    const nameRes = validateFullName(fullName);
    if (!nameRes.isValid) errors.fullName = nameRes.message;

    const nidRes = validateBdNid(nidNumber);
    if (!nidRes.isValid) errors.nidNumber = nidRes.message;

    if (!dateOfBirth) {
      errors.dateOfBirth = 'জন্ম তারিখ নির্বাচন করা বাধ্যতামূলক।';
    } else {
      const birthYear = new Date(dateOfBirth).getFullYear();
      const currentYear = new Date().getFullYear();
      const age = currentYear - birthYear;
      if (age < 18 || age > 75) {
        errors.dateOfBirth = 'আবেদনকারীর বয়স ১৮ থেকে ৭৫ বছরের মধ্যে হতে হবে।';
      }
    }

    const addrRes = validateLocationField(address, 'বর্তমান ঠিকানা');
    if (!addrRes.isValid) errors.address = addrRes.message;

    const distRes = validateLocationField(district, 'জেলা');
    if (!distRes.isValid) errors.district = distRes.message;

    const upzRes = validateLocationField(upazila, 'উপজেলা/থানা');
    if (!upzRes.isValid) errors.upazila = upzRes.message;

    setFieldErrors(errors);
    setTouchedFields((prev) => ({
      ...prev,
      fullName: true,
      nidNumber: true,
      dateOfBirth: true,
      address: true,
      district: true,
      upazila: true,
    }));
    return Object.keys(errors).length === 0;
  };

  // STEP 4 VALIDATION (Financial Info)
  const validateStep4 = (): boolean => {
    const errors: { [key: string]: string } = {};

    if (!occupation || occupation.trim().length < 3) {
      errors.occupation = 'সঠিক পেশার নাম লিখুন (কমপক্ষে ৩ অক্ষর)।';
    }

    const incRes = validateMonthlyIncome(monthlyIncome);
    if (!incRes.isValid) errors.monthlyIncome = incRes.message;

    if (monthlyExpenses !== '' && Number(monthlyExpenses) > Number(monthlyIncome)) {
      errors.monthlyExpenses = 'মাসিক ব্যয় মাসিক আয়ের চেয়ে বেশি হতে পারে না।';
    }

    setFieldErrors(errors);
    setTouchedFields((prev) => ({
      ...prev,
      occupation: true,
      monthlyIncome: true,
      monthlyExpenses: true,
    }));
    return Object.keys(errors).length === 0;
  };

  // STEP 5 VALIDATION (Loan Requirement)
  const validateStep5 = (): boolean => {
    const errors: { [key: string]: string } = {};

    if (requestedAmount < 10000 || requestedAmount > 1000000) {
      errors.requestedAmount = 'ঋণের পরিমাণ ১০,০০০ থেকে ১০,০০,০০০ টাকার মধ্যে হতে হবে।';
    }
    if (!purposeDetails || purposeDetails.trim().length < 5) {
      errors.purposeDetails = 'ঋণ ব্যবহারের বিস্তারিত বিবরণ লিখুন (কমপক্ষে ৫ অক্ষর)।';
    }

    setFieldErrors(errors);
    setTouchedFields((prev) => ({
      ...prev,
      requestedAmount: true,
      purposeDetails: true,
    }));
    return Object.keys(errors).length === 0;
  };

  const [savedAppId, setSavedAppId] = useState<string>('');
  const [copiedPayNum, setCopiedPayNum] = useState<string | null>(null);

  // Persist non-file draft state in sessionStorage and clear once submitted
  useEffect(() => {
    try {
      if (step === 'submitted') {
        sessionStorage.removeItem(REG_DRAFT_KEY);
        return;
      }
      if (step === 'mobile' && !phone && !fullName) return;
      sessionStorage.setItem(
        REG_DRAFT_KEY,
        JSON.stringify({
          step,
          phone,
          fullName,
          nidNumber,
          dateOfBirth,
          address,
          district,
          upazila,
          occupation,
          monthlyIncome,
          monthlyExpenses,
          existingLoans,
          requestedAmount,
          tenureMonths,
          purpose,
          purposeDetails,
          nomineeName,
          nomineeRelationship,
          nomineePhone,
          nomineeNid,
          savedAppId,
          submittedAppNumber,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    step,
    phone,
    fullName,
    nidNumber,
    dateOfBirth,
    address,
    district,
    upazila,
    occupation,
    monthlyIncome,
    monthlyExpenses,
    existingLoans,
    requestedAmount,
    tenureMonths,
    purpose,
    purposeDetails,
    nomineeName,
    nomineeRelationship,
    nomineePhone,
    nomineeNid,
    savedAppId,
    submittedAppNumber,
  ]);

  const getFileIdentity = (file: File) => `${file.name}:${file.size}:${file.lastModified}`;

  const uploadDocIfNeeded = async (appId: string, docType: string, file: File): Promise<boolean> => {
    const identity = getFileIdentity(file);
    if (uploadedFileKeysRef.current[docType] === identity && docUploadStatus[docType] === 'done') {
      return true;
    }

    setDocUploadStatus((prev) => ({ ...prev, [docType]: 'uploading' }));
    try {
      await api.uploadDocument(appId, docType, file);
      uploadedFileKeysRef.current[docType] = identity;
      setDocUploadStatus((prev) => ({ ...prev, [docType]: 'done' }));
      return true;
    } catch (err) {
      setDocUploadStatus((prev) => ({ ...prev, [docType]: 'error' }));
      console.error(`Failed to upload ${docType}:`, err);
      return false;
    }
  };

  // Instant upload as soon as a file is chosen in Step 6
  const handleInstantDocUpload = async (docType: string, file: File) => {
    try {
      const cleanNumber = cleanBdPhone(phone);
      if (!localStorage.getItem('trustfund_token') && cleanNumber && password) {
        const regRes = await api.register({
          phone: cleanNumber,
          password,
          fullName: fullName.trim() || undefined,
          nidNumber: nidNumber.trim() || undefined,
        });
        const tok = regRes.token || regRes.user?.id;
        if (tok) {
          setAuthToken(tok);
          localStorage.setItem('trustfund_token', tok);
          localStorage.setItem('trustfund_phone', cleanNumber);
        }
      }
      await uploadDocIfNeeded(savedAppId || '', docType, file);
    } catch (err) {
      setDocUploadStatus((prev) => ({ ...prev, [docType]: 'error' }));
      console.warn(`Background upload of ${docType} will retry on step submit:`, err);
    }
  };

  // STEP 6 VALIDATION (Ensure Borrower NID Front & Photo are uploaded; allow optional nominee files)
  const validateStep6 = (): boolean => {
    const errors: { [key: string]: string } = {};

    if (!docNidFront) errors.docNidFront = 'আবেদনকারীর এনআইডি (সামনের অংশ) আপলোড করা বাধ্যতামূলক।';
    if (!docPhoto) errors.docPhoto = 'আবেদনকারীর নিজের ছবি আপলোড করা বাধ্যতামূলক।';

    setFieldErrors(errors);
    setTouchedFields((prev) => ({
      ...prev,
      docNidFront: true,
      docPhoto: true,
    }));
    return Object.keys(errors).length === 0;
  };

  // 1. Send OTP (Clean: do not save placeholder user before OTP verification)
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
    setPhoneAlreadyRegistered(false);

    if (!validateStep1()) {
      setGeneralError('অনুগ্রহ করে সঠিক তথ্য দিন। লাল দাগ দেওয়া ঘরগুলো যাচাই করুন।');
      return;
    }

    const cleanNumber = cleanBdPhone(phone);
    setIsLoading(true);
    try {
      const res = await api.sendOtp(cleanNumber, 'REGISTRATION');
      if (res.devOtpCode) {
        setDevOtp(res.devOtpCode);
        setOtp(res.devOtpCode);
      }
      setStep('otp');
    } catch (err: any) {
      setGeneralError(err?.message || (language === 'bn' ? 'ওটিপি পাঠাতে ব্যর্থ হয়েছে।' : 'Failed to send OTP.'));
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Verify OTP and create clean authenticated customer account
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);

    if (!otp || otp.trim().length < 4) {
      setFieldErrors({ otp: 'সঠিক ওটিপি কোড লিখুন।' });
      setTouchedFields({ otp: true });
      return;
    }

    setIsLoading(true);
    try {
      const cleanNumber = cleanBdPhone(phone);
      const res = await api.verifyOtp(cleanNumber, otp.trim());
      setVerificationToken(res.verificationToken);

      const regRes = await api.register({
        phone: cleanNumber,
        password,
        verificationToken: res.verificationToken,
        fullName: fullName.trim() || undefined,
        nidNumber: nidNumber.trim() || undefined,
      });
      const tok = regRes.token || regRes.user?.id;
      if (!tok) {
        throw new Error('অ্যাকাউন্ট তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
      setAuthToken(tok);
      localStorage.setItem('trustfund_token', tok);
      localStorage.setItem('trustfund_phone', cleanNumber);

      setStep('personal');
    } catch (err: any) {
      setGeneralError(err?.message || (language === 'bn' ? 'ভুল বা মেয়াদোত্তীর্ণ ওটিপি।' : 'Invalid or expired OTP.'));
    } finally {
      setIsLoading(false);
    }
  };

  // Helper to ensure user session & save real personal/financial/nominee fields cleanly
  const syncProfileState = async (includeNominee = false) => {
    const cleanNumber = cleanBdPhone(phone);
    const cleanNomPhone = nomineePhone ? cleanBdPhone(nomineePhone) : '';
    const hasToken = !!localStorage.getItem('trustfund_token');

    if (hasToken) {
      try {
        await api.updateProfile({
          fullName: fullName.trim() || undefined,
          nidNumber: nidNumber.trim() || undefined,
          dateOfBirth: dateOfBirth || undefined,
          address: address.trim() || undefined,
          district: district.trim() || undefined,
          upazila: upazila.trim() || undefined,
          occupation: occupation.trim() || undefined,
          monthlyIncome: monthlyIncome !== '' ? Number(monthlyIncome) : undefined,
          monthlyExpenses: monthlyExpenses !== '' ? Number(monthlyExpenses) : undefined,
          existingLoans: existingLoans.trim() || undefined,
          ...(includeNominee
            ? {
                nomineeName: nomineeName.trim() || undefined,
                nomineeRelationship: nomineeRelationship.trim() || undefined,
                nomineePhone: cleanNomPhone || undefined,
                nomineeNid: nomineeNid.trim() || undefined,
              }
            : {}),
        });
        return localStorage.getItem('trustfund_token')!;
      } catch {
        // Fall through to api.register if token expired or account missing
      }
    }

    const regRes = await api.register({
      phone: cleanNumber,
      password,
      verificationToken,
      fullName: fullName.trim() || undefined,
      nidNumber: nidNumber.trim() || undefined,
      dateOfBirth: dateOfBirth || undefined,
      address: address.trim() || undefined,
      district: district.trim() || undefined,
      upazila: upazila.trim() || undefined,
      occupation: occupation.trim() || undefined,
      monthlyIncome: monthlyIncome !== '' ? Number(monthlyIncome) : undefined,
      monthlyExpenses: monthlyExpenses !== '' ? Number(monthlyExpenses) : undefined,
      existingLoans: existingLoans.trim() || undefined,
      ...(includeNominee
        ? {
            nomineeName: nomineeName.trim() || undefined,
            nomineeRelationship: nomineeRelationship.trim() || undefined,
            nomineePhone: cleanNomPhone || undefined,
            nomineeNid: nomineeNid.trim() || undefined,
          }
        : {}),
    });

    const tok = regRes.token || regRes.user?.id;
    if (tok) {
      setAuthToken(tok);
      localStorage.setItem('trustfund_token', tok);
      localStorage.setItem('trustfund_phone', cleanNumber);
    }
    return tok;
  };

  // Step Transitions with Progressive Data Persistence
  const handleGoToFinancial = async () => {
    setGeneralError(null);
    if (!validateStep3()) {
      setGeneralError('সকল ব্যক্তিগত তথ্য সঠিকভাবে পূরণ করুন।');
      return;
    }

    setIsLoading(true);
    try {
      await syncProfileState(false);
    } catch (err) {
      console.warn('Profile sync warning:', err);
    } finally {
      setIsLoading(false);
    }

    setStep('financial');
  };

  const handleGoToLoan = async () => {
    setGeneralError(null);
    if (!validateStep4()) {
      setGeneralError('সকল আর্থিক তথ্য সঠিকভাবে পূরণ করুন।');
      return;
    }

    setIsLoading(true);
    try {
      await syncProfileState(false);
    } catch (err) {
      console.warn('Financial profile sync warning:', err);
    } finally {
      setIsLoading(false);
    }

    setStep('loan');
  };

  const handleGoToDocuments = async () => {
    setGeneralError(null);
    if (!validateStep5()) {
      setGeneralError('ঋণের পরিমাণ ও উদ্দেশ্য সঠিকভাবে উল্লেখ করুন।');
      return;
    }

    setIsLoading(true);
    try {
      await syncProfileState(false);

      const appRes = await api.submitLoanApplication({
        requestedAmount,
        tenureMonths,
        purpose,
        purposeDetails: purposeDetails.trim() || purpose,
      });
      if (appRes.application?.id) {
        setSavedAppId(appRes.application.id);
        setSubmittedAppNumber(appRes.application.applicationNumber);
      }
      if (appRes.schedule) {
        setSubmittedSchedule(appRes.schedule);
      }
    } catch (err) {
      console.warn('Pre-creating loan application deferred:', err);
    } finally {
      setIsLoading(false);
    }

    setStep('documents');
  };

  // Save ALL profile data, loan application, AND uploaded documents immediately when moving from Step 6 to Step 7!
  const handleGoToReview = async () => {
    setGeneralError(null);
    if (!validateStep6()) {
      setGeneralError('আবেদনকারীর এনআইডি কার্ডের সামনের ছবি এবং নিজের ছবি আপলোড করা বাধ্যতামূলক।');
      return;
    }

    setIsLoading(true);
    try {
      await syncProfileState(true);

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

      setSavedAppId(appId);
      setSubmittedAppNumber(appRes.application.applicationNumber);
      if (appRes.schedule) {
        setSubmittedSchedule(appRes.schedule);
      }

      const docTasks = [
        { type: 'NID_FRONT', file: docNidFront, required: true },
        { type: 'NID_BACK', file: docNidBack, required: false },
        { type: 'APPLICANT_PHOTO', file: docPhoto, required: true },
        { type: 'TRADE_LICENSE', file: docTrade, required: false },
        { type: 'NOMINEE_NID_FRONT', file: docNomineeNidFront, required: false },
        { type: 'NOMINEE_NID_BACK', file: docNomineeNidBack, required: false },
        { type: 'NOMINEE_PHOTO', file: docNomineePhoto, required: false },
      ].filter((t) => !!t.file);

      const failedMandatory: string[] = [];
      for (const item of docTasks) {
        const ok = await uploadDocIfNeeded(appId, item.type, item.file!);
        if (!ok && item.required) {
          failedMandatory.push(item.type === 'NID_FRONT' ? 'এনআইডি সামনের ছবি' : 'আবেদনকারীর নিজের ছবি');
        }
      }

      if (failedMandatory.length > 0) {
        throw new Error(`${failedMandatory.join(' এবং ')} সার্ভারে আপলোড হয়নি। অনুগ্রহ করে ফাইল পুনরায় নির্বাচন করে চেষ্টা করুন।`);
      }

      await refreshUserData();
      setStep('review');
      setFeeModalError(null);
      setShowFeeModal(true);
    } catch (err: any) {
      setGeneralError(err?.message || 'তথ্য ও ডকুমেন্ট সংরক্ষণ করতে সমস্যা হয়েছে।');
    } finally {
      setIsLoading(false);
    }
  };

  // 3. Trigger Fee Payment Modal from Review step
  const handleInitiateSubmission = () => {
    setGeneralError(null);
    setFeeModalError(null);
    setShowFeeModal(true);
  };

  // 4. Final Submission after Fee Payment verification details are entered
  const handleFinalSubmitWithFee = async (feeData: FeePaymentData) => {
    setGeneralError(null);
    setFeeModalError(null);
    setIsLoading(true);

    try {
      await syncProfileState(true);

      // Submit/Update Loan Application with Fee Payment Details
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

      setSavedAppId(appId);
      setSubmittedAppNumber(appRes.application.applicationNumber);
      if (appRes.schedule) {
        setSubmittedSchedule(appRes.schedule);
      }

      // Ensure any pending documents are uploaded cleanly (cached files skipped automatically)
      const docTasks = [
        { type: 'NID_FRONT', file: docNidFront, required: true },
        { type: 'NID_BACK', file: docNidBack, required: false },
        { type: 'APPLICANT_PHOTO', file: docPhoto, required: true },
        { type: 'TRADE_LICENSE', file: docTrade, required: false },
        { type: 'NOMINEE_NID_FRONT', file: docNomineeNidFront, required: false },
        { type: 'NOMINEE_NID_BACK', file: docNomineeNidBack, required: false },
        { type: 'NOMINEE_PHOTO', file: docNomineePhoto, required: false },
      ].filter((t) => !!t.file);

      for (const item of docTasks) {
        const ok = await uploadDocIfNeeded(appId, item.type, item.file!);
        if (!ok && item.required) {
          throw new Error('বাধ্যতামূলক ডকুমেন্ট আপলোড সম্পন্ন হয়নি। অনুগ্রহ করে ডকুমেন্ট ধাপে গিয়ে পুনরায় আপলোড করুন।');
        }
      }

      if (feeData.screenshotFile) {
        const feeShotOk = await uploadDocIfNeeded(appId, 'FEE_PAYMENT_SCREENSHOT', feeData.screenshotFile);
        if (!feeShotOk) {
          throw new Error('পেমেন্ট স্ক্রিনশট আপলোড ব্যর্থ হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।');
        }
      }

      // Mark fee status SUBMITTED cleanly on backend & Firestore
      await api.submitApplicationFee({
        applicationId: appId,
        feePaymentMethod: feeData.paymentMethod,
        feeTransactionId: feeData.transactionId,
        screenshotFile: feeData.screenshotFile,
        applicationFee: realTimeApplicationFee,
      });

      await refreshUserData();
      sessionStorage.removeItem(REG_DRAFT_KEY);
      setShowFeeModal(false);
      setStep('submitted');
    } catch (err: any) {
      const msg = err?.message || (language === 'bn' ? 'আবেদন জমা দিতে সমস্যা হয়েছে।' : 'Application submission failed.');
      setFeeModalError(msg);
      setGeneralError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  // Reusable input error class helper
  const getInputClass = (field: string) => {
    const hasError = !!fieldErrors[field] && (touchedFields[field] || Object.keys(touchedFields).length > 0);
    return `w-full px-3.5 py-2.5 rounded-xl text-sm outline-none transition ${
      hasError
        ? 'border-2 border-red-500 bg-red-50/30 text-red-950 ring-2 ring-red-100 placeholder-red-300'
        : 'border border-slate-300 text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100'
    }`;
  };

  return (
    <div className="max-w-xl mx-auto py-6 px-4 sm:px-6">
      {/* Step Indicator Header (unless submitted) */}
      {step !== 'submitted' && (
        <div className="mb-6">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-2">
            <span>
              {step === 'mobile' && (language === 'bn' ? 'ধাপ ১/৭: মোবাইল রেজিস্ট্রেশন' : 'Step 1/7: Mobile Registration')}
              {step === 'otp' && (language === 'bn' ? 'ধাপ ২/৭: ওটিপি যাচাই' : 'Step 2/7: OTP Verification')}
              {step === 'personal' && (language === 'bn' ? 'ধাপ ৩/৭: ব্যক্তিগত তথ্য' : 'Step 3/7: Personal Details')}
              {step === 'financial' && (language === 'bn' ? 'ধাপ ৪/৭: আর্থিক তথ্য' : 'Step 4/7: Financial Profile')}
              {step === 'loan' && (language === 'bn' ? 'ধাপ ৫/৭: ঋণের পরিমাণ ও আবেদন ফি' : 'Step 5/7: Loan Amount & Fee')}
              {step === 'documents' && (language === 'bn' ? 'ধাপ ৬/৭: নথিপত্র ও নমিনির তথ্য' : 'Step 6/7: Documents & Nominee')}
              {step === 'review' && (language === 'bn' ? 'ধাপ ৭/৭: চূড়ান্ত পর্যালোচনা' : 'Step 7/7: Review & Confirm')}
            </span>
            <button
              onClick={() => {
                sessionStorage.removeItem(REG_DRAFT_KEY);
                onBackToWelcome();
              }}
              className="text-slate-400 hover:text-slate-600 underline cursor-pointer"
            >
              {language === 'bn' ? 'বাতিল' : 'Cancel'}
            </button>
          </div>
          {/* Progress bar */}
          <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
            <div
              className="bg-emerald-600 h-full transition-all duration-300"
              style={{
                width:
                  step === 'mobile'
                    ? '14%'
                    : step === 'otp'
                    ? '28%'
                    : step === 'personal'
                    ? '42%'
                    : step === 'financial'
                    ? '57%'
                    : step === 'loan'
                    ? '71%'
                    : step === 'documents'
                    ? '85%'
                    : '100%',
              }}
            />
          </div>
        </div>
      )}

      {/* Global Error Banner */}
      {generalError && (
        <div className="mb-4 p-4 rounded-xl bg-red-50 border-2 border-red-300 text-red-900 text-xs flex items-start gap-2.5 shadow-sm animate-in fade-in">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <strong className="block font-bold mb-0.5">তথ্য যাচাইয়ে সমস্যা:</strong>
            <span>{generalError}</span>
          </div>
        </div>
      )}

      {/* ========================================================
          STEP 1: Mobile & Password Registration
         ======================================================== */}
      {step === 'mobile' && (
        <div className="rounded-2xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-1">
            <Phone className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">{t('registerTitle')}</h2>
          <p className="text-xs text-slate-500">
            {language === 'bn'
              ? 'সক্রিয় ১১ ডিজিটের মোবাইল নম্বর দিয়ে অ্যাকাউন্ট খুলুন। ভুল বা ফেক ডাটা সিস্টেমে বাতিল হবে।'
              : 'Enter active 11-digit Bangladeshi mobile number.'}
          </p>

          <form onSubmit={handleSendOtp} className="space-y-4 pt-2">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                {t('mobileNumber')} *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    const v = validateBdPhone(e.target.value);
                    setFieldError('phone', v.isValid ? '' : v.message);
                  }}
                  onBlur={() => markTouched('phone')}
                  placeholder="017XXXXXXXX"
                  required
                  className={`w-full pl-10 pr-4 py-3 rounded-xl text-sm outline-none transition font-mono ${
                    fieldErrors.phone
                      ? 'border-2 border-red-500 bg-red-50/40 text-red-900 ring-2 ring-red-100'
                      : 'border border-slate-300 text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100'
                  }`}
                />
              </div>
              {fieldErrors.phone ? (
                <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1.5 animate-in fade-in">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.phone}</span>
                </p>
              ) : (
                <p className="text-[11px] text-slate-400 mt-1">
                  ১১ ডিজিটের সক্রিয় বাংলাদেশি নম্বর (013, 014, 015, 016, 017, 018, 019)
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                {language === 'bn' ? 'অ্যাকাউন্টের পাসওয়ার্ড তৈরি করুন' : 'Create Account Password'} *
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFieldError('password', e.target.value.length < 6 ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : '');
                }}
                onBlur={() => markTouched('password')}
                placeholder={language === 'bn' ? 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড' : 'At least 6 characters'}
                required
                className={`w-full px-4 py-3 rounded-xl text-sm outline-none transition ${
                  fieldErrors.password
                    ? 'border-2 border-red-500 bg-red-50/40 text-red-900 ring-2 ring-red-100'
                    : 'border border-slate-300 text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100'
                }`}
              />
              {fieldErrors.password && (
                <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1.5 animate-in fade-in">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.password}</span>
                </p>
              )}
            </div>

            {phoneAlreadyRegistered && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-3 animate-in fade-in">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>এই মোবাইল নম্বরে ইতিমধ্যে একটি অ্যাকাউন্ট রয়েছে।</span>
                </div>
                {onGoToLogin && (
                  <button
                    type="button"
                    onClick={() => onGoToLogin(cleanBdPhone(phone))}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold shrink-0 cursor-pointer text-xs flex items-center gap-1 shadow-sm"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>লগইন করুন</span>
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-md transition disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
            >
              <span>{isLoading ? (language === 'bn' ? 'যাচাই করা হচ্ছে...' : 'Verifying...') : t('sendOtpBtn')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {onGoToLogin && (
            <div className="pt-4 border-t border-slate-100 text-center">
              <p className="text-xs text-slate-500">
                {language === 'bn' ? 'ইতিমধ্যে অ্যাকাউন্ট আছে?' : 'Already have an account?'}{' '}
                <button
                  type="button"
                  onClick={() => onGoToLogin(cleanBdPhone(phone))}
                  className="font-bold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                >
                  {language === 'bn' ? 'সরাসরি লগইন করুন' : 'Sign in here'}
                </button>
              </p>
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          STEP 2: OTP Verification
         ======================================================== */}
      {step === 'otp' && (
        <div className="rounded-2xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mb-1">
            <KeyRound className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">{t('otpTitle')}</h2>
          <p className="text-xs text-slate-500">
            {t('otpSubtitle')} <strong className="text-slate-800">{phone}</strong>
          </p>

          {devOtp && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs">
              <span className="font-bold">{t('devCodeNotice')}</span>{' '}
              <span className="font-mono text-base font-extrabold tracking-widest text-emerald-800 ml-1">
                {devOtp}
              </span>
            </div>
          )}

          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                {t('enterOtp')} *
              </label>
              <input
                type="text"
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value);
                  setFieldError('otp', e.target.value.length < 6 ? '৬ ডিজিটের ওটিপি লিখুন।' : '');
                }}
                maxLength={6}
                placeholder="••••••"
                required
                className={`w-full tracking-widest text-center font-mono text-2xl py-3 rounded-xl outline-none transition ${
                  fieldErrors.otp
                    ? 'border-2 border-red-500 bg-red-50/40 text-red-900 ring-2 ring-red-100'
                    : 'border border-slate-300 text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100'
                }`}
              />
              {fieldErrors.otp && (
                <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1.5 justify-center">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.otp}</span>
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading || otp.length < 6}
              className="w-full py-3.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-md transition disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
            >
              <span>{isLoading ? (language === 'bn' ? 'যাচাই করা হচ্ছে...' : 'Verifying...') : t('verifyOtpBtn')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
            <button
              onClick={() => setStep('mobile')}
              className="text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              {language === 'bn' ? 'মোবাইল নম্বর পরিবর্তন' : 'Change Mobile Number'}
            </button>
            <button
              onClick={handleSendOtp}
              className="font-bold text-emerald-700 hover:underline cursor-pointer"
            >
              {t('resendOtp')}
            </button>
          </div>
        </div>
      )}

      {/* ========================================================
          STEP 3: Personal Information (Strict Real-time Validation)
         ======================================================== */}
      {step === 'personal' && (
        <div className="rounded-2xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center mb-1">
            <User className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">{t('personalInfoTitle')}</h2>
          <p className="text-xs text-slate-500">
            {language === 'bn'
              ? 'জাতীয় পরিচয়পত্র অনুযায়ী নির্ভুল তথ্য দিন। কোনো ভুল বা অসম্পূর্ণ ডাটা দিলে লাল দাগে চিহ্নিত হবে এবং পরবর্তী ধাপে যাওয়া যাবে না।'
              : 'Provide accurate information matching your NID.'}
          </p>

          <div className="space-y-4 pt-2">
            {/* Full Name */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                {t('fullName')} *
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  const v = validateFullName(e.target.value);
                  setFieldError('fullName', v.isValid ? '' : v.message);
                }}
                onBlur={() => markTouched('fullName')}
                placeholder={language === 'bn' ? 'জাতীয় পরিচয়পত্র অনুযায়ী পূর্ণ নাম' : 'Full name as per NID'}
                required
                className={getInputClass('fullName')}
              />
              {fieldErrors.fullName && (
                <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.fullName}</span>
                </p>
              )}
            </div>

            {/* NID & DOB */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('nidNumber')} *
                </label>
                <input
                  type="text"
                  value={nidNumber}
                  onChange={(e) => {
                    setNidNumber(e.target.value);
                    const v = validateBdNid(e.target.value);
                    setFieldError('nidNumber', v.isValid ? '' : v.message);
                  }}
                  onBlur={() => markTouched('nidNumber')}
                  placeholder="১০ বা ১৭ সংখ্যার এনআইডি"
                  required
                  className={`font-mono ${getInputClass('nidNumber')}`}
                />
                {fieldErrors.nidNumber && (
                  <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.nidNumber}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('dob')} *
                </label>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => {
                    setDateOfBirth(e.target.value);
                    setFieldError('dateOfBirth', e.target.value ? '' : 'জন্ম তারিখ আবশ্যক।');
                  }}
                  onBlur={() => markTouched('dateOfBirth')}
                  required
                  className={getInputClass('dateOfBirth')}
                />
                {fieldErrors.dateOfBirth && (
                  <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.dateOfBirth}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Address */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                {t('address')} *
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  const v = validateLocationField(e.target.value, 'বর্তমান ঠিকানা');
                  setFieldError('address', v.isValid ? '' : v.message);
                }}
                onBlur={() => markTouched('address')}
                placeholder={language === 'bn' ? 'গ্রাম/মহল্লা, ডাকঘর, বাড়ি নম্বর' : 'House, Road, Village'}
                required
                className={getInputClass('address')}
              />
              {fieldErrors.address && (
                <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.address}</span>
                </p>
              )}
            </div>

            {/* District & Upazila */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('district')} *
                </label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    const v = validateLocationField(e.target.value, 'জেলা');
                    setFieldError('district', v.isValid ? '' : v.message);
                  }}
                  onBlur={() => markTouched('district')}
                  placeholder={language === 'bn' ? 'জেলা' : 'District'}
                  required
                  className={getInputClass('district')}
                />
                {fieldErrors.district && (
                  <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.district}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('upazila')} *
                </label>
                <input
                  type="text"
                  value={upazila}
                  onChange={(e) => {
                    setUpazila(e.target.value);
                    const v = validateLocationField(e.target.value, 'উপজেলা/থানা');
                    setFieldError('upazila', v.isValid ? '' : v.message);
                  }}
                  onBlur={() => markTouched('upazila')}
                  placeholder={language === 'bn' ? 'উপজেলা/থানা' : 'Upazila/Thana'}
                  required
                  className={getInputClass('upazila')}
                />
                {fieldErrors.upazila && (
                  <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.upazila}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="pt-4 flex gap-3">
              <button
                type="button"
                onClick={() => setStep('otp')}
                className="w-1/3 py-3 rounded-xl border border-slate-300 text-slate-700 font-semibold text-xs cursor-pointer hover:bg-slate-50"
              >
                {language === 'bn' ? 'পেছনে' : 'Back'}
              </button>
              <button
                type="button"
                onClick={handleGoToFinancial}
                className="w-2/3 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>{language === 'bn' ? 'পরবর্তী ধাপে যান' : 'Continue'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          STEP 4: Financial Profile (Strict Validation)
         ======================================================== */}
      {step === 'financial' && (
        <div className="rounded-2xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mb-1">
            <Briefcase className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">{t('financialInfoTitle')}</h2>
          <p className="text-xs text-slate-500">
            {language === 'bn'
              ? 'আবেদনকারীর বর্তমান পেশা ও আয়ের তথ্য সঠিকভাবে উল্লেখ করুন।'
              : 'Provide current employment and income details.'}
          </p>

          <div className="space-y-4 pt-2">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                {t('occupation')} *
              </label>
              <input
                type="text"
                value={occupation}
                onChange={(e) => {
                  setOccupation(e.target.value);
                  setFieldError('occupation', e.target.value.trim().length < 3 ? 'সঠিক পেশার বিবরণ লিখুন।' : '');
                }}
                onBlur={() => markTouched('occupation')}
                placeholder={language === 'bn' ? 'যেমন: ক্ষুদ্র ব্যবসায়ী, কৃষক, শিক্ষক, দোকানদার' : 'e.g. Retailer, Farmer, Teacher'}
                required
                className={getInputClass('occupation')}
              />
              {fieldErrors.occupation && (
                <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.occupation}</span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('monthlyIncome')} *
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
                  onBlur={() => markTouched('monthlyIncome')}
                  placeholder="৳২৫,০০০"
                  step={1000}
                  required
                  className={getInputClass('monthlyIncome')}
                />
                {fieldErrors.monthlyIncome && (
                  <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.monthlyIncome}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {t('monthlyExpenses')}
                </label>
                <input
                  type="number"
                  value={monthlyExpenses}
                  onChange={(e) => {
                    const val = e.target.value === '' ? '' : Number(e.target.value);
                    setMonthlyExpenses(val);
                    if (val !== '' && Number(monthlyIncome) && val > Number(monthlyIncome)) {
                      setFieldError('monthlyExpenses', 'মাসিক ব্যয় মাসিক আয়ের চেয়ে বেশি হতে পারে না।');
                    } else {
                      setFieldError('monthlyExpenses', '');
                    }
                  }}
                  onBlur={() => markTouched('monthlyExpenses')}
                  placeholder="৳১৫,০০০"
                  step={500}
                  className={getInputClass('monthlyExpenses')}
                />
                {fieldErrors.monthlyExpenses && (
                  <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{fieldErrors.monthlyExpenses}</span>
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                {t('existingLoans')}
              </label>
              <input
                type="text"
                value={existingLoans}
                onChange={(e) => setExistingLoans(e.target.value)}
                placeholder={language === 'bn' ? 'নাই অথবা অন্য কোনো এনজিও/ব্যাংক ঋণের বিবরণ লিখুন' : "State 'None' or describe existing loan"}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-emerald-600 outline-none"
              />
            </div>

            <div className="pt-4 flex gap-3">
              <button
                type="button"
                onClick={() => setStep('personal')}
                className="w-1/3 py-3 rounded-xl border border-slate-300 text-slate-700 font-semibold text-xs cursor-pointer hover:bg-slate-50"
              >
                {language === 'bn' ? 'পেছনে' : 'Back'}
              </button>
              <button
                type="button"
                onClick={handleGoToLoan}
                className="w-2/3 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>{language === 'bn' ? 'পরবর্তী ধাপে যান' : 'Continue'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          STEP 5: Loan Requirement & Real-Time Application Fee
         ======================================================== */}
      {step === 'loan' && (
        <div className="rounded-2xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-5">
          <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center mb-1">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">{t('loanRequirementTitle')}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {language === 'bn'
                ? 'চাহিত ঋণের পরিমাণ নির্ধারণ করুন। নির্ধারিত নিয়মানুযায়ী আবেদন ফি রিয়েল-টাইমে হিসাব করা হচ্ছে।'
                : 'Select loan amount and tenure. Application fee is calculated in real time.'}
            </p>
          </div>

          <div className="space-y-4 pt-1">
            {/* Purpose Selector */}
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
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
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

              {/* Quick Preset Buttons */}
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

            {/* REAL-TIME MANDATORY APPLICATION & PROCESSING FEE BOX (Prompt Requirement) */}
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

            {/* Tenure Options (Up to 120 Months) */}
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
                {[6, 12, 24, 36, 48, 60, 84, 96, 120].map((months) => (
                  <button
                    key={months}
                    type="button"
                    onClick={() => setTenureMonths(months)}
                    className={`py-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                      tenureMonths === months
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    {months} {language === 'bn' ? 'মাস' : 'Mo'}
                  </button>
                ))}
              </div>
            </div>

            {/* Purpose details */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                {t('purposeDetails')} *
              </label>
              <textarea
                value={purposeDetails}
                onChange={(e) => {
                  setPurposeDetails(e.target.value);
                  setFieldError('purposeDetails', e.target.value.trim().length < 5 ? 'ঋণ ব্যবহারের বিস্তারিত বিবরণ লিখুন (কমপক্ষে ৫ অক্ষর)।' : '');
                }}
                onBlur={() => markTouched('purposeDetails')}
                rows={2}
                placeholder={language === 'bn' ? 'ঋণ ব্যবহারের সুনির্দিষ্ট বিবরণ লিখুন...' : 'Briefly describe how you will use the loan...'}
                className={getInputClass('purposeDetails')}
              />
              {fieldErrors.purposeDetails && (
                <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.purposeDetails}</span>
                </p>
              )}
            </div>

            {/* Financial estimate summary box (4.5% interest, Admin-Specified Savings Rule) */}
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-2 text-slate-700">
              <div className="flex justify-between items-center">
                <span>{t('estMonthlyInstallment')}:</span>
                <strong className="text-base text-emerald-900 font-black">{formatTaka(estMonthlyEmi)} / মাস</strong>
              </div>
              <div className="flex justify-between">
                <span>সুদের হার (Interest Rate):</span>
                <span className="font-bold text-emerald-800">৪.৫% (ফিক্সড বাৎসরিক)</span>
              </div>
              <div className="flex justify-between">
                <span>{t('totalPayable')}:</span>
                <span className="font-semibold">{formatTaka(estTotalPayable)}</span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-amber-900 bg-amber-100/70 p-2 rounded-lg font-medium border border-amber-200/60">
                <Calendar className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span>কিস্তি পরিশোধের সময়: <strong>পরের মাস থেকে প্রতি মাসের ০১ - ১০ তারিখ</strong></span>
              </div>

              {/* ADMIN SPECIFIED SAVINGS NOTE (Prompt Requirement) */}
              <div className="border-t border-emerald-200/80 pt-2 text-[11px] text-slate-700 space-y-0.5">
                <div className="flex justify-between items-center font-bold text-emerald-950">
                  <span>বাধ্যতামূলক সঞ্চয় জমার নিয়ম:</span>
                  <span className="text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">এডমিন কর্তৃক নির্ধারিত</span>
                </div>
                <p className="text-slate-500 text-[10px] leading-relaxed">
                  * ঋণের আবেদন জমা দেওয়ার পর ব্যাংক ব্যাকএন্ড ও এডমিন প্যানেল থেকে ক্রেডিট অফিসার আপনার প্রোফাইল যাচাই করে অফিসিয়াল অনুমোদনপত্রে (Approval Letter) নির্ধারিত সঞ্চয়ের পরিমাণ উল্লেখ করে দিবেন।
                </p>
              </div>
            </div>

            <div className="pt-2 flex gap-3">
              <button
                type="button"
                onClick={() => setStep('financial')}
                className="w-1/3 py-3 rounded-xl border border-slate-300 text-slate-700 font-semibold text-xs cursor-pointer hover:bg-slate-50"
              >
                {language === 'bn' ? 'পেছনে' : 'Back'}
              </button>
              <button
                type="button"
                onClick={handleGoToDocuments}
                className="w-2/3 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>{language === 'bn' ? 'পরবর্তী ধাপে যান' : 'Continue'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          STEP 6: Strictly Mandatory Documents & Nominee Upload
         ======================================================== */}
      {step === 'documents' && (
        <div className="rounded-2xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-sm space-y-5">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mb-1">
            <Upload className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">{t('docUploadTitle')}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {language === 'bn'
                ? 'আবেদনকারী ও নমিনির নথিপত্র আপলোড করা বাধ্যতামূলক। কোনো ডামি বা খালি অপশন গ্রহণযোগ্য নয়।'
                : 'All applicant and nominee documents are strictly mandatory.'}
            </p>
          </div>

          <div className="space-y-4 pt-1">
            {/* SUBSECTION 1: BORROWER DOCUMENTS (STRICTLY REQUIRED) */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <User className="w-4 h-4 text-emerald-700" />
                <span>১. আবেদনকারীর নথিপত্র (বাধ্যতামূলক)</span>
              </h3>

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
                    <p
                      className={`text-[11px] font-semibold flex items-center gap-1 mt-0.5 ${
                        docUploadStatus.NID_FRONT === 'error'
                          ? 'text-red-600'
                          : docUploadStatus.NID_FRONT === 'uploading'
                          ? 'text-blue-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {docUploadStatus.NID_FRONT === 'uploading' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : docUploadStatus.NID_FRONT === 'error' ? (
                        <AlertCircle className="w-3.5 h-3.5" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      {docNidFront.name}{' '}
                      {docUploadStatus.NID_FRONT === 'uploading'
                        ? '(আপলোড হচ্ছে...)'
                        : docUploadStatus.NID_FRONT === 'error'
                        ? '(আপলোড ব্যর্থ — আবার নির্বাচন করুন)'
                        : docUploadStatus.NID_FRONT === 'done'
                        ? '(আপলোড সম্পন্ন)'
                        : ''}
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-400">JPG, PNG বা PDF ফাইল নির্বাচন করুন</p>
                  )}
                  {fieldErrors.docNidFront && (
                    <p className="text-[11px] text-red-600 font-semibold mt-1">
                      {fieldErrors.docNidFront}
                    </p>
                  )}
                </div>
                <label className="cursor-pointer px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 transition shrink-0">
                  {docNidFront ? 'পরিবর্তন' : t('chooseFile')}
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setDocNidFront(f);
                        setFieldError('docNidFront', '');
                        handleInstantDocUpload('NID_FRONT', f);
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
                    {t('nidBack')}
                  </p>
                  {docNidBack ? (
                    <p
                      className={`text-[11px] font-semibold flex items-center gap-1 mt-0.5 ${
                        docUploadStatus.NID_BACK === 'error'
                          ? 'text-red-600'
                          : docUploadStatus.NID_BACK === 'uploading'
                          ? 'text-blue-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {docUploadStatus.NID_BACK === 'uploading' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : docUploadStatus.NID_BACK === 'error' ? (
                        <AlertCircle className="w-3.5 h-3.5" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      {docNidBack.name}{' '}
                      {docUploadStatus.NID_BACK === 'uploading'
                        ? '(আপলোড হচ্ছে...)'
                        : docUploadStatus.NID_BACK === 'error'
                        ? '(আপলোড ব্যর্থ — আবার চেষ্টা হবে)'
                        : docUploadStatus.NID_BACK === 'done'
                        ? '(আপলোড সম্পন্ন)'
                        : ''}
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
                <label className="cursor-pointer px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 transition shrink-0">
                  {docNidBack ? 'পরিবর্তন' : t('chooseFile')}
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setDocNidBack(f);
                        setFieldError('docNidBack', '');
                        handleInstantDocUpload('NID_BACK', f);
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
                    <p
                      className={`text-[11px] font-semibold flex items-center gap-1 mt-0.5 ${
                        docUploadStatus.APPLICANT_PHOTO === 'error'
                          ? 'text-red-600'
                          : docUploadStatus.APPLICANT_PHOTO === 'uploading'
                          ? 'text-blue-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {docUploadStatus.APPLICANT_PHOTO === 'uploading' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : docUploadStatus.APPLICANT_PHOTO === 'error' ? (
                        <AlertCircle className="w-3.5 h-3.5" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      {docPhoto.name}{' '}
                      {docUploadStatus.APPLICANT_PHOTO === 'uploading'
                        ? '(আপলোড হচ্ছে...)'
                        : docUploadStatus.APPLICANT_PHOTO === 'error'
                        ? '(আপলোড ব্যর্থ — আবার নির্বাচন করুন)'
                        : docUploadStatus.APPLICANT_PHOTO === 'done'
                        ? '(আপলোড সম্পন্ন)'
                        : ''}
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
                <label className="cursor-pointer px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 transition shrink-0">
                  {docPhoto ? 'পরিবর্তন' : t('chooseFile')}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setDocPhoto(f);
                        setFieldError('docPhoto', '');
                        handleInstantDocUpload('APPLICANT_PHOTO', f);
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            {/* SUBSECTION 2: NOMINEE DETAILS & DOCUMENTS */}
            <div className="p-4 sm:p-5 rounded-2xl border-2 border-teal-200 bg-teal-50/30 space-y-3.5">
              <div className="flex items-center gap-2 pb-2 border-b border-teal-200/60">
                <Users className="w-4 h-4 text-teal-700" />
                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    ২. নমিনির তথ্য ও নথিপত্র
                  </h3>
                  <p className="text-[10px] text-slate-500">
                    মনোনীত ব্যক্তির পরিচয়পত্র ও যোগাযোগের বিবরণ দিন।
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {/* Nominee Name */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    নমিনির পূর্ণ নাম
                  </label>
                  <input
                    type="text"
                    value={nomineeName}
                    onChange={(e) => {
                      setNomineeName(e.target.value);
                      setFieldError('nomineeName', '');
                    }}
                    placeholder="নমিনির পূর্ণ নাম"
                    className={getInputClass('nomineeName')}
                  />
                </div>

                {/* Nominee Relationship */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    সম্পর্ক
                  </label>
                  <select
                    value={nomineeRelationship}
                    onChange={(e) => setNomineeRelationship(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-white focus:border-teal-600 outline-none"
                  >
                    {['স্ত্রী / Wife', 'স্বামী / Husband', 'মাতা / Mother', 'পিতা / Father', 'পুত্র / Son', 'কন্যা / Daughter', 'ভাই / Brother', 'বোন / Sister', 'অন্যান্য'].map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>

                {/* Nominee Phone */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    নমিনির মোবাইল নম্বর
                  </label>
                  <input
                    type="tel"
                    value={nomineePhone}
                    onChange={(e) => {
                      setNomineePhone(e.target.value);
                      setFieldError('nomineePhone', '');
                    }}
                    placeholder="01XXXXXXXXX"
                    className={`font-mono ${getInputClass('nomineePhone')}`}
                  />
                </div>

                {/* Nominee NID */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    নমিনির এনআইডি নম্বর
                  </label>
                  <input
                    type="text"
                    value={nomineeNid}
                    onChange={(e) => {
                      setNomineeNid(e.target.value);
                      setFieldError('nomineeNid', '');
                    }}
                    placeholder="১০ বা ১৭ সংখ্যার এনআইডি"
                    className={`font-mono ${getInputClass('nomineeNid')}`}
                  />
                </div>
              </div>

              {/* Nominee Document Uploads */}
              <div className="space-y-2 pt-1">
                {/* Nominee NID Front */}
                <div
                  className={`p-3 rounded-xl border transition flex items-center justify-between ${
                    docNomineeNidFront ? 'border-teal-300 bg-teal-50/40' : 'border-teal-200/80 bg-white'
                  }`}
                >
                  <div>
                    <p className="text-[11px] font-bold text-slate-800">
                      নমিনির এনআইডি (সামনের অংশ)
                    </p>
                    {docNomineeNidFront ? (
                      <p
                        className={`text-[10px] font-semibold flex items-center gap-1 mt-0.5 ${
                          docUploadStatus.NOMINEE_NID_FRONT === 'error'
                            ? 'text-red-600'
                            : docUploadStatus.NOMINEE_NID_FRONT === 'uploading'
                            ? 'text-blue-700'
                            : 'text-teal-700'
                        }`}
                      >
                        {docUploadStatus.NOMINEE_NID_FRONT === 'uploading' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : docUploadStatus.NOMINEE_NID_FRONT === 'error' ? (
                          <AlertCircle className="w-3 h-3" />
                        ) : (
                          <Check className="w-3 h-3" />
                        )}
                        {docNomineeNidFront.name}{' '}
                        {docUploadStatus.NOMINEE_NID_FRONT === 'uploading'
                          ? '(আপলোড হচ্ছে...)'
                          : docUploadStatus.NOMINEE_NID_FRONT === 'error'
                          ? '(আপলোড ব্যর্থ — আবার চেষ্টা হবে)'
                          : docUploadStatus.NOMINEE_NID_FRONT === 'done'
                          ? '(আপলোড সম্পন্ন)'
                          : ''}
                      </p>
                    ) : (
                      <p className="text-[10px] text-slate-400">JPG, PNG বা PDF ফাইল</p>
                    )}
                  </div>
                  <label className="cursor-pointer px-3 py-1.5 bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 rounded-lg text-xs font-semibold shrink-0">
                    {docNomineeNidFront ? 'পরিবর্তন' : t('chooseFile')}
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setDocNomineeNidFront(f);
                          setFieldError('docNomineeNidFront', '');
                          handleInstantDocUpload('NOMINEE_NID_FRONT', f);
                        }
                      }}
                    />
                  </label>
                </div>

                {/* Nominee NID Back */}
                <div
                  className={`p-3 rounded-xl border transition flex items-center justify-between ${
                    docNomineeNidBack ? 'border-teal-300 bg-teal-50/40' : 'border-teal-200/80 bg-white'
                  }`}
                >
                  <div>
                    <p className="text-[11px] font-bold text-slate-800">
                      নমিনির এনআইডি (পেছনের অংশ)
                    </p>
                    {docNomineeNidBack ? (
                      <p
                        className={`text-[10px] font-semibold flex items-center gap-1 mt-0.5 ${
                          docUploadStatus.NOMINEE_NID_BACK === 'error'
                            ? 'text-red-600'
                            : docUploadStatus.NOMINEE_NID_BACK === 'uploading'
                            ? 'text-blue-700'
                            : 'text-teal-700'
                        }`}
                      >
                        {docUploadStatus.NOMINEE_NID_BACK === 'uploading' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : docUploadStatus.NOMINEE_NID_BACK === 'error' ? (
                          <AlertCircle className="w-3 h-3" />
                        ) : (
                          <Check className="w-3 h-3" />
                        )}
                        {docNomineeNidBack.name}{' '}
                        {docUploadStatus.NOMINEE_NID_BACK === 'uploading'
                          ? '(আপলোড হচ্ছে...)'
                          : docUploadStatus.NOMINEE_NID_BACK === 'error'
                          ? '(আপলোড ব্যর্থ — আবার চেষ্টা হবে)'
                          : docUploadStatus.NOMINEE_NID_BACK === 'done'
                          ? '(আপলোড সম্পন্ন)'
                          : ''}
                      </p>
                    ) : (
                      <p className="text-[10px] text-slate-400">পেছনের ঠিকানার স্পষ্ট ছবি</p>
                    )}
                  </div>
                  <label className="cursor-pointer px-3 py-1.5 bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 rounded-lg text-xs font-semibold shrink-0">
                    {docNomineeNidBack ? 'পরিবর্তন' : t('chooseFile')}
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setDocNomineeNidBack(f);
                          setFieldError('docNomineeNidBack', '');
                          handleInstantDocUpload('NOMINEE_NID_BACK', f);
                        }
                      }}
                    />
                  </label>
                </div>

                {/* Nominee Photo */}
                <div
                  className={`p-3 rounded-xl border transition flex items-center justify-between ${
                    docNomineePhoto ? 'border-teal-300 bg-teal-50/40' : 'border-teal-200/80 bg-white'
                  }`}
                >
                  <div>
                    <p className="text-[11px] font-bold text-slate-800">
                      নমিনির পাসপোর্ট ছবি
                    </p>
                    {docNomineePhoto ? (
                      <p
                        className={`text-[10px] font-semibold flex items-center gap-1 mt-0.5 ${
                          docUploadStatus.NOMINEE_PHOTO === 'error'
                            ? 'text-red-600'
                            : docUploadStatus.NOMINEE_PHOTO === 'uploading'
                            ? 'text-blue-700'
                            : 'text-teal-700'
                        }`}
                      >
                        {docUploadStatus.NOMINEE_PHOTO === 'uploading' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : docUploadStatus.NOMINEE_PHOTO === 'error' ? (
                          <AlertCircle className="w-3 h-3" />
                        ) : (
                          <Check className="w-3 h-3" />
                        )}
                        {docNomineePhoto.name}{' '}
                        {docUploadStatus.NOMINEE_PHOTO === 'uploading'
                          ? '(আপলোড হচ্ছে...)'
                          : docUploadStatus.NOMINEE_PHOTO === 'error'
                          ? '(আপলোড ব্যর্থ — আবার চেষ্টা হবে)'
                          : docUploadStatus.NOMINEE_PHOTO === 'done'
                          ? '(আপলোড সম্পন্ন)'
                          : ''}
                      </p>
                    ) : (
                      <p className="text-[10px] text-slate-400">নমিনির পাসপোর্ট সাইজের ছবি</p>
                    )}
                  </div>
                  <label className="cursor-pointer px-3 py-1.5 bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 rounded-lg text-xs font-semibold shrink-0">
                    {docNomineePhoto ? 'পরিবর্তন' : t('chooseFile')}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setDocNomineePhoto(f);
                          setFieldError('docNomineePhoto', '');
                          handleInstantDocUpload('NOMINEE_PHOTO', f);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="pt-2 flex gap-3">
              <button
                type="button"
                onClick={() => setStep('loan')}
                className="w-1/3 py-3 rounded-xl border border-slate-300 text-slate-700 font-semibold text-xs cursor-pointer hover:bg-slate-50"
              >
                {language === 'bn' ? 'পেছনে' : 'Back'}
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={handleGoToReview}
                className="w-2/3 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <span>{isLoading ? 'ডকুমেন্ট আপলোড ও সংরক্ষণ হচ্ছে...' : (language === 'bn' ? 'ডকুমেন্ট সাবমিট করুন ও ফি জমার ধাপে যান' : 'Submit Documents & Proceed to Fee')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          STEP 7: Application Review & Fee Payment Numbers
         ======================================================== */}
      {step === 'review' && (
        <div className="rounded-2xl bg-white p-5 sm:p-8 border border-slate-200/80 shadow-sm space-y-4">
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="text-xs text-emerald-950">
              <strong className="block font-extrabold">আপনার আবেদন ও ডকুমেন্টস সফলভাবে সংরক্ষিত হয়েছে!</strong>
              <span>এখন নিচে প্রদত্ত বিকাশ, নগদ অথবা রকেট নাম্বারে নির্ধারিত আবেদন ফি <strong>{formatTaka(realTimeApplicationFee)}</strong> পাঠিয়ে ট্রানজেকশন আইডি অথবা স্ক্রিনশট জমা দিন।</span>
            </div>
          </div>

          <div className="space-y-3 pt-1 text-xs">
            {/* Official Application Fee Payment Numbers Card directly visible on Step 7 */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 text-white space-y-3 border border-emerald-700/50 shadow-lg">
              <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-400 block">
                    অফিশিয়াল আবেদন ফি জমার নাম্বারসমূহ
                  </span>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    নির্ধারিত ফি: <span className="text-amber-300 font-mono">{formatTaka(realTimeApplicationFee)}</span>
                  </h3>
                </div>
                <span className="text-[10px] bg-amber-400/20 text-amber-300 border border-amber-400/40 px-2.5 py-1 rounded-full font-bold">
                  Send Money
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* bKash Unlocked */}
                <div className="p-3 rounded-xl bg-white/10 border border-pink-400/40 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-pink-300">বিকাশ (bKash)</span>
                      <span className="text-[9px] bg-emerald-500/30 text-emerald-200 px-1.5 py-0.5 rounded font-bold">আনলক</span>
                    </div>
                    <p className="text-sm font-mono font-black text-white mt-0.5">01923759961</p>
                    <span className="text-[10px] text-slate-300">পার্সোনাল (Send Money)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText('01923759961');
                      setCopiedPayNum('01923759961');
                      setTimeout(() => setCopiedPayNum(null), 2000);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    {copiedPayNum === '01923759961' ? 'কপি হয়েছে' : 'কপি'}
                  </button>
                </div>

                {/* Nagad Unlocked */}
                <div className="p-3 rounded-xl bg-white/10 border border-orange-400/40 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-orange-300">নগদ (Nagad)</span>
                      <span className="text-[9px] bg-emerald-500/30 text-emerald-200 px-1.5 py-0.5 rounded font-bold">আনলক</span>
                    </div>
                    <p className="text-sm font-mono font-black text-white mt-0.5">01740075787</p>
                    <span className="text-[10px] text-slate-300">পার্সোনাল (Send Money)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText('01740075787');
                      setCopiedPayNum('nagad-01740075787');
                      setTimeout(() => setCopiedPayNum(null), 2000);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    {copiedPayNum === 'nagad-01740075787' ? 'কপি হয়েছে' : 'কপি'}
                  </button>
                </div>

                {/* Rocket Unlocked */}
                <div className="p-3 rounded-xl bg-white/10 border border-purple-400/40 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-purple-300">রকেট (Rocket)</span>
                      <span className="text-[9px] bg-emerald-500/30 text-emerald-200 px-1.5 py-0.5 rounded font-bold">আনলক</span>
                    </div>
                    <p className="text-sm font-mono font-black text-white mt-0.5">01740075787</p>
                    <span className="text-[10px] text-slate-300">পার্সোনাল (Send Money)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText('01740075787');
                      setCopiedPayNum('rocket-01740075787');
                      setTimeout(() => setCopiedPayNum(null), 2000);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    {copiedPayNum === 'rocket-01740075787' ? 'কপি হয়েছে' : 'কপি'}
                  </button>
                </div>

                {/* Trust Bank Official Account (LOCKED) */}
                <div className="p-3 rounded-xl bg-white/5 border border-dashed border-slate-500 flex items-center justify-between opacity-80">
                  <div>
                    <div className="flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5 text-amber-400" />
                      <span className="text-[11px] font-black text-slate-200">ট্রাস্ট ব্যাংক আই-ব্যাংকিং</span>
                    </div>
                    <p className="text-xs font-mono font-bold text-slate-400 mt-0.5">A/C: 0021-8892045190</p>
                    <span className="text-[9px] text-amber-300 font-semibold">অফিশিয়াল ব্যাংক অ্যাকাউন্ট</span>
                  </div>
                  <span className="px-2 py-1 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-extrabold">
                    লক করা
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleInitiateSubmission}
                className="w-full py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>ট্রানজেকশন আইডি (TrxID) অথবা স্ক্রিনশট জমা দিন ({formatTaka(realTimeApplicationFee)})</span>
              </button>
            </div>

            {/* Borrower Info Card */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex justify-between items-center border-b border-slate-200/60 pb-1.5">
                <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                  আবেদনকারীর তথ্য (Applicant Info)
                </span>
                <button onClick={() => setStep('personal')} className="text-emerald-700 font-bold hover:underline cursor-pointer">
                  এডিট
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-slate-700">
                <div>
                  <span className="text-slate-400 block text-[10px]">পূর্ণ নাম</span>
                  <strong>{fullName}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">মোবাইল</span>
                  <span className="font-mono">{phone}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">এনআইডি</span>
                  <span className="font-mono">{nidNumber}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">ঠিকানা</span>
                  <span>{upazila}, {district}</span>
                </div>
              </div>
            </div>

            {/* Requested Loan Card with Real-Time Fee */}
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5 text-slate-800">
              <div className="flex justify-between items-center border-b border-emerald-200/60 pb-1.5">
                <span className="font-bold text-emerald-900 uppercase tracking-wider text-[10px]">
                  ঋণের শর্তাবলি ও প্রসেসিং ফি (Loan & Fee Terms)
                </span>
                <button onClick={() => setStep('loan')} className="text-emerald-800 font-bold hover:underline cursor-pointer">
                  এডিট
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-slate-500 block text-[10px]">চাহিত ঋণ</span>
                  <strong className="text-base text-emerald-900 font-extrabold">{formatTaka(requestedAmount)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">পরিশোধ মেয়াদ</span>
                  <strong>{tenureMonths} মাস</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">মাসিক কিস্তি (৪.৫% সুদে)</span>
                  <strong className="text-emerald-800 font-bold">{formatTaka(estMonthlyEmi)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px]">ঋণের ধরন</span>
                  <span>{purpose}</span>
                </div>
              </div>
            </div>

            <div className="pt-2 flex gap-3">
              <button
                type="button"
                onClick={() => setStep('documents')}
                className="w-1/3 py-3 rounded-xl border border-slate-300 text-slate-700 font-semibold text-xs cursor-pointer hover:bg-slate-50"
              >
                {language === 'bn' ? 'পেছনে' : 'Back'}
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={handleInitiateSubmission}
                className="w-2/3 py-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-bold text-sm shadow-md transition disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{language === 'bn' ? 'আবেদন ফি জমা দিন ও পাঠান' : 'Pay Application Fee & Send'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          APPLICATION FEE PAYMENT MODAL (Prompt Requirement)
         ======================================================== */}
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

      {/* ========================================================
          STEP 8: Application Submitted Confirmation & Schedule
         ======================================================== */}
      {step === 'submitted' && (
        submittedSchedule ? (
          <div className="space-y-4">
            <LoanScheduleBreakdown
              schedule={submittedSchedule}
              applicationNumber={submittedAppNumber}
              onContinue={onCompleted}
              continueButtonText={language === 'bn' ? 'আবেদন সম্পন্ন হয়েছে — ড্যাশবোর্ডে যান' : 'Application Complete — Go to Dashboard'}
            />
          </div>
        ) : (
          <div className="rounded-2xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-md text-center">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-4 animate-in zoom-in duration-200">
              <Check className="w-8 h-8 stroke-[3]" />
            </div>

            <h2 className="text-2xl font-extrabold text-slate-900">{t('submittedTitle')}</h2>
            <p className="text-xs text-slate-600 mt-2 max-w-sm mx-auto leading-relaxed">
              {t('submittedSubtitle')}
            </p>

            <div className="my-6 p-4 rounded-xl bg-slate-50 border border-slate-200 max-w-sm mx-auto">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {t('applicationNumber')}
              </p>
              <p className="text-lg font-mono font-bold text-slate-900 mt-1">
                {submittedAppNumber || 'APP-RECEIVED'}
              </p>
              <p className="text-[11px] text-emerald-700 mt-1 font-semibold">
                স্ট্যাটাস: <strong>SUBMITTED / ফি ও ভেরিফিকেশন চলমান</strong>
              </p>
            </div>

            <div className="space-y-3 max-w-sm mx-auto">
              <button
                onClick={onCompleted}
                className="w-full py-3.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-md transition cursor-pointer"
              >
                {t('goToDashboardBtn')}
              </button>
            </div>
          </div>
        )
      )}
    </div>
  );
};

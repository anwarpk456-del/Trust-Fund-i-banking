import {
  CustomerProfile,
  LoanApplication,
  LoanDocument,
  Loan,
  Transaction,
  NotificationItem,
  DisbursementRequest,
  LoanScheduleCalculation,
} from '../types';
import { db } from '../firebase';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { cleanBdPhone, calculateApplicationFee } from '../utils/loanFeeCalculator';

const API_BASE = '/api';

export function getAuthToken(): string | null {
  return localStorage.getItem('trustfund_token');
}

export function setAuthToken(token: string | null) {
  if (token) {
    localStorage.setItem('trustfund_token', token);
  } else {
    localStorage.removeItem('trustfund_token');
  }
}

function getStoredPhone(): string {
  return cleanBdPhone(localStorage.getItem('trustfund_phone') || '');
}

function setStoredCredentials(phone: string, password?: string) {
  const clean = cleanBdPhone(phone);
  if (clean) {
    localStorage.setItem('trustfund_phone', clean);
  }
  if (password) {
    localStorage.setItem('trustfund_pw', password);
  }
}

export function clearStoredCredentials() {
  localStorage.removeItem('trustfund_token');
  localStorage.removeItem('trustfund_phone');
  localStorage.removeItem('trustfund_pw');
}

function cleanVal(val: any): string {
  if (val === null || val === undefined) return '';
  const s = String(val).replace(/^—+/, '').trim();
  if (!s || s === '—' || s === '-' || s === 'null' || s === 'undefined' || s === 'সম্মানিত গ্রাহক' || s === 'Valued Customer') {
    return '';
  }
  return s;
}

async function safeFs<T>(promise: Promise<T>, ms = 2500): Promise<T | null> {
  try {
    return await Promise.race([
      promise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
    ]);
  } catch {
    return null;
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
    headers.set('x-user-id', token);
  }

  // If not FormData, set Content-Type JSON
  if (!(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errorMsg = data?.error || `Request failed with status ${response.status}`;
    throw new Error(errorMsg);
  }

  return data as T;
}

export async function fileToCompressedDataUrl(file: File, maxDim = 900, quality = 0.68): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ফাইলটি পড়া সম্ভব হয়নি।'));
    reader.onload = () => {
      const result = reader.result as string;
      if (!file.type.startsWith('image/')) {
        resolve(result);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(result);
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(result);
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          let dataUrl = canvas.toDataURL('image/jpeg', quality);
          if (dataUrl.length > 260000) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.48);
          }
          resolve(dataUrl);
        } catch {
          resolve(result);
        }
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

// Helper to sync customer profile & account to Firestore permanently
async function syncProfileToFirestore(cleanPhone: string, userId: string, payload: any) {
  const safePhone = cleanBdPhone(cleanPhone);
  if (!safePhone || safePhone.length < 11) return;
  try {
    const docKey = `u_${safePhone}`;
    const now = new Date().toISOString();
    const existingSnap = await safeFs(getDoc(doc(db, 'customerProfiles', docKey)), 2000);
    const existingData = existingSnap?.exists() ? existingSnap.data() : {};

    const pick = (...vals: any[]) => {
      for (const v of vals) {
        const c = cleanVal(v);
        if (c) return c;
      }
      return '';
    };

    const resolvedUid = (userId && !userId.startsWith('u_')) ? userId : (existingData.userId || docKey);
    const mergedProfile: Record<string, any> = {
      ...existingData,
      id: resolvedUid,
      userId: resolvedUid,
      phone: safePhone,
      plainPassword: payload.password || existingData.plainPassword || localStorage.getItem('trustfund_pw') || '',
      fullName: pick(payload.fullName, existingData.fullName) || 'সম্মানিত গ্রাহক',
      nidNumber: pick(payload.nidNumber, existingData.nidNumber),
      dateOfBirth: pick(payload.dateOfBirth, existingData.dateOfBirth) || '1990-01-01',
      address: pick(payload.address, existingData.address),
      district: pick(payload.district, existingData.district),
      upazila: pick(payload.upazila, existingData.upazila),
      occupation: pick(payload.occupation, existingData.occupation),
      monthlyIncome: payload.monthlyIncome !== undefined && payload.monthlyIncome !== '' ? Number(payload.monthlyIncome) : (existingData.monthlyIncome || 20000),
      monthlyExpenses: payload.monthlyExpenses !== undefined && payload.monthlyExpenses !== '' ? Number(payload.monthlyExpenses) : (existingData.monthlyExpenses || 0),
      existingLoans: pick(payload.existingLoans, existingData.existingLoans) || 'কোনো ঋণ নেই',
      nomineeName: pick(payload.nomineeName, existingData.nomineeName),
      nomineeRelationship: pick(payload.nomineeRelationship, existingData.nomineeRelationship),
      nomineePhone: pick(payload.nomineePhone, existingData.nomineePhone),
      nomineeNid: pick(payload.nomineeNid, existingData.nomineeNid),
      accountNumber: payload.accountNumber || existingData.accountNumber || `TF-${safePhone.slice(-4)}-${safePhone.slice(3, 7)}`,
      availableBalance: existingData.availableBalance ?? 0,
      lockedSavingsBalance: existingData.lockedSavingsBalance ?? 0,
      askingBalance: existingData.askingBalance ?? 50000,
      accountStatus: existingData.accountStatus || 'ACTIVE',
      userStatus: 'ACTIVE',
      createdAt: existingData.createdAt || now,
      updatedAt: now,
    };

    await safeFs(
      Promise.all([
        setDoc(doc(db, 'users', docKey), {
          id: mergedProfile.userId,
          phone: safePhone,
          plainPassword: mergedProfile.plainPassword,
          role: 'CUSTOMER',
          status: 'ACTIVE',
          createdAt: mergedProfile.createdAt,
          updatedAt: now,
        }, { merge: true }),
        setDoc(doc(db, 'customerProfiles', docKey), mergedProfile, { merge: true }),
        setDoc(doc(db, 'accounts', `acc_${safePhone}`), {
          id: `acc_${safePhone}`,
          userId: mergedProfile.userId,
          phone: safePhone,
          accountNumber: mergedProfile.accountNumber,
          availableBalance: mergedProfile.availableBalance,
          lockedSavingsBalance: mergedProfile.lockedSavingsBalance,
          askingBalance: mergedProfile.askingBalance,
          status: mergedProfile.accountStatus,
          updatedAt: now,
        }, { merge: true }),
      ]),
      2500
    );
  } catch (err) {
    console.warn('Firestore profile sync warning:', err);
  }
}

export const api = {
  // Auth
  sendOtp: (phone: string, purpose = 'REGISTRATION') =>
    request<{ success: boolean; message: string; otpId: string; devOtpCode?: string; devNotice?: string }>(
      '/auth/send-otp',
      { method: 'POST', body: JSON.stringify({ phone, purpose }) }
    ),

  verifyOtp: (phone: string, otp: string) =>
    request<{ success: boolean; message: string; verificationToken: string }>(
      '/auth/verify-otp',
      { method: 'POST', body: JSON.stringify({ phone, otp }) }
    ),

  register: async (payload: any) => {
    const cleanPhone = cleanBdPhone(payload.phone || getStoredPhone());
    if (cleanPhone) {
      setStoredCredentials(cleanPhone, payload.password);
    }
    const res = await request<{ success: boolean; message: string; user: any; token?: string }>(
      '/auth/register',
      { method: 'POST', body: JSON.stringify(payload) }
    );
    const uid = res.user?.id || res.token || `u_${cleanPhone}`;
    await syncProfileToFirestore(cleanPhone, uid, {
      ...payload,
      accountNumber: res.user?.accountNumber,
    });
    return res;
  },

  login: async (phone: string, password: string) => {
    const cleanPhone = cleanBdPhone(phone);
    setStoredCredentials(cleanPhone, password);

    // Check Firestore first so if the backend container restarted, we re-hydrate the user profile & application seamlessly
    try {
      const docKey = `u_${cleanPhone}`;
      const profSnap = await getDoc(doc(db, 'customerProfiles', docKey)).catch(() => null);
      if (profSnap && profSnap.exists()) {
        const fsProf = profSnap.data();
        const regRes = await request<{ success: boolean; user: any; token?: string }>('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            phone: cleanPhone,
            password: password || fsProf.plainPassword || '123456',
            fullName: cleanVal(fsProf.fullName) || undefined,
            nidNumber: cleanVal(fsProf.nidNumber) || undefined,
            dateOfBirth: cleanVal(fsProf.dateOfBirth) || undefined,
            address: cleanVal(fsProf.address) || undefined,
            district: cleanVal(fsProf.district) || undefined,
            upazila: cleanVal(fsProf.upazila) || undefined,
            occupation: cleanVal(fsProf.occupation) || undefined,
            monthlyIncome: fsProf.monthlyIncome || undefined,
            monthlyExpenses: fsProf.monthlyExpenses ?? undefined,
            existingLoans: cleanVal(fsProf.existingLoans) || undefined,
            nomineeName: cleanVal(fsProf.nomineeName) || undefined,
            nomineeRelationship: cleanVal(fsProf.nomineeRelationship) || undefined,
            nomineePhone: cleanVal(fsProf.nomineePhone) || undefined,
            nomineeNid: cleanVal(fsProf.nomineeNid) || undefined,
          }),
        }).catch(() => null);

        if (regRes?.token || regRes?.user?.id) {
          setAuthToken(regRes.token || regRes.user.id);
        }

        // Also re-hydrate loan application if present in Firestore
        const appSnap = await getDoc(doc(db, 'loanApplications', `app_${cleanPhone}`)).catch(() => null);
        if (appSnap && appSnap.exists()) {
          const fsApp = appSnap.data();
          await request('/customer/loan-application', {
            method: 'POST',
            body: JSON.stringify({
              requestedAmount: fsApp.requestedAmount || 100000,
              tenureMonths: fsApp.tenureMonths || 12,
              purpose: fsApp.purpose || 'Business',
              purposeDetails: fsApp.purposeDetails || fsApp.purpose || 'Business',
              feePaymentMethod: fsApp.feePaymentMethod || undefined,
              feeTransactionId: cleanVal(fsApp.feeTransactionId) || undefined,
              feeScreenshotPath: fsApp.feeScreenshotPath || undefined,
            }),
          }).catch(() => null);
        }
      }
    } catch (e) {
      console.warn('Firestore login pre-sync warning:', e);
    }

    const res = await request<{ success: boolean; token: string; user: any }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify({ phone: cleanPhone || phone, password }) }
    );
    if (res.token) setAuthToken(res.token);
    await syncProfileToFirestore(cleanPhone, res.user?.id || res.token, {
      phone: cleanPhone,
      password,
      fullName: res.user?.name,
      accountNumber: res.user?.accountNumber,
    });
    return res;
  },

  loginWithOtp: async (phone: string, otp: string) => {
    const cleanPhone = cleanBdPhone(phone);
    setStoredCredentials(cleanPhone);

    // Re-hydrate from Firestore if present before logging in via OTP
    try {
      const profSnap = await getDoc(doc(db, 'customerProfiles', `u_${cleanPhone}`)).catch(() => null);
      if (profSnap && profSnap.exists()) {
        const fsProf = profSnap.data();
        const regRes = await request<{ success: boolean; user: any; token?: string }>('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            phone: cleanPhone,
            password: fsProf.plainPassword || '123456',
            fullName: cleanVal(fsProf.fullName) || undefined,
            nidNumber: cleanVal(fsProf.nidNumber) || undefined,
            dateOfBirth: cleanVal(fsProf.dateOfBirth) || undefined,
            address: cleanVal(fsProf.address) || undefined,
            district: cleanVal(fsProf.district) || undefined,
            upazila: cleanVal(fsProf.upazila) || undefined,
            occupation: cleanVal(fsProf.occupation) || undefined,
            monthlyIncome: fsProf.monthlyIncome || undefined,
            monthlyExpenses: fsProf.monthlyExpenses ?? undefined,
            existingLoans: cleanVal(fsProf.existingLoans) || undefined,
            nomineeName: cleanVal(fsProf.nomineeName) || undefined,
            nomineeRelationship: cleanVal(fsProf.nomineeRelationship) || undefined,
            nomineePhone: cleanVal(fsProf.nomineePhone) || undefined,
            nomineeNid: cleanVal(fsProf.nomineeNid) || undefined,
          }),
        }).catch(() => null);
        if (regRes?.token || regRes?.user?.id) {
          setAuthToken(regRes.token || regRes.user.id);
        }
      }
    } catch {}

    const res = await request<{ success: boolean; token: string; user: any }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify({ phone: cleanPhone || phone, otp: otp.trim() }) }
    );
    if (res.token) setAuthToken(res.token);
    await syncProfileToFirestore(cleanPhone, res.user?.id || res.token, {
      phone: cleanPhone,
      fullName: res.user?.name,
      accountNumber: res.user?.accountNumber,
    });
    return res;
  },

  getMe: async () => {
    try {
      return await request<{
        profile: CustomerProfile;
        application: LoanApplication | null;
        activeLoan: Loan | null;
        unreadNotifications: number;
      }>('/auth/me');
    } catch (err) {
      // If backend container restarted while user had an active token, auto-restore from Firestore or stored credentials!
      const cleanPhone = getStoredPhone();
      const savedPw = localStorage.getItem('trustfund_pw') || '123456';
      if (cleanPhone) {
        const loginRes = await api.login(cleanPhone, savedPw);
        if (loginRes.token) {
          setAuthToken(loginRes.token);
          return await request<{
            profile: CustomerProfile;
            application: LoanApplication | null;
            activeLoan: Loan | null;
            unreadNotifications: number;
          }>('/auth/me');
        }
      }
      throw err;
    }
  },

  submitLoanApplication: async (payload: {
    requestedAmount: number;
    tenureMonths: number;
    purpose: string;
    purposeDetails?: string;
    feePaymentMethod?: string;
    feeTransactionId?: string;
    feeScreenshotPath?: string;
  }) => {
    const res = await request<{ success: boolean; message: string; application: any; schedule?: LoanScheduleCalculation }>(
      '/customer/loan-application',
      { method: 'POST', body: JSON.stringify(payload) }
    );

    try {
      const cleanPhone = getStoredPhone();
      const authUid = getAuthToken() || '';
      if (!cleanPhone && !authUid) return res;

      const docKey = cleanPhone ? `u_${cleanPhone}` : authUid;
      const appKey = cleanPhone ? `app_${cleanPhone}` : (res.application?.id || '');
      if (!appKey) return res;

      const profSnap = cleanPhone ? await safeFs(getDoc(doc(db, 'customerProfiles', docKey)), 2000) : null;
      const profData = profSnap?.exists() ? profSnap.data() : {};
      const existingAppSnap = await safeFs(getDoc(doc(db, 'loanApplications', appKey)), 2000);
      const existingApp = existingAppSnap?.exists() ? existingAppSnap.data() : {};
      const now = new Date().toISOString();
      const fee = calculateApplicationFee(payload.requestedAmount);
      const estInterest = Math.round(payload.requestedAmount * 0.045 * (payload.tenureMonths / 12));
      const estTotalPayable = Math.round(payload.requestedAmount + estInterest);
      const estMonthlyEmi = Math.round(estTotalPayable / payload.tenureMonths);

      const fullAppRecord: Record<string, any> = {
        ...existingApp,
        id: res.application?.id || existingApp.id || appKey,
        applicationNumber: res.application?.applicationNumber || existingApp.applicationNumber || `APP-${new Date().getFullYear()}-${cleanPhone.slice(-4) || '1001'}`,
        userId: authUid || profData.userId || docKey,
        phone: cleanPhone || profData.phone || '',
        plainPassword: profData.plainPassword || localStorage.getItem('trustfund_pw') || '',
        customerName: cleanVal(profData.fullName) || 'সম্মানিত গ্রাহক',
        fullName: cleanVal(profData.fullName) || 'সম্মানিত গ্রাহক',
        nidNumber: cleanVal(profData.nidNumber),
        dateOfBirth: cleanVal(profData.dateOfBirth) || '1990-01-01',
        address: cleanVal(profData.address),
        district: cleanVal(profData.district),
        upazila: cleanVal(profData.upazila),
        occupation: cleanVal(profData.occupation),
        monthlyIncome: profData.monthlyIncome || 20000,
        monthlyExpenses: profData.monthlyExpenses || 0,
        existingLoans: cleanVal(profData.existingLoans) || 'কোনো ঋণ নেই',
        nomineeName: cleanVal(profData.nomineeName),
        nomineeRelationship: cleanVal(profData.nomineeRelationship),
        nomineePhone: cleanVal(profData.nomineePhone),
        nomineeNid: cleanVal(profData.nomineeNid),
        photoUrl: profData.photoUrl || existingApp.photoUrl || null,
        accountNumber: profData.accountNumber || (cleanPhone ? `TF-${cleanPhone.slice(-4)}` : ''),
        availableBalance: profData.availableBalance ?? 0,
        lockedSavingsBalance: profData.lockedSavingsBalance ?? 0,
        askingBalance: payload.requestedAmount,
        requestedAmount: payload.requestedAmount,
        approvedAmount: existingApp.approvedAmount || payload.requestedAmount,
        tenureMonths: payload.tenureMonths,
        interestRate: 4.5,
        totalInterest: estInterest,
        totalPayable: estTotalPayable,
        monthlyInstallment: estMonthlyEmi,
        purpose: payload.purpose,
        purposeDetails: payload.purposeDetails || payload.purpose,
        applicationFee: fee,
        feePaymentMethod: payload.feePaymentMethod || existingApp.feePaymentMethod || null,
        feeTransactionId: cleanVal(payload.feeTransactionId) || cleanVal(existingApp.feeTransactionId) || null,
        feeScreenshotPath: payload.feeScreenshotPath || existingApp.feeScreenshotPath || null,
        feePaidAt: (payload.feeTransactionId || payload.feeScreenshotPath) ? now : (existingApp.feePaidAt || null),
        feePaymentStatus: (payload.feeTransactionId || payload.feeScreenshotPath) ? 'SUBMITTED' : (existingApp.feePaymentStatus || 'PENDING'),
        status: existingApp.status || 'SUBMITTED',
        submittedAt: existingApp.submittedAt || now,
        updatedAt: now,
      };

      const writes: Promise<any>[] = [
        setDoc(doc(db, 'loanApplications', appKey), fullAppRecord, { merge: true }),
      ];
      if (res.application?.id && res.application.id !== appKey) {
        writes.push(setDoc(doc(db, 'loanApplications', res.application.id), fullAppRecord, { merge: true }));
      }
      if (cleanPhone) {
        writes.push(
          setDoc(doc(db, 'customerProfiles', docKey), {
            latestAppId: fullAppRecord.id,
            latestAppNumber: fullAppRecord.applicationNumber,
            latestAppStatus: fullAppRecord.status,
            requestedAmount: payload.requestedAmount,
            tenureMonths: payload.tenureMonths,
            purpose: payload.purpose,
            applicationFee: fee,
            askingBalance: payload.requestedAmount,
            submittedAt: fullAppRecord.submittedAt,
            updatedAt: now,
          }, { merge: true }),
          setDoc(doc(db, 'accounts', `acc_${cleanPhone}`), {
            askingBalance: payload.requestedAmount,
            updatedAt: now,
          }, { merge: true })
        );
      }
      await safeFs(Promise.all(writes), 2500);
    } catch (err) {
      console.warn('Firestore loanApplication sync warning:', err);
    }

    return res;
  },

  submitApplicationFee: async (payload: {
    applicationId?: string;
    paymentMethod?: string;
    feePaymentMethod?: string;
    transactionId?: string;
    feeTransactionId?: string;
    screenshotFile?: File | null;
    screenshotBase64?: string;
    feeScreenshotPath?: string;
    applicationFee?: number;
  }) => {
    let screenshotData = payload.screenshotBase64 || payload.feeScreenshotPath || undefined;
    if (!screenshotData && payload.screenshotFile) {
      screenshotData = await fileToCompressedDataUrl(payload.screenshotFile);
    }

    const method = payload.feePaymentMethod || payload.paymentMethod || 'BKASH';
    const trxId = (payload.feeTransactionId || payload.transactionId || '').trim().toUpperCase();

    const res = await request<{ success: boolean; message: string; applicationId: string }>(
      '/customer/submit-fee',
      {
        method: 'POST',
        body: JSON.stringify({
          applicationId: payload.applicationId,
          paymentMethod: method,
          feePaymentMethod: method,
          transactionId: trxId,
          feeTransactionId: trxId,
          screenshotBase64: screenshotData,
          feeScreenshotPath: screenshotData,
          applicationFee: payload.applicationFee,
        }),
      }
    );

    try {
      const cleanPhone = getStoredPhone();
      const authUid = getAuthToken() || '';
      const docKey = cleanPhone ? `u_${cleanPhone}` : authUid;
      const appKey = cleanPhone ? `app_${cleanPhone}` : (payload.applicationId || res.applicationId || '');
      const now = new Date().toISOString();

      const updateFields: Record<string, any> = {
        feePaymentMethod: method,
        feeTransactionId: trxId || 'SCREENSHOT-UPLOADED',
        feePaymentStatus: 'SUBMITTED',
        feePaidAt: now,
        updatedAt: now,
      };
      if (screenshotData) {
        updateFields.feeScreenshotPath = screenshotData;
      }
      if (payload.applicationFee) {
        updateFields.applicationFee = payload.applicationFee;
      }

      const writes: Promise<any>[] = [];
      if (appKey) writes.push(setDoc(doc(db, 'loanApplications', appKey), updateFields, { merge: true }));
      if (res.applicationId && res.applicationId !== appKey) {
        writes.push(setDoc(doc(db, 'loanApplications', res.applicationId), updateFields, { merge: true }));
      }
      if (docKey) writes.push(setDoc(doc(db, 'customerProfiles', docKey), updateFields, { merge: true }));
      await safeFs(Promise.all(writes), 2500);
    } catch (err) {
      console.warn('Firestore fee sync warning:', err);
    }

    return res;
  },

  calculateLoanSchedule: (requestedAmount: number, tenureMonths: number) =>
    request<{ success: boolean; schedule: LoanScheduleCalculation }>(
      '/customer/calculate-schedule',
      { method: 'POST', body: JSON.stringify({ requestedAmount, tenureMonths }) }
    ),

  uploadDocument: async (applicationId: string, documentType: string, file: File) => {
    const base64Data = await fileToCompressedDataUrl(file);
    const res = await request<{ success: boolean; message: string; document: LoanDocument }>(
      '/customer/upload-document',
      {
        method: 'POST',
        body: JSON.stringify({
          applicationId,
          documentType,
          base64Data,
          fileName: file.name || `${documentType}.jpg`,
        }),
      }
    );

    // Immediately persist the uploaded file to Firestore loanDocuments collection so Admin Panel sees it on any instance
    try {
      const cleanPhone = getStoredPhone();
      const userId = getAuthToken() || (cleanPhone ? `u_${cleanPhone}` : '');
      if (!userId && !cleanPhone) return res;

      const docKey = cleanPhone ? `doc_${cleanPhone}_${documentType}` : `doc_${userId}_${documentType}`;
      const appKey = cleanPhone ? `app_${cleanPhone}` : (applicationId || res.document?.applicationId || `app_${userId}`);
      const now = new Date().toISOString();
      const detectedMime = file.type || (base64Data.match(/^data:([^;]+);base64,/)?.[1]) || 'image/jpeg';

      await safeFs(
        setDoc(doc(db, 'loanDocuments', docKey), {
          id: res.document?.id || docKey,
          applicationId: res.document?.applicationId || applicationId || appKey,
          appKey,
          userId,
          phone: cleanPhone,
          documentType,
          fileName: file.name || `${documentType}.jpg`,
          filePath: base64Data,
          fileSize: base64Data.length,
          mimeType: detectedMime,
          verificationStatus: 'PENDING',
          createdAt: now,
        }, { merge: true }),
        2500
      );

      if (documentType === 'APPLICANT_PHOTO' || documentType === 'BORROWER_PHOTO') {
        const profKey = cleanPhone ? `u_${cleanPhone}` : userId;
        await safeFs(
          Promise.all([
            setDoc(doc(db, 'customerProfiles', profKey), {
              photoUrl: base64Data,
              updatedAt: now,
            }, { merge: true }),
            setDoc(doc(db, 'loanApplications', appKey), {
              photoUrl: base64Data,
              updatedAt: now,
            }, { merge: true }),
          ]),
          2500
        );
      }

      if (documentType === 'FEE_PAYMENT_SCREENSHOT') {
        const profKey = cleanPhone ? `u_${cleanPhone}` : userId;
        await safeFs(
          Promise.all([
            setDoc(doc(db, 'loanApplications', appKey), {
              feeScreenshotPath: base64Data,
              feePaidAt: now,
              feePaymentStatus: 'SUBMITTED',
              updatedAt: now,
            }, { merge: true }),
            setDoc(doc(db, 'customerProfiles', profKey), {
              feeScreenshotPath: base64Data,
              feePaidAt: now,
              feePaymentStatus: 'SUBMITTED',
              updatedAt: now,
            }, { merge: true }),
          ]),
          2500
        );
      }
    } catch (err) {
      console.warn(`Firestore document sync warning (${documentType}):`, err);
    }

    return res;
  },

  getDocuments: () =>
    request<{ documents: LoanDocument[] }>('/customer/documents'),

  getLoanDetails: () =>
    request<{
      hasActiveLoan: boolean;
      loan?: Loan;
      application?: LoanApplication | null;
      installments?: any[];
      schedule?: LoanScheduleCalculation;
    }>('/customer/loan-details'),

  addSavings: (amount: number, paymentMethod: string, providerReference?: string) =>
    request<{ success: boolean; message: string; transactionRef: string }>(
      '/customer/add-savings',
      { method: 'POST', body: JSON.stringify({ amount, paymentMethod, providerReference }) }
    ),

  payInstallment: (installmentId: string, paymentMethod?: string, referenceNumber?: string) =>
    request<{ success: boolean; message: string; transactionRef: string }>(
      '/customer/pay-installment',
      { method: 'POST', body: JSON.stringify({ installmentId, paymentMethod, referenceNumber }) }
    ),

  getTransactions: () =>
    request<{ transactions: Transaction[] }>('/customer/transactions'),

  getNotifications: () =>
    request<{ notifications: NotificationItem[] }>('/customer/notifications'),

  markNotificationsRead: (notificationId?: string) =>
    request<{ success: boolean }>(
      '/customer/notifications/mark-read',
      { method: 'POST', body: JSON.stringify({ notificationId }) }
    ),

  updateProfile: async (payload: any) => {
    const res = await request<{ success: boolean; message: string }>('/customer/profile', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const cleanPhone = getStoredPhone();
    if (cleanPhone) {
      await syncProfileToFirestore(cleanPhone, getAuthToken() || `u_${cleanPhone}`, payload);
    }
    return res;
  },

  requestDisbursement: (payload: { bankName: string; branchName?: string; bankAccountNumber: string; accountHolderName?: string; routingNumber?: string }) =>
    request<{ success: boolean; message: string; disbursement: DisbursementRequest }>('/customer/disbursement-request', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  getDisbursementRequest: () =>
    request<{ disbursement: DisbursementRequest | null; suggestedAmount?: number; suggestedSavings?: number }>('/customer/disbursement-request'),

  changePassword: (payload: any) =>
    request<{ success: boolean; message: string }>('/customer/change-password', { method: 'POST', body: JSON.stringify(payload) })
};


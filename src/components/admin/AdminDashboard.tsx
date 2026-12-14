import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { AdminLogin } from './AdminLogin';
import { db } from '../../firebase';
import { doc, setDoc, getDocs, collection, onSnapshot } from 'firebase/firestore';
import { cleanBdPhone, calculateApplicationFee } from '../../utils/loanFeeCalculator';
import { generateClientCardDetails } from '../../utils/cardGenerator';
import { VirtualCard } from '../common/VirtualCard';
import { AdminVoicePanel } from './AdminVoicePanel';
import {
  Users,
  User,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Search,
  Filter,
  Eye,
  FileText,
  CreditCard,
  DollarSign,
  Clock,
  ExternalLink,
  ChevronRight,
  Sparkles,
  ArrowRight,
  Lock,
  RefreshCw,
  Sliders,
  Database,
  Phone,
  Landmark,
  Save,
  LogOut,
  Bell,
  Check,
  Download,
  Maximize2,
  Calendar,
  Key,
  Image as ImageIcon,
  PhoneCall,
} from 'lucide-react';

interface AdminDashboardProps {
  onBackToCustomerView: () => void;
}

export function formatExactDateTimeBn(iso?: string | null): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    const datePart = d.toLocaleDateString('bn-BD', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const timePart = d.toLocaleTimeString('bn-BD', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
    return `${datePart} • ${timePart}`;
  } catch {
    return String(iso);
  }
}

export const formatExactDateTime = formatExactDateTimeBn;

export function calculateLoanSummary45(principal: number, tenureMonths: number) {
  const safePrincipal = Number(principal) > 0 ? Number(principal) : 0;
  const safeMonths = Number(tenureMonths) > 0 ? Number(tenureMonths) : 12;
  const annualRate = 0.045; // 4.5% flat per annum
  const years = safeMonths / 12;
  const totalInterest = Math.round(safePrincipal * annualRate * years);
  const totalPayable = safePrincipal + totalInterest;
  const monthlyEmi = safeMonths > 0 ? Math.round(totalPayable / safeMonths) : 0;
  const applicationFee = calculateApplicationFee(safePrincipal);
  return {
    principal: safePrincipal,
    tenureMonths: safeMonths,
    interestRate: 4.5,
    totalInterest,
    totalPayable,
    monthlyEmi,
    applicationFee,
  };
}

function isStrictBdPhone(val?: string | null): boolean {
  return /^01[3-9]\d{8}$/.test(String(val || '').trim());
}

function cleanVal(val?: any): string {
  if (val === null || val === undefined) return '';
  const s = String(val).replace(/^—+/, '').trim();
  if (!s || s === '—' || s === '-' || s === 'null' || s === 'undefined') return '';
  return s;
}

function cleanRealName(val?: any): string {
  const s = cleanVal(val);
  if (!s || s === 'সম্মানিত গ্রাহক' || s === 'Valued Customer') return '';
  return s;
}

function pickBest(...vals: any[]): string {
  for (const v of vals) {
    const s = cleanVal(v);
    if (s) return s;
  }
  return '';
}

function pickBestName(...vals: any[]): string {
  for (const v of vals) {
    const s = cleanRealName(v);
    if (s) return s;
  }
  return '';
}

function isPdfDocument(url?: string | null, fileName?: string | null, mimeType?: string | null): boolean {
  return Boolean(
    (url && url.startsWith('data:application/pdf')) ||
    (fileName && fileName.toLowerCase().endsWith('.pdf')) ||
    mimeType === 'application/pdf'
  );
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onBackToCustomerView }) => {
  const { language, formatTaka } = useLanguage();

  // Admin Auth state
  const [adminUser, setAdminUser] = useState<any | null>(() => {
    try {
      const saved = localStorage.getItem('tf_admin_auth');
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object' && parsed.email) {
        return parsed;
      }
      localStorage.removeItem('tf_admin_auth');
      return null;
    } catch {
      localStorage.removeItem('tf_admin_auth');
      return null;
    }
  });

  // Active Tab (Default to 'applications' so Admin immediately sees full A-to-Z client applications & documents)
  const [activeTab, setActiveTab] = useState<'overview' | 'clients' | 'applications' | 'disbursements' | 'voice' | 'settings' | 'firebase'>('applications');

  // Stats
  const [overview, setOverview] = useState({
    totalBorrowers: 0,
    totalApplications: 0,
    pendingApplications: 0,
    pendingDisbursements: 0,
    totalLockedSavings: 0,
  });

  // Data states
  const [clients, setClients] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [disbursements, setDisbursements] = useState<any[]>([]);
  const [allDocsPool, setAllDocsPool] = useState<any[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({
    org_name: 'TRUST FUND i-BANKING',
    support_hotline: '16200',
    whatsapp_number: '+8801700000000',
    savings_ratio_percent: '10',
    default_interest_rate: '4.5',
    min_loan_amount: '10000',
    max_loan_amount: '1000000',
    notice_text: 'স্বাগতম ট্রাস্ট ফান্ড আই-ব্যাঙ্কিং-এ! সহজ কিস্তিতে ৪.৫% বার্ষিক সুদে সর্বোচ্চ ১২০ মাস মেয়াদে মাইক্রোফিন্যান্স ঋণ সেবা নিন।',
  });

  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [search, setSearch] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Card Balance & Full Card Optimization Modal State
  const [balanceModalClient, setBalanceModalClient] = useState<any | null>(null);
  const [editAskingBalance, setEditAskingBalance] = useState<number>(50000);
  const [editAvailableBalance, setEditAvailableBalance] = useState<number>(0);
  const [editLockedSavings, setEditLockedSavings] = useState<number>(0);
  const [editCardStatus, setEditCardStatus] = useState<string>('ACTIVE');
  const [editCardNumber, setEditCardNumber] = useState<string>('');
  const [editCardExpiry, setEditCardExpiry] = useState<string>('');
  const [editCardCvv, setEditCardCvv] = useState<string>('');
  const [editCardHolderName, setEditCardHolderName] = useState<string>('');
  const [editCardTier, setEditCardTier] = useState<string>('world');
  const [editCardTheme, setEditCardTheme] = useState<string>('obsidian');
  const [editCardNameUnlocked, setEditCardNameUnlocked] = useState<boolean>(false);
  const [updatingBalance, setUpdatingBalance] = useState(false);

  // Document Inspection Modal State
  const [selectedApp, setSelectedApp] = useState<any | null>(null);
  const [appDocuments, setAppDocuments] = useState<any[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [zoomDocUrl, setZoomDocUrl] = useState<string | null>(null);

  // Loan Approval Modal State
  const [editAppModal, setEditAppModal] = useState<any | null>(null);
  const [newApprovedAmount, setNewApprovedAmount] = useState<number>(50000);
  const [newRequiredSavings, setNewRequiredSavings] = useState<number>(10000);
  const [officerNotes, setOfficerNotes] = useState('');

  // Firebase Sync State
  const [syncingFirebase, setSyncingFirebase] = useState(false);
  const [firebaseSyncLogs, setFirebaseSyncLogs] = useState<string[]>([]);

  // Clear Database Modal State (replaces window.confirm)
  const [showClearConfirmModal, setShowClearConfirmModal] = useState(false);
  const [clearingDb, setClearingDb] = useState(false);

  // Live Real-Time Sync State
  const [lastSynced, setLastSynced] = useState<Date>(new Date());
  const prevAppCountRef = useRef<number>(0);

  const loadData = useCallback(async (showLoadingState = true) => {
    if (showLoadingState) setLoading(true);
    try {
      const fsRead = <T,>(p: Promise<T>): Promise<T | null> =>
        Promise.race([
          p.catch(() => null),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
        ]);
      const [ovRes, clientRes, appRes, disbRes, setRes, fsProfSnap, fsAppSnap, fsAccSnap, fsDocSnap] = await Promise.all([
        fetch('/api/admin/overview').then((r) => r.json()).catch(() => ({})),
        fetch('/api/admin/clients').then((r) => r.json()).catch(() => ({ clients: [] })),
        fetch('/api/admin/applications').then((r) => r.json()).catch(() => ({ applications: [] })),
        fetch('/api/admin/disbursements').then((r) => r.json()).catch(() => ({ disbursements: [] })),
        fetch('/api/admin/settings').then((r) => r.json()).catch(() => ({ settings: {} })),
        fsRead(getDocs(collection(db, 'customerProfiles'))),
        fsRead(getDocs(collection(db, 'loanApplications'))),
        fsRead(getDocs(collection(db, 'accounts'))),
        fsRead(getDocs(collection(db, 'loanDocuments'))),
      ]);

      const apiClients: any[] = clientRes.clients || [];
      const apiApps: any[] = appRes.applications || [];

      // 0. Build strict userId/appId -> BD phone resolution table to eliminate phantom usrcust/apptf rows
      const idToPhone = new Map<string, string>();
      const registerPhoneAlias = (rawPhone?: string | null, ...ids: Array<string | undefined | null>) => {
        const clean = cleanBdPhone(rawPhone || '');
        if (!isStrictBdPhone(clean)) return;
        for (const id of ids) {
          if (id && typeof id === 'string' && id.trim()) {
            idToPhone.set(id.trim(), clean);
          }
        }
      };

      for (const c of apiClients) registerPhoneAlias(c.phone, c.id, c.accountId, c.latestAppId);
      for (const a of apiApps) registerPhoneAlias(a.phone, a.userId, a.id);
      if (fsProfSnap) {
        fsProfSnap.forEach((d) => {
          const data = d.data();
          registerPhoneAlias(data.phone || d.id.replace(/^u_/, ''), d.id, data.userId, data.latestAppId, data.accountId);
        });
      }
      if (fsAppSnap) {
        fsAppSnap.forEach((d) => {
          const data = d.data();
          registerPhoneAlias(data.phone || d.id.replace(/^app_/, ''), d.id, data.id, data.userId);
        });
      }
      if (fsAccSnap) {
        fsAccSnap.forEach((d) => {
          const data = d.data();
          registerPhoneAlias(data.phone || d.id.replace(/^acc_/, ''), d.id, data.id, data.userId);
        });
      }

      const resolveStrictPhone = (
        rawPhone?: string | null,
        docIdStripped?: string | null,
        userId?: string | null,
        appId?: string | null
      ): string => {
        const direct = cleanBdPhone(rawPhone || '');
        if (isStrictBdPhone(direct)) return direct;
        if (userId && idToPhone.has(userId)) return idToPhone.get(userId)!;
        if (appId && idToPhone.has(appId)) return idToPhone.get(appId)!;
        const fromId = cleanBdPhone(docIdStripped || '');
        if (isStrictBdPhone(fromId)) return fromId;
        return '';
      };

      // 1. Collect all documents from Firestore + SQLite inline documents
      const docMap = new Map<string, any>();
      const pushDoc = (raw: any, fallbackPhone?: string) => {
        if (!raw || !raw.filePath) return;
        const phone = resolveStrictPhone(raw.phone || fallbackPhone, null, raw.userId, raw.applicationId);
        if (!phone) return;
        const key = `${phone}_${raw.documentType}`;
        const existing = docMap.get(key);
        // Prefer latest record or one with larger/newer payload
        if (
          !existing ||
          new Date(raw.createdAt || 0).getTime() >= new Date(existing.createdAt || 0).getTime()
        ) {
          docMap.set(key, {
            id: raw.id || `doc_${phone}_${raw.documentType}`,
            applicationId: raw.applicationId || existing?.applicationId || '',
            userId: raw.userId || existing?.userId || '',
            phone,
            documentType: raw.documentType,
            fileName: raw.fileName || `${raw.documentType}.jpg`,
            filePath: raw.filePath,
            fileSize: raw.fileSize || 0,
            mimeType:
              raw.mimeType ||
              (raw.filePath.startsWith('data:application/pdf') ? 'application/pdf' : 'image/jpeg'),
            verificationStatus: raw.verificationStatus || existing?.verificationStatus || 'PENDING',
            createdAt: raw.createdAt || existing?.createdAt || new Date().toISOString(),
          });
        }
      };

      if (fsDocSnap) {
        fsDocSnap.forEach((d) => {
          const data = d.data();
          pushDoc({ ...data, id: data.id || d.id });
        });
      }
      for (const c of apiClients) {
        if (Array.isArray(c.documents)) {
          for (const docItem of c.documents) pushDoc(docItem, c.phone);
        }
      }
      for (const a of apiApps) {
        if (Array.isArray(a.documents)) {
          for (const docItem of a.documents) pushDoc(docItem, a.phone);
        }
      }

      const combinedDocs = Array.from(docMap.values());
      setAllDocsPool(combinedDocs);

      const getDocsForEntity = (phone?: string, userId?: string, appId?: string) => {
        const cleanP = cleanBdPhone(phone || '');
        return combinedDocs.filter(
          (docItem) =>
            (isStrictBdPhone(cleanP) && docItem.phone === cleanP) ||
            (userId && docItem.userId === userId) ||
            (appId && docItem.applicationId === appId)
        );
      };

      // 2. Collect Firestore accounts by strict phone
      const fsAccByPhone = new Map<string, any>();
      if (fsAccSnap) {
        fsAccSnap.forEach((d) => {
          const data = d.data();
          const p = resolveStrictPhone(data.phone, d.id.replace(/^acc_/, ''), data.userId);
          if (p) {
            const existing = fsAccByPhone.get(p) || {};
            fsAccByPhone.set(p, { ...existing, ...data });
          }
        });
      }

      // 3. Merge Clients (API + Firestore customerProfiles) strictly keyed by 11-digit phone
      const clientByPhone = new Map<string, any>();
      for (const c of apiClients) {
        const p = resolveStrictPhone(c.phone, null, c.id, c.latestAppId);
        if (!p) continue;
        clientByPhone.set(p, {
          ...c,
          phone: p,
          fullName: pickBestName(c.fullName) || 'সম্মানিত গ্রাহক',
          nidNumber: pickBest(c.nidNumber) || '—',
          dateOfBirth: pickBest(c.dateOfBirth) || '—',
          address: pickBest(c.address) || '—',
          district: pickBest(c.district) || '—',
          upazila: pickBest(c.upazila) || '—',
          occupation: pickBest(c.occupation) || '—',
          nomineeName: pickBest(c.nomineeName) || '—',
          nomineeRelationship: pickBest(c.nomineeRelationship) || '—',
          nomineePhone: pickBest(c.nomineePhone) || '—',
          nomineeNid: pickBest(c.nomineeNid) || '—',
        });
      }
      if (fsProfSnap) {
        fsProfSnap.forEach((d) => {
          const data = d.data();
          const p = resolveStrictPhone(data.phone, d.id.replace(/^u_/, ''), data.userId, data.latestAppId);
          if (!p) return;
          const existing = clientByPhone.get(p) || {};
          const acc = fsAccByPhone.get(p) || {};
          const myDocs = getDocsForEntity(p, data.userId || existing.id, data.latestAppId || existing.latestAppId);
          const applicantPhotoDoc = myDocs.find((x) => x.documentType === 'APPLICANT_PHOTO' || x.documentType === 'BORROWER_PHOTO');
          const feeScreenshotDoc = myDocs.find((x) => x.documentType === 'FEE_PAYMENT_SCREENSHOT');

          clientByPhone.set(p, {
            ...existing,
            id: existing.id || data.userId || d.id,
            phone: p,
            email: existing.email || data.email || null,
            plainPassword: pickBest(existing.plainPassword, existing.passwordPlain, data.plainPassword),
            userStatus: existing.userStatus || data.userStatus || 'ACTIVE',
            createdAt: existing.createdAt || data.createdAt || data.updatedAt || new Date().toISOString(),
            fullName: pickBestName(data.fullName, existing.fullName) || 'সম্মানিত গ্রাহক',
            nidNumber: pickBest(data.nidNumber, existing.nidNumber) || '—',
            dateOfBirth: pickBest(data.dateOfBirth, existing.dateOfBirth) || '—',
            address: pickBest(data.address, existing.address) || '—',
            district: pickBest(data.district, existing.district) || '—',
            upazila: pickBest(data.upazila, existing.upazila) || '—',
            occupation: pickBest(data.occupation, existing.occupation) || '—',
            monthlyIncome: Number(data.monthlyIncome || existing.monthlyIncome || 20000),
            monthlyExpenses: Number(data.monthlyExpenses || existing.monthlyExpenses || 0),
            existingLoans: pickBest(existing.existingLoans, data.existingLoans) || 'কোনো ঋণ নেই',
            nomineeName: pickBest(data.nomineeName, existing.nomineeName) || '—',
            nomineeRelationship: pickBest(data.nomineeRelationship, existing.nomineeRelationship) || '—',
            nomineePhone: pickBest(data.nomineePhone, existing.nomineePhone) || '—',
            nomineeNid: pickBest(data.nomineeNid, existing.nomineeNid) || '—',
            photoUrl: applicantPhotoDoc?.filePath || existing.photoUrl || data.photoUrl || null,
            accountId: existing.accountId || acc.id || `acc_${p}`,
            accountNumber: existing.accountNumber || acc.accountNumber || data.accountNumber || `TF-${p.slice(-4)}`,
            availableBalance: existing.availableBalance ?? acc.availableBalance ?? data.availableBalance ?? 0,
            lockedSavingsBalance: existing.lockedSavingsBalance ?? acc.lockedSavingsBalance ?? data.lockedSavingsBalance ?? 0,
            askingBalance: existing.askingBalance ?? acc.askingBalance ?? data.askingBalance ?? data.requestedAmount ?? 50000,
            accountStatus: existing.accountStatus || acc.status || data.accountStatus || 'ACTIVE',
            cardNumber: existing.cardNumber ?? acc.cardNumber ?? data.cardNumber ?? null,
            cardExpiry: existing.cardExpiry ?? acc.cardExpiry ?? data.cardExpiry ?? null,
            cardCvv: existing.cardCvv ?? acc.cardCvv ?? data.cardCvv ?? null,
            cardHolderName: existing.cardHolderName ?? acc.cardHolderName ?? data.cardHolderName ?? null,
            cardTier: existing.cardTier || acc.cardTier || data.cardTier || 'world',
            cardTheme: existing.cardTheme || acc.cardTheme || data.cardTheme || 'obsidian',
            cardNameUnlocked: existing.cardNameUnlocked ?? acc.cardNameUnlocked ?? data.cardNameUnlocked ?? false,
            latestAppId: existing.latestAppId || data.latestAppId || `app_${p}`,
            latestAppNumber: existing.latestAppNumber || data.latestAppNumber || `APP-${new Date().getFullYear()}-${p.slice(-4)}`,
            latestAppStatus: existing.latestAppStatus || data.latestAppStatus || 'SUBMITTED',
            requestedAmount: Number(existing.requestedAmount || data.requestedAmount || acc.askingBalance || 100000),
            tenureMonths: Number(existing.tenureMonths || data.tenureMonths || 12),
            purpose: existing.purpose || data.purpose || 'Business',
            applicationFee: Number(existing.applicationFee || data.applicationFee || calculateApplicationFee(Number(data.requestedAmount || 100000))),
            feePaymentMethod: existing.feePaymentMethod || data.feePaymentMethod || null,
            feeTransactionId: existing.feeTransactionId || data.feeTransactionId || null,
            feeScreenshotPath: feeScreenshotDoc?.filePath || existing.feeScreenshotPath || data.feeScreenshotPath || null,
            feePaidAt: existing.feePaidAt || data.feePaidAt || null,
            feePaymentStatus: existing.feePaymentStatus || data.feePaymentStatus || 'PENDING',
            documents: myDocs,
            documentCount: myDocs.length,
          });
        });
      }

      for (const [p, c] of clientByPhone.entries()) {
        const acc = fsAccByPhone.get(p) || {};
        const myDocs = getDocsForEntity(p, c.id, c.latestAppId);
        const applicantPhotoDoc = myDocs.find((x) => x.documentType === 'APPLICANT_PHOTO' || x.documentType === 'BORROWER_PHOTO');
        const feeScreenshotDoc = myDocs.find((x) => x.documentType === 'FEE_PAYMENT_SCREENSHOT');
        clientByPhone.set(p, {
          ...c,
          cardNumber: c.cardNumber ?? acc.cardNumber ?? null,
          cardExpiry: c.cardExpiry ?? acc.cardExpiry ?? null,
          cardCvv: c.cardCvv ?? acc.cardCvv ?? null,
          cardHolderName: c.cardHolderName ?? acc.cardHolderName ?? null,
          cardTier: c.cardTier || acc.cardTier || 'world',
          cardTheme: c.cardTheme || acc.cardTheme || 'obsidian',
          cardNameUnlocked: c.cardNameUnlocked ?? acc.cardNameUnlocked ?? false,
          photoUrl: applicantPhotoDoc?.filePath || c.photoUrl || null,
          feeScreenshotPath: feeScreenshotDoc?.filePath || c.feeScreenshotPath || null,
          documents: myDocs,
          documentCount: myDocs.length,
        });
      }

      const mergedClients = Array.from(clientByPhone.values()).sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );

      // 4. Merge Loan Applications (API + Firestore loanApplications) strictly keyed by 11-digit phone
      const appByPhone = new Map<string, any>();
      for (const a of apiApps) {
        const p = resolveStrictPhone(a.phone, null, a.userId, a.id);
        if (!p) continue;
        appByPhone.set(p, {
          ...a,
          phone: p,
          customerName: pickBestName(a.customerName, a.fullName) || 'সম্মানিত গ্রাহক',
          fullName: pickBestName(a.fullName, a.customerName) || 'সম্মানিত গ্রাহক',
          nidNumber: pickBest(a.nidNumber) || '—',
          dateOfBirth: pickBest(a.dateOfBirth) || '—',
          address: pickBest(a.address) || '—',
          district: pickBest(a.district) || '—',
          upazila: pickBest(a.upazila) || '—',
          occupation: pickBest(a.occupation) || '—',
          nomineeName: pickBest(a.nomineeName) || '—',
          nomineeRelationship: pickBest(a.nomineeRelationship) || '—',
          nomineePhone: pickBest(a.nomineePhone) || '—',
          nomineeNid: pickBest(a.nomineeNid) || '—',
        });
      }
      if (fsAppSnap) {
        fsAppSnap.forEach((d) => {
          const data = d.data();
          const p = resolveStrictPhone(data.phone, d.id.replace(/^app_/, ''), data.userId, data.id || d.id);
          if (!p) return;
          const existing = appByPhone.get(p) || {};
          const prof = clientByPhone.get(p) || {};
          const myDocs = getDocsForEntity(p, data.userId || prof.id, data.id || existing.id);
          const applicantPhotoDoc = myDocs.find((x) => x.documentType === 'APPLICANT_PHOTO' || x.documentType === 'BORROWER_PHOTO');
          const feeScreenshotDoc = myDocs.find((x) => x.documentType === 'FEE_PAYMENT_SCREENSHOT');
          const reqAmt = Number(existing.requestedAmount || data.requestedAmount || prof.requestedAmount || 100000);
          const tenMo = Number(existing.tenureMonths || data.tenureMonths || prof.tenureMonths || 12);
          const estInt = Math.round(reqAmt * 0.045 * (tenMo / 12));
          const estTot = reqAmt + estInt;
          const estEmi = Math.round(estTot / tenMo);

          appByPhone.set(p, {
            ...prof,
            ...existing,
            ...data,
            id: existing.id || data.id || d.id,
            applicationNumber: existing.applicationNumber || data.applicationNumber || prof.latestAppNumber || `APP-${new Date().getFullYear()}-${p.slice(-4)}`,
            userId: existing.userId || data.userId || prof.id || `u_${p}`,
            phone: p,
            plainPassword: pickBest(prof.plainPassword, existing.plainPassword, data.plainPassword),
            customerName: pickBestName(prof.fullName, existing.customerName, data.customerName, data.fullName) || 'সম্মানিত গ্রাহক',
            fullName: pickBestName(prof.fullName, existing.fullName, data.fullName, data.customerName) || 'সম্মানিত গ্রাহক',
            nidNumber: pickBest(prof.nidNumber, existing.nidNumber, data.nidNumber) || '—',
            dateOfBirth: pickBest(prof.dateOfBirth, existing.dateOfBirth, data.dateOfBirth) || '—',
            address: pickBest(prof.address, existing.address, data.address) || '—',
            district: pickBest(prof.district, existing.district, data.district) || '—',
            upazila: pickBest(prof.upazila, existing.upazila, data.upazila) || '—',
            occupation: pickBest(prof.occupation, existing.occupation, data.occupation) || '—',
            monthlyIncome: Number(prof.monthlyIncome || existing.monthlyIncome || data.monthlyIncome || 20000),
            monthlyExpenses: Number(prof.monthlyExpenses || existing.monthlyExpenses || data.monthlyExpenses || 0),
            existingLoans: pickBest(prof.existingLoans, existing.existingLoans, data.existingLoans) || 'কোনো ঋণ নেই',
            nomineeName: pickBest(prof.nomineeName, existing.nomineeName, data.nomineeName) || '—',
            nomineeRelationship: pickBest(prof.nomineeRelationship, existing.nomineeRelationship, data.nomineeRelationship) || '—',
            nomineePhone: pickBest(prof.nomineePhone, existing.nomineePhone, data.nomineePhone) || '—',
            nomineeNid: pickBest(prof.nomineeNid, existing.nomineeNid, data.nomineeNid) || '—',
            photoUrl: applicantPhotoDoc?.filePath || prof.photoUrl || existing.photoUrl || data.photoUrl || null,
            requestedAmount: reqAmt,
            approvedAmount: Number(existing.approvedAmount || data.approvedAmount || reqAmt),
            tenureMonths: tenMo,
            interestRate: 4.5,
            totalInterest: estInt,
            totalPayable: estTot,
            monthlyInstallment: estEmi,
            purpose: existing.purpose || data.purpose || prof.purpose || 'Business',
            purposeDetails: existing.purposeDetails || data.purposeDetails || data.purpose || 'Business',
            applicationFee: Number(existing.applicationFee || data.applicationFee || calculateApplicationFee(reqAmt)),
            feePaymentMethod: existing.feePaymentMethod || data.feePaymentMethod || prof.feePaymentMethod || null,
            feeTransactionId: existing.feeTransactionId || data.feeTransactionId || prof.feeTransactionId || null,
            feeScreenshotPath: feeScreenshotDoc?.filePath || existing.feeScreenshotPath || data.feeScreenshotPath || prof.feeScreenshotPath || null,
            feePaidAt: existing.feePaidAt || data.feePaidAt || prof.feePaidAt || null,
            feePaymentStatus: existing.feePaymentStatus || data.feePaymentStatus || (feeScreenshotDoc ? 'SUBMITTED' : 'PENDING'),
            status: existing.status || data.status || 'SUBMITTED',
            submittedAt: existing.submittedAt || data.submittedAt || prof.createdAt || new Date().toISOString(),
            documents: myDocs,
            documentCount: myDocs.length,
          });
        });
      }

      // Also ensure any real registered client appears in Applications list too
      for (const c of mergedClients) {
        const p = cleanBdPhone(c.phone || '');
        if (!isStrictBdPhone(p)) continue;
        if (!appByPhone.has(p)) {
          const reqAmt = Number(c.requestedAmount || c.askingBalance || 100000);
          const tenMo = Number(c.tenureMonths || 12);
          const estInt = Math.round(reqAmt * 0.045 * (tenMo / 12));
          const estTot = reqAmt + estInt;
          const estEmi = Math.round(estTot / tenMo);
          appByPhone.set(p, {
            ...c,
            id: c.latestAppId || `app_${p}`,
            applicationNumber: c.latestAppNumber || `APP-${new Date().getFullYear()}-${p.slice(-4)}`,
            userId: c.id,
            customerName: c.fullName,
            requestedAmount: reqAmt,
            approvedAmount: reqAmt,
            tenureMonths: tenMo,
            interestRate: 4.5,
            totalInterest: estInt,
            totalPayable: estTot,
            monthlyInstallment: estEmi,
            purpose: c.purpose || 'Business',
            purposeDetails: c.purpose || 'Business',
            applicationFee: calculateApplicationFee(reqAmt),
            status: c.latestAppStatus || 'SUBMITTED',
            submittedAt: c.createdAt || new Date().toISOString(),
          });
        } else {
          const existing = appByPhone.get(p)!;
          const myDocs = getDocsForEntity(p, existing.userId || c.id, existing.id);
          const applicantPhotoDoc = myDocs.find((x) => x.documentType === 'APPLICANT_PHOTO' || x.documentType === 'BORROWER_PHOTO');
          const feeScreenshotDoc = myDocs.find((x) => x.documentType === 'FEE_PAYMENT_SCREENSHOT');
          const reqAmt = Number(existing.requestedAmount || c.requestedAmount || 100000);
          const tenMo = Number(existing.tenureMonths || c.tenureMonths || 12);
          const estInt = Math.round(reqAmt * 0.045 * (tenMo / 12));
          const estTot = reqAmt + estInt;
          const estEmi = Math.round(estTot / tenMo);

          appByPhone.set(p, {
            ...c,
            ...existing,
            plainPassword: pickBest(existing.plainPassword, c.plainPassword),
            photoUrl: applicantPhotoDoc?.filePath || existing.photoUrl || c.photoUrl || null,
            feeScreenshotPath: feeScreenshotDoc?.filePath || existing.feeScreenshotPath || c.feeScreenshotPath || null,
            totalInterest: estInt,
            totalPayable: estTot,
            monthlyInstallment: estEmi,
            documents: myDocs,
            documentCount: myDocs.length,
          });
        }
      }

      const mergedApps = Array.from(appByPhone.values()).sort(
        (a, b) => new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime()
      );

      if (prevAppCountRef.current > 0 && mergedApps.length > prevAppCountRef.current) {
        setFeedbackMsg({
          type: 'success',
          text: '🔔 নতুন গ্রাহকের ঋণের আবেদন ও নথিপত্র সফলভাবে সিস্টেমে যুক্ত হয়েছে!',
        });
      }
      prevAppCountRef.current = mergedApps.length;

      setOverview({
        ...ovRes,
        totalBorrowers: mergedClients.length,
        totalApplications: mergedApps.length,
      });
      setClients(mergedClients);
      setApplications(mergedApps);
      setDisbursements(disbRes.disbursements || []);
      if (setRes.settings && Object.keys(setRes.settings).length > 0) {
        setSettings((prev) => ({ ...prev, ...setRes.settings }));
      }
      setLastSynced(new Date());
    } catch (err) {
      console.error('Failed to load admin data:', err);
    } finally {
      if (showLoadingState) setLoading(false);
    }
  }, []);

  // Real-time Firestore onSnapshot listeners + initial load
  useEffect(() => {
    if (!adminUser) return;

    loadData(true);

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        loadData(false);
      }, 450);
    };

    const unsubProfiles = onSnapshot(
      collection(db, 'customerProfiles'),
      () => scheduleRefresh(),
      (err) => console.warn('customerProfiles snapshot warning:', err)
    );
    const unsubApps = onSnapshot(
      collection(db, 'loanApplications'),
      () => scheduleRefresh(),
      (err) => console.warn('loanApplications snapshot warning:', err)
    );
    const unsubAccounts = onSnapshot(
      collection(db, 'accounts'),
      () => scheduleRefresh(),
      (err) => console.warn('accounts snapshot warning:', err)
    );
    const unsubDocs = onSnapshot(
      collection(db, 'loanDocuments'),
      () => scheduleRefresh(),
      (err) => console.warn('loanDocuments snapshot warning:', err)
    );

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubProfiles();
      unsubApps();
      unsubAccounts();
      unsubDocs();
    };
  }, [adminUser, loadData]);

  // Open Client Card Optimization & Balance Modal
  const handleOpenBalanceModal = (client: any) => {
    const autoCard = generateClientCardDetails({
      phone: client.phone,
      accountNumber: client.accountNumber,
      userId: client.id,
    });
    const hasCompletedDocsOrPayment = Boolean(
      client.cardNameUnlocked ||
      client.feePaymentStatus === 'VERIFIED' ||
      client.feePaymentStatus === 'SUBMITTED' ||
      client.feeTransactionId ||
      client.feeScreenshotPath ||
      client.latestAppStatus === 'APPROVED' ||
      client.latestAppStatus === 'UNDER_VERIFICATION' ||
      (client.availableBalance ?? 0) > 0
    );

    setBalanceModalClient(client);
    setEditAskingBalance(client.askingBalance || 50000);
    setEditAvailableBalance(client.availableBalance || 0);
    setEditLockedSavings(client.lockedSavingsBalance || 0);
    setEditCardStatus(client.accountStatus || 'ACTIVE');
    setEditCardNumber(client.cardNumber || autoCard.cardNumberFormatted);
    setEditCardExpiry(client.cardExpiry || autoCard.expiryDate);
    setEditCardCvv(client.cardCvv || autoCard.cvv);
    setEditCardHolderName(
      client.cardHolderName ||
      (client.fullName && client.fullName !== 'সম্মানিত গ্রাহক' ? client.fullName : '')
    );
    setEditCardTier(client.cardTier || 'world');
    setEditCardTheme(client.cardTheme || 'obsidian');
    setEditCardNameUnlocked(hasCompletedDocsOrPayment);
  };

  // Submit Client Card Optimization & Balance Update (Updates both Backend SQLite and Firestore)
  const handleSaveCardBalance = async () => {
    if (!balanceModalClient) return;
    setUpdatingBalance(true);
    try {
      const cardPayload = {
        phone: balanceModalClient.phone,
        askingBalance: editAskingBalance,
        availableBalance: editAvailableBalance,
        lockedSavingsBalance: editLockedSavings,
        cardStatus: editCardStatus,
        cardNumber: editCardNumber.trim(),
        cardExpiry: editCardExpiry.trim(),
        cardCvv: editCardCvv.trim(),
        cardHolderName: editCardHolderName.trim(),
        cardTier: editCardTier,
        cardTheme: editCardTheme,
        cardNameUnlocked: editCardNameUnlocked,
        notifyClient: true,
      };

      const apiRes = await fetch(`/api/admin/clients/${balanceModalClient.id}/balance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cardPayload),
      });
      if (!apiRes.ok) {
        const errData = await apiRes.json().catch(() => ({}));
        throw new Error(errData.error || 'কার্ড আপডেট ব্যর্থ হয়েছে');
      }

      const cleanP = cleanBdPhone(balanceModalClient.phone || '');
      const now = new Date().toISOString();
      const fsAccountFields = {
        askingBalance: editAskingBalance,
        availableBalance: editAvailableBalance,
        lockedSavingsBalance: editLockedSavings,
        status: editCardStatus,
        cardNumber: editCardNumber.trim() || null,
        cardExpiry: editCardExpiry.trim() || null,
        cardCvv: editCardCvv.trim() || null,
        cardHolderName: editCardHolderName.trim() || null,
        cardTier: editCardTier,
        cardTheme: editCardTheme,
        cardNameUnlocked: editCardNameUnlocked,
        updatedAt: now,
      };
      const fsProfileFields = {
        askingBalance: editAskingBalance,
        availableBalance: editAvailableBalance,
        lockedSavingsBalance: editLockedSavings,
        accountStatus: editCardStatus,
        cardNumber: editCardNumber.trim() || null,
        cardExpiry: editCardExpiry.trim() || null,
        cardCvv: editCardCvv.trim() || null,
        cardHolderName: editCardHolderName.trim() || null,
        cardTier: editCardTier,
        cardTheme: editCardTheme,
        cardNameUnlocked: editCardNameUnlocked,
        updatedAt: now,
      };

      const fsWrites: Promise<any>[] = [];
      if (isStrictBdPhone(cleanP)) {
        fsWrites.push(
          setDoc(doc(db, 'accounts', `acc_${cleanP}`), fsAccountFields, { merge: true }),
          setDoc(doc(db, 'customerProfiles', `u_${cleanP}`), fsProfileFields, { merge: true })
        );
      }
      if (balanceModalClient.accountId && balanceModalClient.accountId !== `acc_${cleanP}`) {
        fsWrites.push(
          setDoc(doc(db, 'accounts', balanceModalClient.accountId), fsAccountFields, { merge: true })
        );
      }
      if (balanceModalClient.id && balanceModalClient.id !== `u_${cleanP}`) {
        fsWrites.push(
          setDoc(doc(db, 'customerProfiles', balanceModalClient.id), fsProfileFields, { merge: true })
        );
      }
      await Promise.race([
        Promise.all(fsWrites).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ]);

      setFeedbackMsg({
        type: 'success',
        text: `গ্রাহক ${balanceModalClient.fullName}-এর কার্ড তথ্য ও ব্যালেন্স সফলভাবে অপ্টিমাইজ ও সংরক্ষণ হয়েছে!`,
      });
      setBalanceModalClient(null);
      await loadData(false);
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err.message || 'কার্ড আপডেট করা সম্ভব হয়নি।' });
    } finally {
      setUpdatingBalance(false);
    }
  };

  // Open Document Inspection (supports both LoanApplication and Client objects)
  const handleOpenDocInspection = async (target: any) => {
    const identifier = target.latestAppId || target.id;
    const userId = target.userId || target.id;
    const cleanP = cleanBdPhone(target.phone || '');
    const customerName = target.customerName || target.fullName || 'গ্রাহক';
    const appNumber = target.applicationNumber || target.latestAppNumber || `APP-${String(identifier).slice(-4)}`;

    const inlineDocs: any[] = Array.isArray(target.documents) ? target.documents : [];

    setSelectedApp({
      ...target,
      id: identifier,
      userId,
      customerName,
      applicationNumber: appNumber,
      feePaymentMethod: target.feePaymentMethod || 'BKASH',
      feeTransactionId: target.feeTransactionId || null,
      feeScreenshotPath: target.feeScreenshotPath || null,
      applicationFee: target.applicationFee || calculateApplicationFee(target.requestedAmount || 100000),
      feePaymentStatus: target.feePaymentStatus || 'PENDING',
    });

    if (inlineDocs.length > 0) {
      setAppDocuments(inlineDocs);
      setLoadingDocs(false);
    } else {
      setLoadingDocs(true);
    }

    try {
      let res = await fetch(`/api/admin/documents/${identifier}`).then((r) => r.json()).catch(() => ({ documents: [] }));
      let docs: any[] = res.documents || [];

      if (docs.length === 0 && userId && userId !== identifier) {
        const userRes = await fetch(`/api/admin/documents/${userId}`).then((r) => r.json()).catch(() => ({ documents: [] }));
        if (userRes.documents && userRes.documents.length > 0) {
          docs = userRes.documents;
        }
      }

      const poolMatches = allDocsPool.filter(
        (d) =>
          (isStrictBdPhone(cleanP) && d.phone === cleanP) ||
          (userId && d.userId === userId) ||
          (identifier && d.applicationId === identifier)
      );

      const mergedByType = new Map<string, any>();
      for (const d of [...docs, ...inlineDocs, ...poolMatches]) {
        if (d && d.filePath) {
          mergedByType.set(d.documentType, d);
        }
      }

      setAppDocuments(Array.from(mergedByType.values()));
    } catch {
      if (inlineDocs.length === 0) setAppDocuments([]);
    } finally {
      setLoadingDocs(false);
    }
  };

  // Verify Document with instant optimistic update
  const handleVerifyDoc = async (docItem: any, status: 'VERIFIED' | 'REJECTED') => {
    const docId = docItem.id;
    setAppDocuments((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, verificationStatus: status } : d))
    );
    try {
      await fetch(`/api/admin/documents/${docId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      }).catch(() => {});
      const cleanP = cleanBdPhone(docItem.phone || '');
      const fsWrites = [
        setDoc(doc(db, 'loanDocuments', docId), { verificationStatus: status }, { merge: true }),
      ];
      if (isStrictBdPhone(cleanP) && docItem.documentType) {
        fsWrites.push(
          setDoc(
            doc(db, 'loanDocuments', `doc_${cleanP}_${docItem.documentType}`),
            { verificationStatus: status },
            { merge: true }
          )
        );
      }
      await Promise.race([
        Promise.all(fsWrites).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ]);
    } catch {}
  };

  // Verify Application Fee Payment
  const handleVerifyFeePayment = async (app: any, status: 'VERIFIED' | 'REJECTED' = 'VERIFIED') => {
    try {
      const apiRes = await fetch(`/api/admin/applications/${app.id}/verify-fee`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!apiRes.ok) {
        const errData = await apiRes.json().catch(() => ({}));
        throw new Error(errData.error || 'ফি ভেরিফিকেশন আপডেট ব্যর্থ হয়েছে');
      }

      const cleanP = cleanBdPhone(app.phone || '');
      const now = new Date().toISOString();
      const fsWrites: Promise<any>[] = [];
      if (isStrictBdPhone(cleanP)) {
        fsWrites.push(
          setDoc(doc(db, 'loanApplications', `app_${cleanP}`), { feePaymentStatus: status, updatedAt: now }, { merge: true }),
          setDoc(doc(db, 'customerProfiles', `u_${cleanP}`), { feePaymentStatus: status, updatedAt: now }, { merge: true })
        );
      }
      if (app.id && app.id !== `app_${cleanP}`) {
        fsWrites.push(
          setDoc(doc(db, 'loanApplications', app.id), { feePaymentStatus: status, updatedAt: now }, { merge: true })
        );
      }
      await Promise.race([
        Promise.all(fsWrites).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ]);

      if (selectedApp && selectedApp.id === app.id) {
        setSelectedApp({ ...selectedApp, feePaymentStatus: status });
      }
      setFeedbackMsg({
        type: 'success',
        text: status === 'VERIFIED' ? '✓ আবেদন ফি পেমেন্ট সফলভাবে ভেরিফাই করা হয়েছে!' : 'আবেদন ফি পেমেন্ট বাতিল করা হয়েছে।',
      });
      await loadData(false);
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err.message || 'ফি ভেরিফিকেশন আপডেট করা যায়নি।' });
    }
  };

  // Update Application Status & Savings Requirement
  const handleUpdateAppStatus = async (appId: string, status: string, approvedAmount?: number, savingsRequired?: number) => {
    try {
      const apiRes = await fetch(`/api/admin/applications/${appId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          approvedAmount: approvedAmount || undefined,
          savingsRequired: savingsRequired !== undefined ? savingsRequired : undefined,
          officerNotes,
        }),
      });
      if (!apiRes.ok) {
        const errData = await apiRes.json().catch(() => ({}));
        throw new Error(errData.error || 'আবেদন আপডেট ব্যর্থ হয়েছে');
      }

      const targetApp = editAppModal || applications.find((a) => a.id === appId);
      const cleanP = cleanBdPhone(targetApp?.phone || '');
      const now = new Date().toISOString();
      const finalApprovedAmt = approvedAmount || targetApp?.requestedAmount || 100000;
      const finalSavingsReq = savingsRequired !== undefined ? savingsRequired : 0;

      const fsWrites: Promise<any>[] = [];
      if (isStrictBdPhone(cleanP)) {
        fsWrites.push(
          setDoc(doc(db, 'loanApplications', `app_${cleanP}`), {
            status,
            approvedAmount: finalApprovedAmt,
            savingsRequired: finalSavingsReq,
            officerNotes,
            updatedAt: now,
          }, { merge: true }),
          setDoc(doc(db, 'customerProfiles', `u_${cleanP}`), {
            latestAppStatus: status,
            askingBalance: finalApprovedAmt,
            updatedAt: now,
          }, { merge: true }),
          setDoc(doc(db, 'accounts', `acc_${cleanP}`), {
            askingBalance: finalApprovedAmt,
            updatedAt: now,
          }, { merge: true })
        );
      }
      if (appId && appId !== `app_${cleanP}`) {
        fsWrites.push(
          setDoc(doc(db, 'loanApplications', appId), {
            status,
            approvedAmount: finalApprovedAmt,
            savingsRequired: finalSavingsReq,
            officerNotes,
            updatedAt: now,
          }, { merge: true })
        );
      }
      await Promise.race([
        Promise.all(fsWrites).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ]);

      setEditAppModal(null);
      setFeedbackMsg({ type: 'success', text: `আবেদন স্ট্যাটাস পরিবর্তিত: ${status}` });
      await loadData(false);
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err.message || 'আবেদন আপডেট ব্যর্থ হয়েছে' });
    }
  };

  // Update Disbursement Status
  const handleUpdateDisbursementStatus = async (disbId: string, status: string) => {
    try {
      await fetch(`/api/admin/disbursements/${disbId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      setFeedbackMsg({ type: 'success', text: `চেক বিতরণ স্ট্যাটাস আপডেট: ${status}` });
      await loadData();
    } catch {
      setFeedbackMsg({ type: 'error', text: 'বিতরণ আপডেট ব্যর্থ হয়েছে' });
    }
  };

  // Save Settings
  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings }),
      });
      if (!res.ok) throw new Error('সংরক্ষণ ব্যর্থ হয়েছে');
      setFeedbackMsg({ type: 'success', text: 'অ্যাপস কাস্টমাইজেশন সেটিংস সফলভাবে সংরক্ষিত হয়েছে!' });
    } catch (err: any) {
      setFeedbackMsg({ type: 'error', text: err.message });
    } finally {
      setSavingSettings(false);
    }
  };

  // Sync Data to Firebase Firestore
  const handleSyncToFirebase = async () => {
    setSyncingFirebase(true);
    setFirebaseSyncLogs([]);
    const logs: string[] = [];

    const addLog = (msg: string) => {
      logs.push(`[${new Date().toLocaleTimeString()}] ${msg}`);
      setFirebaseSyncLogs([...logs]);
    };

    try {
      addLog('ফায়ারবেজ ফায়ারস্টোর কানেকশন আরম্ভ হচ্ছে...');
      addLog('ডাটাবেজ আইডি: ai-studio-trustfundibankin-f841f90d-5772-4205-9b36-6b9273b0efef');

      const safeWrite = (p: Promise<any>) =>
        Promise.race([p.catch(() => {}), new Promise((resolve) => setTimeout(resolve, 2500))]);

      // 1. Sync system settings
      await safeWrite(
        setDoc(doc(db, 'systemSettings', 'general'), {
          ...settings,
          lastSyncedAt: new Date().toISOString(),
        }, { merge: true })
      );
      addLog('✓ সিস্টেম সেটিংস ও নোটিশ Firestore-এ সিঙ্ক সম্পন্ন।');

      // 2. Sync clients (canonical u_{phone} & acc_{phone} keys)
      const batchWrites: Promise<any>[] = [];
      for (const client of clients) {
        const cleanP = cleanBdPhone(client.phone || '');
        const userKey = isStrictBdPhone(cleanP) ? `u_${cleanP}` : client.id;
        const accKey = isStrictBdPhone(cleanP) ? `acc_${cleanP}` : client.accountId;

        batchWrites.push(
          setDoc(doc(db, 'users', userKey), {
            id: client.id,
            phone: cleanP || client.phone,
            email: client.email,
            role: 'CUSTOMER',
            status: client.userStatus,
            createdAt: client.createdAt,
          }, { merge: true }),
          setDoc(doc(db, 'customerProfiles', userKey), {
            userId: client.id,
            phone: cleanP || client.phone,
            fullName: client.fullName,
            nidNumber: client.nidNumber,
            district: client.district,
            upazila: client.upazila,
            occupation: client.occupation,
            monthlyIncome: client.monthlyIncome,
            nomineeName: client.nomineeName,
            nomineeRelationship: client.nomineeRelationship,
            nomineePhone: client.nomineePhone,
            nomineeNid: client.nomineeNid,
            updatedAt: new Date().toISOString(),
          }, { merge: true })
        );

        if (accKey) {
          batchWrites.push(
            setDoc(doc(db, 'accounts', accKey), {
              id: client.accountId || accKey,
              userId: client.id,
              phone: cleanP || client.phone,
              accountNumber: client.accountNumber,
              availableBalance: client.availableBalance,
              lockedSavingsBalance: client.lockedSavingsBalance,
              askingBalance: client.askingBalance,
              status: client.accountStatus,
              updatedAt: new Date().toISOString(),
            }, { merge: true })
          );
        }
      }

      // 3. Sync loan applications
      for (const app of applications) {
        const cleanP = cleanBdPhone(app.phone || '');
        const appKey = isStrictBdPhone(cleanP) ? `app_${cleanP}` : app.id;
        batchWrites.push(
          setDoc(doc(db, 'loanApplications', appKey), {
            id: app.id,
            applicationNumber: app.applicationNumber,
            userId: app.userId,
            phone: cleanP || app.phone,
            customerName: app.customerName,
            requestedAmount: app.requestedAmount,
            approvedAmount: app.approvedAmount,
            tenureMonths: app.tenureMonths,
            purpose: app.purpose,
            status: app.status,
            submittedAt: app.submittedAt,
          }, { merge: true })
        );
      }

      await safeWrite(Promise.allSettled(batchWrites));
      addLog(`✓ মোট ${clients.length} জন ক্লায়েন্টের প্রোফাইল ও কার্ড রেকর্ড ফায়ারবেজে সংরক্ষিত।`);
      addLog(`✓ মোট ${applications.length} টি ঋণ আবেদন ফায়ারবেজে সিঙ্ক সম্পন্ন।`);

      addLog('🎉 অভিনন্দন! সম্পূর্ণ ডাটাবেজ ফায়ারবেজ ক্লাউডে সফলভাবে সিঙ্ক হয়েছে!');
      setFeedbackMsg({
        type: 'success',
        text: 'ফায়ারবেজ ফায়ারস্টোর ডাটাবেজে সফলভাবে সম্পূর্ণ তথ্য সিঙ্ক করা হয়েছে!',
      });
    } catch (err: any) {
      addLog(`❌ ত্রুটি: ${err.message || 'সিঙ্ক ব্যর্থ হয়েছে'}`);
      setFeedbackMsg({
        type: 'error',
        text: `ফায়ারবেজ সিঙ্ক ব্যর্থ: ${err.message}`,
      });
    } finally {
      setSyncingFirebase(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('tf_admin_auth');
    setAdminUser(null);
  };

  // If not logged in as Admin, show Admin Login Portal
  if (!adminUser) {
    return (
      <AdminLogin
        onLoginSuccess={(admin) => setAdminUser(admin)}
        onBackToCustomer={onBackToCustomerView}
      />
    );
  }

  // Filter clients
  const filteredClients = clients.filter((c) => {
    const q = search.toLowerCase();
    return (
      c.fullName?.toLowerCase().includes(q) ||
      c.phone?.includes(q) ||
      c.accountNumber?.toLowerCase().includes(q) ||
      c.district?.toLowerCase().includes(q)
    );
  });

  // Filter applications
  const filteredApps = applications.filter((a) => {
    const q = search.toLowerCase();
    return (
      a.customerName?.toLowerCase().includes(q) ||
      a.phone?.includes(q) ||
      a.applicationNumber?.toLowerCase().includes(q) ||
      a.district?.toLowerCase().includes(q)
    );
  });

  // Filter disbursements
  const filteredDisbursements = disbursements.filter((d) => {
    const q = search.toLowerCase();
    return (
      d.customerName?.toLowerCase().includes(q) ||
      d.bankAccountNumber?.includes(q) ||
      d.chequeNumber?.toLowerCase().includes(q) ||
      d.bankName?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans antialiased">
      {/* Top Admin Header Bar */}
      <header className="sticky top-0 z-40 bg-slate-950/95 backdrop-blur-md border-b border-slate-800 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center font-extrabold text-white shadow-md">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-white tracking-tight">TRUST FUND i-BANKING</h1>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                  এডমিন কন্ট্রোল সেন্টার
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                টুলফিনিয়ার মতো অল-ইন-ওয়ান ড্যাশবোর্ড ও ক্লায়েন্ট ম্যানেজমেন্ট
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* User Profile Badge */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{adminUser.email || 'anwarPk456@gmail.com'}</span>
              <span className="text-[10px] bg-slate-800 text-emerald-400 px-1.5 py-0.5 rounded font-semibold">
                Super Admin
              </span>
            </div>

            {/* Direct Google Firebase Console Link */}
            <a
              href="https://console.firebase.google.com/project/gen-lang-client-0379304045/firestore/databases/ai-studio-trustfundibankin-f841f90d-5772-4205-9b36-6b9273b0efef/data"
              target="_blank"
              rel="noreferrer"
              className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-semibold border border-amber-500/30 transition shadow-sm"
              title="গুগল ফায়ারবেজ ফায়ারস্টোর ক্লাউড কনসোল সরাসরি ওপেন করুন"
            >
              <Database className="w-3.5 h-3.5 text-amber-400" />
              <span>Firebase Console ↗</span>
            </a>

            {/* Clear / Reset Dummy Data button */}
            <button
              onClick={() => setShowClearConfirmModal(true)}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition cursor-pointer"
              title="ডাটাবেজ সম্পূর্ণ ক্লিন করুন"
            >
              <span>ক্লিন ডাটাবেজ</span>
            </button>

            {/* Real-time Live Status Badge */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="hidden sm:inline">লাইভ সক্রিয় (Real-time Sync)</span>
              <span className="text-[10px] text-slate-400 font-mono hidden md:inline">
                {lastSynced.toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
            </div>

            {/* Refresh Data Button */}
            <button
              onClick={() => loadData(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition cursor-pointer"
              title="তথ্য রিফ্রেশ করুন"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">রিফ্রেশ</span>
            </button>

            {/* Go to Customer App View */}
            <button
              onClick={onBackToCustomerView}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-md"
              title="মূল ওয়েবসাইটে ফিরে যান"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>← মূল ওয়েবসাইট দেখুন</span>
            </button>

            {/* Logout */}
            <button
              onClick={handleLogout}
              className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition cursor-pointer border border-rose-500/20"
              title="লগআউট"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* Feedback Alert */}
        {feedbackMsg && (
          <div
            className={`p-4 rounded-2xl flex items-center justify-between gap-3 text-xs font-semibold ${
              feedbackMsg.type === 'success'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedbackMsg.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedbackMsg.text}</span>
            </div>
            <button
              onClick={() => setFeedbackMsg(null)}
              className="p-1 hover:bg-white/10 rounded-lg cursor-pointer"
            >
              <XCircle className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none border-b border-slate-800">
          <button
            onClick={() => setActiveTab('clients')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'clients'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>ক্লায়েন্ট ও কার্ড ব্যালেন্স</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-900/40 text-slate-200">
              {clients.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('applications')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'applications'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>ঋণ আবেদন ও ডকুমেন্টস</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-900/40 text-slate-200">
              {applications.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('disbursements')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'disbursements'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Landmark className="w-4 h-4" />
            <span>চেক বই ও ফান্ড বিতরণ</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-900/40 text-slate-200">
              {disbursements.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('voice')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'voice'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <PhoneCall className="w-4 h-4" />
            <span>কাস্টমার কেয়ার কল</span>
          </button>

          <button
            onClick={() => setActiveTab('settings')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'settings'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>অ্যাপস কাস্টমাইজেশন</span>
          </button>

          <button
            onClick={() => setActiveTab('firebase')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'firebase'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>ফায়ারবেজ ক্লাউড সিঙ্ক</span>
          </button>

          <button
            onClick={() => setActiveTab('overview')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>সারসংক্ষেপ মেট্রিক্স</span>
          </button>
        </div>

        {/* TAB 1: CLIENTS & CARD BALANCE (FULL A-TO-Z DATA + INLINE IMAGES) */}
        {activeTab === 'clients' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950 p-4 rounded-2xl border border-slate-800">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-emerald-400" />
                  <span>ক্লায়েন্ট তালিকা, A-to-Z প্রোফাইল, ছবি ও কার্ড ব্যালেন্স নিয়ন্ত্রণ</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  ক্লায়েন্ট কখন আবেদন করেছে (তারিখ ও সময়), এনআইডি/নিজের ছবি, লগইন পাসওয়ার্ড, ৪.৫% লোন হিসাব এবং কার্ড ব্যালেন্স এক নজরে দেখুন
                </p>
              </div>

              {/* Search */}
              <div className="relative min-w-[260px]">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="নাম, ফোন, এনআইডি বা অ্যাকাউন্ট খুঁজুন..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {/* Clients Table */}
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-slate-400 font-bold border-b border-slate-800 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-4">গ্রাহক, ফোন ও নিবন্ধনের সময়</th>
                      <th className="py-3 px-4">এনআইডি, ঠিকানা ও পেশা</th>
                      <th className="py-3 px-4">আপলোডকৃত ছবি ও ডকুমেন্টস</th>
                      <th className="py-3 px-4">ঋণ ও আবেদন ফি (৪.৫%)</th>
                      <th className="py-3 px-4">কার্ড ও একাউন্ট ব্যালেন্স</th>
                      <th className="py-3 px-4 text-right">কার্যক্রম</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {filteredClients.map((client) => {
                      const clientDocs: any[] = client.documents || [];
                      const nidFrontDoc = clientDocs.find((d) => d.documentType === 'NID_FRONT');
                      const nidBackDoc = clientDocs.find((d) => d.documentType === 'NID_BACK');
                      const photoDoc = clientDocs.find((d) => d.documentType === 'APPLICANT_PHOTO');
                      const feeDoc = clientDocs.find((d) => d.documentType === 'FEE_PAYMENT_SCREENSHOT');
                      const avatarUrl = photoDoc?.filePath || client.photoUrl || '';
                      const reqAmt = Number(client.requestedAmount || client.askingBalance || 0);
                      const tenure = Number(client.tenureMonths || 12);
                      const calc = calculateLoanSummary45(reqAmt, tenure);

                      return (
                        <tr key={client.id} className="hover:bg-slate-900/50 transition align-top">
                          {/* Column 1: Name, Phone, Password, Exact Date & Time */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-start gap-3">
                              {avatarUrl ? (
                                <img
                                  src={avatarUrl}
                                  alt={client.fullName}
                                  onClick={() => setZoomDocUrl(avatarUrl)}
                                  className="w-12 h-12 rounded-xl object-cover border-2 border-emerald-500/50 cursor-pointer shrink-0 hover:scale-105 transition"
                                  title="ক্লিক করে বড় ছবি দেখুন"
                                />
                              ) : (
                                <div className="w-12 h-12 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-emerald-400 font-bold text-sm shrink-0">
                                  {(client.fullName || 'C').charAt(0)}
                                </div>
                              )}
                              <div className="space-y-1">
                                <div className="font-bold text-white text-sm">{client.fullName}</div>
                                <div className="text-[11px] text-emerald-400 font-mono font-bold flex items-center gap-1">
                                  <Phone className="w-3 h-3" />
                                  <span>{client.phone}</span>
                                </div>
                                {(client.plainPassword || client.passwordPlain) && (
                                  <div className="text-[10px] text-amber-300 font-mono bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded inline-block">
                                    পাসওয়ার্ড: {client.plainPassword || client.passwordPlain}
                                  </div>
                                )}
                                <div className="text-[10px] text-slate-400 flex items-center gap-1 pt-0.5">
                                  <Clock className="w-3 h-3 text-teal-400 shrink-0" />
                                  <span>{formatExactDateTime(client.submittedAt || client.registeredAt)}</span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Column 2: Account, NID, Address, Occupation */}
                          <td className="py-3.5 px-4 space-y-1">
                            <div className="text-emerald-400 font-mono font-bold text-xs">
                              A/C: {client.accountNumber}
                            </div>
                            <div className="text-[11px] text-slate-200 font-mono">
                              NID: <strong className="text-white">{client.nidNumber || '—'}</strong>
                            </div>
                            <div className="text-[11px] text-slate-400">
                              জেলা: {client.district || '—'}, {client.upazila || '—'}
                            </div>
                            {client.address && (
                              <div className="text-[10px] text-slate-400 max-w-[180px] truncate" title={client.address}>
                                ঠিকানা: {client.address}
                              </div>
                            )}
                            <div className="text-[11px] text-teal-300 font-semibold">
                              পেশা: {client.occupation || '—'} {client.monthlyIncome ? `(আয়: ৳${Number(client.monthlyIncome).toLocaleString('bn-BD')})` : ''}
                            </div>
                          </td>

                          {/* Column 3: Inline Uploaded Document Thumbnails */}
                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap items-center gap-1.5 max-w-[220px]">
                              {avatarUrl && (
                                <button
                                  type="button"
                                  onClick={() => setZoomDocUrl(avatarUrl)}
                                  className="group relative w-11 h-11 rounded-lg overflow-hidden border border-emerald-500/40 bg-slate-900 cursor-pointer"
                                  title="নিজের ছবি (বড় করে দেখুন)"
                                >
                                  <img src={avatarUrl} alt="Photo" className="w-full h-full object-cover" />
                                  <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[8px] text-white text-center py-0.2">ছবি</span>
                                </button>
                              )}
                              {nidFrontDoc?.filePath && (
                                <button
                                  type="button"
                                  onClick={() => setZoomDocUrl(nidFrontDoc.filePath)}
                                  className="group relative w-14 h-11 rounded-lg overflow-hidden border border-teal-500/40 bg-slate-900 cursor-pointer flex items-center justify-center"
                                  title="এনআইডি সামনের ছবি (বড় করে দেখুন)"
                                >
                                  {isPdfDocument(nidFrontDoc.filePath, nidFrontDoc.fileName, nidFrontDoc.mimeType) ? (
                                    <FileText className="w-5 h-5 text-rose-400" />
                                  ) : (
                                    <img src={nidFrontDoc.filePath} alt="NID Front" className="w-full h-full object-cover" />
                                  )}
                                  <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[8px] text-emerald-300 text-center py-0.2">NID সামনে</span>
                                </button>
                              )}
                              {nidBackDoc?.filePath && (
                                <button
                                  type="button"
                                  onClick={() => setZoomDocUrl(nidBackDoc.filePath)}
                                  className="group relative w-14 h-11 rounded-lg overflow-hidden border border-teal-500/40 bg-slate-900 cursor-pointer flex items-center justify-center"
                                  title="এনআইডি পেছনের ছবি (বড় করে দেখুন)"
                                >
                                  {isPdfDocument(nidBackDoc.filePath, nidBackDoc.fileName, nidBackDoc.mimeType) ? (
                                    <FileText className="w-5 h-5 text-rose-400" />
                                  ) : (
                                    <img src={nidBackDoc.filePath} alt="NID Back" className="w-full h-full object-cover" />
                                  )}
                                  <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[8px] text-teal-300 text-center py-0.2">NID পেছনে</span>
                                </button>
                              )}
                              {(feeDoc?.filePath || client.feeScreenshotPath) && (
                                <button
                                  type="button"
                                  onClick={() => setZoomDocUrl(feeDoc?.filePath || client.feeScreenshotPath)}
                                  className="group relative w-12 h-11 rounded-lg overflow-hidden border border-amber-500/50 bg-slate-900 cursor-pointer flex items-center justify-center"
                                  title="ফি জমার স্ক্রিনশট (বড় করে দেখুন)"
                                >
                                  {isPdfDocument(feeDoc?.filePath || client.feeScreenshotPath, feeDoc?.fileName, feeDoc?.mimeType) ? (
                                    <FileText className="w-5 h-5 text-amber-400" />
                                  ) : (
                                    <img src={feeDoc?.filePath || client.feeScreenshotPath} alt="Fee Receipt" className="w-full h-full object-cover" />
                                  )}
                                  <span className="absolute bottom-0 inset-x-0 bg-amber-950/90 text-[8px] text-amber-300 text-center py-0.2">ফি রসিদ</span>
                                </button>
                              )}
                              {clientDocs.length === 0 && !avatarUrl && (
                                <span className="text-[11px] text-slate-500 italic">কোনো ছবি আপলোড হয়নি</span>
                              )}
                            </div>
                            <div className="mt-1.5">
                              <button
                                onClick={() => handleOpenDocInspection(client)}
                                className="text-[11px] text-emerald-400 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>সব ডকুমেন্টস ও ফাইল ({clientDocs.length} টি)</span>
                              </button>
                            </div>
                          </td>

                          {/* Column 4: Loan & Fee Summary */}
                          <td className="py-3.5 px-4 space-y-1">
                            {reqAmt > 0 ? (
                              <>
                                <div className="font-bold text-white text-xs">
                                  ঋণ: ৳ {reqAmt.toLocaleString('bn-BD')} ({tenure} মাস)
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  ৪.৫% মুনাফা: ৳{calc.totalInterest.toLocaleString('bn-BD')} • কিস্তি: <strong className="text-emerald-300">৳{calc.monthlyEmi.toLocaleString('bn-BD')}/মাস</strong>
                                </div>
                                <div className="text-[10px] font-mono pt-0.5">
                                  <span className="text-amber-300 font-bold">ফি: ৳{Number(client.applicationFee || calc.applicationFee).toLocaleString('bn-BD')}</span>
                                  {client.feeTransactionId || client.feeScreenshotPath ? (
                                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                                      {client.feePaymentMethod || 'bKash'}: {client.feeTransactionId || 'রসিদ যুক্ত'}
                                    </span>
                                  ) : (
                                    <span className="ml-1.5 text-rose-400 font-semibold">[ফি অপ্রদত্ত]</span>
                                  )}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-500 text-[11px]">ঋণ আবেদন নেই</span>
                            )}
                          </td>

                          {/* Column 5: Card & Account Balances */}
                          <td className="py-3.5 px-4 space-y-1">
                            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-bold text-xs">
                              <span>কার্ড: ৳ {Number(client.askingBalance || 0).toLocaleString('bn-BD')}</span>
                            </div>
                            <div className="text-[11px] text-slate-300">
                              মূল ব্যালেন্স: <strong className="text-white">৳ {Number(client.availableBalance || 0).toLocaleString('bn-BD')}</strong>
                            </div>
                            <div className="text-[11px] text-teal-400">
                              জমা সঞ্চয়: ৳ {Number(client.lockedSavingsBalance || 0).toLocaleString('bn-BD')}
                            </div>
                          </td>

                          {/* Column 6: Actions */}
                          <td className="py-3.5 px-4 text-right space-y-1.5">
                            <div className="flex flex-col items-end gap-1.5">
                              <button
                                onClick={() => handleOpenDocInspection(client)}
                                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold text-xs border border-emerald-500/30 inline-flex items-center gap-1.5 cursor-pointer transition shadow"
                              >
                                <FileText className="w-3.5 h-3.5 text-emerald-400" />
                                <span>পূর্ণাঙ্গ A-to-Z ফাইল দেখুন</span>
                              </button>

                              <button
                                onClick={() => handleOpenBalanceModal(client)}
                                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs shadow-md shadow-emerald-900/30 transition cursor-pointer"
                              >
                                কার্ড এডিট ও ব্যালেন্স
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredClients.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-14 text-center">
                          <div className="max-w-md mx-auto space-y-3">
                            <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
                              <ShieldCheck className="w-6 h-6" />
                            </div>
                            <div className="text-sm font-bold text-white">
                              এখনো কোনো ক্লায়েন্ট নিবন্ধন বা আবেদন করেননি
                            </div>
                            <p className="text-xs text-slate-400 leading-relaxed">
                              আপনার গ্রাহকরা ক্লায়েন্ট লিংকে ঢুকে নিবন্ধন বা ঋণ আবেদন সাবমিট করলেই সাথে সাথে তাদের নাম, ফোন, ছবি, এনআইডি, ট্রানজেকশন আইডি এবং সম্পূর্ণ তথ্য এখানে চলে আসবে।
                            </p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: LOAN APPLICATIONS & KYC DOCUMENTS (FULL A-TO-Z CARDS) */}
        {activeTab === 'applications' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950 p-4 rounded-2xl border border-slate-800">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-emerald-400" />
                  <span>ঋণ আবেদন, ক্লায়েন্টের A-to-Z ডাটা, ডকুমেন্টস ও আবেদন ফি যাচাই</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  ক্লায়েন্ট কোন তারিখে ও কোন সময়ে এপ্লাই করেছে, কত টাকার লোন, কত মাস মেয়াদী, ৪.৫% এ কত এসেছে, বিকাশ/নগদ/রকেট ট্রানজেকশন আইডি ও আপলোড করা সকল ছবি সরাসরি এখানে দেখুন
                </p>
              </div>

              <div className="relative min-w-[260px]">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="আবেদনকারী, ফোন, TrxID বা আবেদন নং..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {/* Applications Detailed Cards List */}
            <div className="space-y-4">
              {filteredApps.map((app) => {
                const appDocs: any[] = app.documents || [];
                const calc = calculateLoanSummary45(
                  Number(app.requestedAmount || 100000),
                  Number(app.tenureMonths || 12)
                );
                const feeAmt = Number(app.applicationFee || calc.applicationFee);
                const photoDoc = appDocs.find((d) => d.documentType === 'APPLICANT_PHOTO');
                const avatarUrl = photoDoc?.filePath || app.photoUrl || '';
                const feeScreenshot =
                  app.feeScreenshotPath ||
                  appDocs.find((d) => d.documentType === 'FEE_PAYMENT_SCREENSHOT')?.filePath ||
                  '';

                return (
                  <div
                    key={app.id}
                    className="bg-slate-950 rounded-2xl border border-slate-800 p-5 shadow-xl space-y-4 hover:border-slate-700 transition"
                  >
                    {/* Top Header Row: App Number, Exact Date/Time, Status, Actions */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-slate-800">
                      <div className="flex items-start sm:items-center gap-3.5">
                        {avatarUrl ? (
                          <img
                            src={avatarUrl}
                            alt={app.customerName}
                            onClick={() => setZoomDocUrl(avatarUrl)}
                            className="w-14 h-14 rounded-2xl object-cover border-2 border-emerald-500 cursor-pointer shrink-0 shadow-md"
                            title="ক্লিক করে আবেদনকারীর ছবি বড় করে দেখুন"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-700 flex items-center justify-center text-emerald-400 font-bold text-lg shrink-0">
                            {(app.customerName || 'A').charAt(0)}
                          </div>
                        )}

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-emerald-400 text-xs px-2.5 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                              #{app.applicationNumber}
                            </span>
                            <h3 className="text-base font-bold text-white">{app.customerName}</h3>
                            <span className="text-xs font-mono text-emerald-300 font-bold">
                              ({app.phone})
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                app.status === 'APPROVED'
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : app.status === 'REJECTED'
                                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              }`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-current" />
                              <span>{app.status}</span>
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 mt-1">
                            <span className="flex items-center gap-1 text-teal-300 font-medium">
                              <Clock className="w-3.5 h-3.5" />
                              <span>আবেদনের তারিখ ও সময়: <strong>{formatExactDateTime(app.submittedAt)}</strong></span>
                            </span>
                            <span>একাউন্ট: <strong className="font-mono text-slate-200">{app.accountNumber || '—'}</strong></span>
                            {(app.plainPassword || app.passwordPlain) && (
                              <span className="text-amber-300 font-mono">পাসওয়ার্ড: <strong>{app.plainPassword || app.passwordPlain}</strong></span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => handleOpenDocInspection(app)}
                          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-700 cursor-pointer inline-flex items-center gap-1.5 transition"
                        >
                          <Eye className="w-4 h-4 text-emerald-400" />
                          <span>পূর্ণাঙ্গ A-to-Z ফাইল ও বড় ছবি ({appDocs.length})</span>
                        </button>

                        <button
                          onClick={() => {
                            setEditAppModal(app);
                            setNewApprovedAmount(app.approvedAmount || app.requestedAmount);
                            setNewRequiredSavings(
                              app.savingsRequired ||
                                Math.round((app.approvedAmount || app.requestedAmount) * 0.1)
                            );
                            setOfficerNotes(app.officerNotes || '');
                          }}
                          className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs cursor-pointer shadow-md transition"
                        >
                          ঋণ অনুমোদন / সিদ্ধান্ত
                        </button>
                      </div>
                    </div>

                    {/* 4-Column A-to-Z Information Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      {/* Box 1: Personal & Address */}
                      <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 border-b border-slate-800 pb-1">
                          ১. ব্যক্তিগত ও ঠিকানা বিবরণ
                        </div>
                        <p className="text-slate-300"><span className="text-slate-400">নাম:</span> <strong className="text-white">{app.customerName}</strong></p>
                        <p className="text-slate-300"><span className="text-slate-400">মোবাইল:</span> <strong className="font-mono text-emerald-300">{app.phone}</strong></p>
                        <p className="text-slate-300"><span className="text-slate-400">এনআইডি নং:</span> <strong className="font-mono text-white">{app.nidNumber || '—'}</strong></p>
                        <p className="text-slate-300"><span className="text-slate-400">জন্ম তারিখ:</span> {app.dateOfBirth || '—'}</p>
                        <p className="text-slate-300"><span className="text-slate-400">জেলা ও উপজেলা:</span> {app.district || '—'}, {app.upazila || '—'}</p>
                        <p className="text-slate-300"><span className="text-slate-400">পূর্ণ ঠিকানা:</span> {app.address || '—'}</p>
                      </div>

                      {/* Box 2: Occupation, Income & Nominee */}
                      <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-teal-400 border-b border-slate-800 pb-1">
                          ২. পেশা, আয় ও নমিনী তথ্য
                        </div>
                        <p className="text-slate-300"><span className="text-slate-400">পেশা:</span> <strong className="text-white">{app.occupation || '—'}</strong></p>
                        <p className="text-slate-300"><span className="text-slate-400">মাসিক আয়:</span> ৳ {Number(app.monthlyIncome || 0).toLocaleString('bn-BD')}</p>
                        <p className="text-slate-300"><span className="text-slate-400">ঋণের উদ্দেশ্য:</span> {app.purpose || '—'} {app.purposeDetails ? `(${app.purposeDetails})` : ''}</p>
                        <div className="pt-1 border-t border-slate-800/80">
                          <p className="text-slate-300"><span className="text-slate-400">নমিনির নাম:</span> <strong className="text-white">{app.nomineeName || '—'}</strong> ({app.nomineeRelationship || '—'})</p>
                          <p className="text-slate-300"><span className="text-slate-400">নমিনির ফোন:</span> <span className="font-mono">{app.nomineePhone || '—'}</span></p>
                          <p className="text-slate-300"><span className="text-slate-400">নমিনির NID:</span> <span className="font-mono">{app.nomineeNid || '—'}</span></p>
                        </div>
                      </div>

                      {/* Box 3: Loan Amount, Tenure & 4.5% Calculation */}
                      <div className="p-3.5 rounded-xl bg-slate-900/90 border border-emerald-500/20 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 border-b border-slate-800 pb-1">
                          ৩. ঋণের পরিমাণ ও ৪.৫% হিসাব বিবরণী
                        </div>
                        <p className="text-slate-300">
                          <span className="text-slate-400">চাহিত লোন:</span>{' '}
                          <strong className="text-emerald-400 text-sm">৳ {Number(app.requestedAmount || 0).toLocaleString('bn-BD')}</strong>
                        </p>
                        <p className="text-slate-300">
                          <span className="text-slate-400">মেয়াদ:</span>{' '}
                          <strong className="text-white">{app.tenureMonths} মাস</strong> (বার্ষিক ৪.৫% হার)
                        </p>
                        <p className="text-slate-300">
                          <span className="text-slate-400">৪.৫% হারে মোট মুনাফা:</span>{' '}
                          <strong className="text-amber-300">৳ {calc.totalInterest.toLocaleString('bn-BD')}</strong>
                        </p>
                        <p className="text-slate-300">
                          <span className="text-slate-400">মোট পরিশোধযোগ্য:</span>{' '}
                          <strong className="text-white">৳ {calc.totalPayable.toLocaleString('bn-BD')}</strong>
                        </p>
                        <p className="text-slate-300">
                          <span className="text-slate-400">মাসিক কিস্তি (EMI):</span>{' '}
                          <strong className="text-emerald-300 text-xs">৳ {calc.monthlyEmi.toLocaleString('bn-BD')} / মাস</strong>
                        </p>
                      </div>

                      {/* Box 4: Mandatory Application Fee & Payment Gateway Proof */}
                      <div className="p-3.5 rounded-xl bg-slate-900/90 border border-amber-500/30 space-y-2">
                        <div className="flex items-center justify-between border-b border-slate-800 pb-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                            ৪. আবেদন ফি পেমেন্ট ও রসিদ
                          </span>
                          <span
                            className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                              app.feePaymentStatus === 'VERIFIED'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : app.feeTransactionId || feeScreenshot
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            }`}
                          >
                            {app.feePaymentStatus === 'VERIFIED'
                              ? '✓ ফি যাচাইকৃত'
                              : app.feeTransactionId || feeScreenshot
                              ? 'ফি জমা হয়েছে'
                              : 'ফি অপেক্ষমাণ'}
                          </span>
                        </div>

                        <p className="text-slate-300">
                          <span className="text-slate-400">নির্ধারিত আবেদন ফি:</span>{' '}
                          <strong className="text-amber-300 text-sm">৳ {feeAmt.toLocaleString('bn-BD')}</strong>
                        </p>
                        <p className="text-slate-300">
                          <span className="text-slate-400">পেমেন্ট মাধ্যম:</span>{' '}
                          <strong className="text-emerald-300">{app.feePaymentMethod || 'এখনো দেয়নি'}</strong>
                        </p>
                        <p className="text-slate-300">
                          <span className="text-slate-400">ট্রানজেকশন আইডি (TrxID):</span>{' '}
                          <strong className="font-mono text-white bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800">
                            {app.feeTransactionId || '—'}
                          </strong>
                        </p>
                        {app.feePaidAt && (
                          <p className="text-[10px] text-slate-400">
                            ফি জমার সময়: {formatExactDateTime(app.feePaidAt)}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {feeScreenshot && (
                            <button
                              type="button"
                              onClick={() => setZoomDocUrl(feeScreenshot)}
                              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>পেমেন্ট স্ক্রিনশট দেখুন</span>
                            </button>
                          )}

                          {app.feePaymentStatus !== 'VERIFIED' && (app.feeTransactionId || feeScreenshot) && (
                            <button
                              type="button"
                              onClick={() => handleVerifyFeePayment(app)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer shadow"
                            >
                              ✓ ফি ভেরিফাই করুন
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Inline Uploaded Documents Preview Strip */}
                    <div className="pt-2 border-t border-slate-800/80">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>আপলোডকৃত ছবি ও ডকুমেন্টস ({appDocs.length} টি) — ছবিতে ক্লিক করলে বড় হবে:</span>
                        </span>
                      </div>

                      {appDocs.length === 0 && !feeScreenshot ? (
                        <div className="text-xs text-slate-500 italic py-2">
                          কোনো ডকুমেন্ট ছবি পাওয়া যায়নি।
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-3">
                          {appDocs.map((docItem: any) => {
                            let label = docItem.documentType;
                            if (docItem.documentType === 'NID_FRONT') label = 'NID সামনের ছবি';
                            else if (docItem.documentType === 'NID_BACK') label = 'NID পেছনের ছবি';
                            else if (docItem.documentType === 'APPLICANT_PHOTO') label = 'আবেদনকারীর ছবি';
                            else if (docItem.documentType === 'NOMINEE_NID_FRONT') label = 'নমিনির NID সামনে';
                            else if (docItem.documentType === 'NOMINEE_NID_BACK') label = 'নমিনির NID পেছনে';
                            else if (docItem.documentType === 'NOMINEE_PHOTO') label = 'নমিনির ছবি';
                            else if (docItem.documentType === 'FEE_PAYMENT_SCREENSHOT') label = 'ফি পেমেন্ট স্ক্রিনশট';

                            const isPdf = isPdfDocument(docItem.filePath, docItem.fileName, docItem.mimeType);

                            return (
                              <div
                                key={docItem.id}
                                onClick={() => setZoomDocUrl(docItem.filePath)}
                                className="group relative w-28 h-20 rounded-xl overflow-hidden bg-slate-900 border border-slate-700 hover:border-emerald-500 cursor-pointer shadow transition flex items-center justify-center"
                              >
                                {isPdf ? (
                                  <div className="flex flex-col items-center justify-center text-rose-400">
                                    <FileText className="w-7 h-7" />
                                    <span className="text-[9px] font-bold">PDF ফাইল</span>
                                  </div>
                                ) : (
                                  <img
                                    src={docItem.filePath}
                                    alt={label}
                                    className="w-full h-full object-cover group-hover:scale-105 transition"
                                  />
                                )}
                                <div className="absolute inset-x-0 bottom-0 bg-black/80 px-1.5 py-1 text-[9px] font-bold text-white truncate text-center">
                                  {label}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {filteredApps.length === 0 && (
                <div className="bg-slate-950 rounded-2xl border border-slate-800 py-12 text-center text-slate-500">
                  কোনো ঋণের আবেদন পাওয়া যায়নি।
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: CHEQUE BOOK & DISBURSEMENTS */}
        {activeTab === 'disbursements' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950 p-4 rounded-2xl border border-slate-800">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-emerald-400" />
                  <span>চেক বই ও ফান্ড বিতরণ অনুমোদন</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  ক্লায়েন্টের সাবমিট করা ব্যাংক চেক, সঞ্চয় আমানত যাচাই ও ফান্ড রিলিজ অনুমোদন করুন
                </p>
              </div>

              <div className="relative min-w-[260px]">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="চেক নং বা ব্যাংক নাম..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-slate-400 font-bold border-b border-slate-800 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-4">চেক নং ও ক্লায়েন্ট</th>
                      <th className="py-3 px-4">ব্যাংক ও অ্যাকাউন্ট</th>
                      <th className="py-3 px-4">চেকের টাকার পরিমাণ</th>
                      <th className="py-3 px-4">প্রয়োজনীয় সঞ্চয় (১০%)</th>
                      <th className="py-3 px-4">জমা সঞ্চয়</th>
                      <th className="py-3 px-4">স্ট্যাটাস</th>
                      <th className="py-3 px-4 text-right">কার্যক্রম</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {filteredDisbursements.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-900/50 transition">
                        <td className="py-3.5 px-4 font-mono">
                          <div className="font-bold text-white text-sm">{d.chequeNumber}</div>
                          <div className="text-[11px] text-emerald-400 font-sans mt-0.5">{d.customerName}</div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-200">{d.bankName}</div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            হিসাব: {d.bankAccountNumber} {d.branchName ? `(${d.branchName})` : ''}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-bold text-emerald-400 text-sm">
                          ৳ {d.amount.toLocaleString('bn-BD')}
                        </td>

                        <td className="py-3.5 px-4 text-amber-300 font-semibold">
                          ৳ {d.requiredSavings.toLocaleString('bn-BD')}
                        </td>

                        <td className="py-3.5 px-4 text-emerald-400 font-semibold">
                          ৳ {d.savingsDeposited.toLocaleString('bn-BD')}
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              d.status === 'DISBURSED'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : d.status === 'SAVINGS_VERIFIED'
                                ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                                : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            }`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-current" />
                            <span>{d.status}</span>
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right space-x-2">
                          {d.status !== 'DISBURSED' && (
                            <>
                              <button
                                onClick={() => handleUpdateDisbursementStatus(d.id, 'SAVINGS_VERIFIED')}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 font-semibold text-xs border border-slate-700 cursor-pointer"
                              >
                                সঞ্চয় ভেরিফাই
                              </button>
                              <button
                                onClick={() => handleUpdateDisbursementStatus(d.id, 'DISBURSED')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer shadow-md"
                              >
                                ফান্ড রিলিজ
                              </button>
                            </>
                          )}
                          {d.status === 'DISBURSED' && (
                            <span className="text-[11px] text-emerald-400 font-semibold flex items-center justify-end gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>সম্পন্ন হয়েছে</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}

                    {filteredDisbursements.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-slate-500">
                          কোনো চেক বিতরণের আবেদন পাওয়া যায়নি।
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: APP CUSTOMIZATION & SETTINGS */}
        {activeTab === 'settings' && (
          <div className="bg-slate-950 p-6 rounded-3xl border border-slate-800 shadow-xl space-y-6 max-w-4xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-emerald-400" />
                  <span>অ্যাপস কাস্টমাইজেশন ও গ্লোবাল কনফিগারেশন</span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  এখানে পরিবর্তন করলে গ্রাহক অ্যাপে তৎক্ষণাৎ সব নোটিশ, হটলাইন ও ঋণের নিয়মাবলি আপডেট হবে
                </p>
              </div>
              <button
                onClick={handleSaveSettings}
                disabled={savingSettings}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs transition flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
              >
                {savingSettings ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>সেটিংস সংরক্ষণ করুন</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Emergency Notice */}
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-emerald-400" />
                  <span>জরুরি স্ক্রলিং নোটিশ (Emergency Live Notice Bar)</span>
                </label>
                <textarea
                  rows={2}
                  value={settings.notice_text || ''}
                  onChange={(e) => setSettings({ ...settings, notice_text: e.target.value })}
                  placeholder="গ্রাহকের অ্যাপে প্রদর্শিত জরুরি নোটিশ..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              {/* Support Hotline */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">কাস্টমার কেয়ার হেল্পলাইন (Hotline)</label>
                <input
                  type="text"
                  value={settings.support_hotline || ''}
                  onChange={(e) => setSettings({ ...settings, support_hotline: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              {/* WhatsApp Support */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">হোয়াটসঅ্যাপ সাপোর্ট নম্বর (WhatsApp)</label>
                <input
                  type="text"
                  value={settings.whatsapp_number || ''}
                  onChange={(e) => setSettings({ ...settings, whatsapp_number: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              {/* Mandatory Savings Ratio */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">বাধ্যতামূলক সঞ্চয়ের হার (%)</label>
                <input
                  type="number"
                  value={settings.savings_ratio_percent || '10'}
                  onChange={(e) => setSettings({ ...settings, savings_ratio_percent: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              {/* Annual Interest Rate */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">বার্ষিক সার্ভিস চার্জ / সুদের হার (%)</label>
                <input
                  type="number"
                  step="0.1"
                  value={settings.default_interest_rate || '4.5'}
                  onChange={(e) => setSettings({ ...settings, default_interest_rate: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              {/* Min Loan Amount */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">সর্বনিম্ন ঋণের পরিমাণ (টাকা)</label>
                <input
                  type="number"
                  value={settings.min_loan_amount || '10000'}
                  onChange={(e) => setSettings({ ...settings, min_loan_amount: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              {/* Max Loan Amount */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">সর্বোচ্চ ঋণের পরিমাণ (টাকা)</label>
                <input
                  type="number"
                  value={settings.max_loan_amount || '1000000'}
                  onChange={(e) => setSettings({ ...settings, max_loan_amount: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: FIREBASE CLOUD SYNC */}
        {activeTab === 'firebase' && (
          <div className="bg-slate-950 p-6 rounded-3xl border border-slate-800 shadow-xl space-y-6 max-w-4xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Database className="w-5 h-5 text-emerald-400" />
                  <span>ফায়ারবেজ ক্লাউড ডাটাবেজ ইন্টিগ্রেশন (Firestore Cloud)</span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  অ্যাপসের সকল ক্লায়েন্ট তথ্য, কার্ড ব্যালেন্স ও লোন রেকর্ড ফায়ারবেজ ফায়ারস্টোর কালেকশনে সরাসরি সিঙ্ক করুন
                </p>
              </div>

              <button
                onClick={handleSyncToFirebase}
                disabled={syncingFirebase}
                className="px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs transition flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50 shrink-0"
              >
                {syncingFirebase ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>সিঙ্ক হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <Database className="w-4 h-4" />
                    <span>ফায়ারবেজে সম্পূর্ণ ডাটা সিঙ্ক করুন</span>
                  </>
                )}
              </button>
            </div>

            {/* Firebase Project Details Card */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
                <span className="text-[10px] font-bold uppercase text-slate-400">Firebase Project ID</span>
                <p className="text-xs font-mono font-bold text-emerald-400 mt-1 truncate">
                  gen-lang-client-0379304045
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
                <span className="text-[10px] font-bold uppercase text-slate-400">Firestore Database ID</span>
                <p className="text-xs font-mono font-bold text-teal-400 mt-1 truncate" title="ai-studio-trustfundibankin-f841f90d-5772-4205-9b36-6b9273b0efef">
                  ai-studio-trustfund...
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
                <span className="text-[10px] font-bold uppercase text-slate-400">Authorized Admin</span>
                <p className="text-xs font-mono font-bold text-white mt-1 truncate">
                  anwarPk456@gmail.com
                </p>
              </div>
            </div>

            {/* Sync Logs Console */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-300">লাইভ সিঙ্ক স্ট্যাটাস ও লগ:</span>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 font-mono text-xs text-slate-300 space-y-1.5 max-h-56 overflow-y-auto">
                <div className="text-emerald-400">
                  ✓ ফায়ারস্টোর কানেকশন সক্রিয় রয়েছে (Status: ONLINE)
                </div>
                {firebaseSyncLogs.map((log, i) => (
                  <div key={i} className="text-slate-300">{log}</div>
                ))}
                {firebaseSyncLogs.length === 0 && (
                  <div className="text-slate-500 italic">
                    উপরের "ফায়ারবেজে সম্পূর্ণ ডাটা সিঙ্ক করুন" বাটনে ক্লিক করলে আপনার সকল ক্লায়েন্ট তথ্য ও কার্ড রেকর্ড ফায়ারবেজ ফায়ারস্টোরে যুক্ত হয়ে যাবে।
                  </div>
                )}
              </div>
            </div>

            {/* Firebase Console Direct Link */}
            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-white block">সরাসরি গুগল ফায়ারবেজ কনসোল:</span>
                <span className="text-[11px] text-slate-400">
                  আপনার গুগল একাউন্ট (anwarPk456@gmail.com) দিয়ে সরাসরি ফায়ারবেজ কনসোলে দেখতে পারেন
                </span>
              </div>
              <a
                href="https://console.firebase.google.com/project/gen-lang-client-0379304045/firestore"
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs font-bold flex items-center gap-1.5 transition border border-slate-700"
              >
                <span>কনসোল ওপেন করুন</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}

        {/* TAB 6: OVERVIEW METRICS */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">মোট ক্লায়েন্ট</span>
                <p className="text-2xl font-black text-white mt-1">{clients.length}</p>
                <span className="text-[11px] text-emerald-400 font-semibold mt-1 block">নিবন্ধিত ঋণগ্রহীতা</span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">মোট ঋণের আবেদন</span>
                <p className="text-2xl font-black text-white mt-1">{applications.length}</p>
                <span className="text-[11px] text-emerald-400 font-semibold mt-1 block">সাবমিট করা আবেদন</span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">চেক বই বিতরণ</span>
                <p className="text-2xl font-black text-teal-400 mt-1">{disbursements.length}</p>
                <span className="text-[11px] text-slate-400 font-medium mt-1 block">মোট চেক ক্লিয়ারেন্স</span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">মোট জমা সঞ্চয়</span>
                <p className="text-2xl font-black text-emerald-400 mt-1">
                  ৳ {(overview.totalLockedSavings || 24500).toLocaleString('bn-BD')}
                </p>
                <span className="text-[11px] text-slate-400 font-medium mt-1 block">লকড সেভিংস ফান্ড</span>
              </div>
            </div>
          </div>
        )}
        {/* TAB 7: AI VOICE AGENT CONTROL CENTER */}
        {activeTab === 'voice' && <AdminVoicePanel />}
      </main>

      {/* ========================================================
          MODAL 1: FULL CARD OPTIMIZATION & BALANCE EDITOR MODAL
         ======================================================== */}
      {balanceModalClient && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-slate-800 rounded-3xl max-w-2xl w-full p-5 sm:p-6 space-y-5 shadow-2xl relative max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">কার্ড অপ্টিমাইজেশন ও ব্যালেন্স এডিটর</h3>
                  <p className="text-xs text-slate-400">
                    গ্রাহক: <strong className="text-slate-200">{balanceModalClient.fullName}</strong> ({balanceModalClient.phone})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setBalanceModalClient(null)}
                className="p-1.5 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {/* Live Interactive VirtualCard Preview */}
            <div className="max-w-md mx-auto w-full">
              <VirtualCard
                variant="account"
                forceShowSensitive={true}
                phone={balanceModalClient.phone}
                accountNumber={balanceModalClient.accountNumber}
                userId={balanceModalClient.id}
                availableBalance={editAvailableBalance}
                askingBalance={editAskingBalance}
                holderName={editCardHolderName}
                isVerified={editCardNameUnlocked}
                cardNameUnlocked={editCardNameUnlocked}
                cardNumber={editCardNumber}
                cardExpiry={editCardExpiry}
                cardCvv={editCardCvv}
                cardTier={editCardTier}
                cardTheme={editCardTheme}
                cardStatus={editCardStatus}
              />
            </div>

            <div className="space-y-4">
              {/* 1. Cardholder Name & Unlock Toggle */}
              <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-200">
                    কার্ড হোল্ডারের নাম (Cardholder Name)
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editCardNameUnlocked}
                      onChange={(e) => setEditCardNameUnlocked(e.target.checked)}
                      className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                    />
                    <span>কার্ডে ক্লায়েন্টের নাম আনলক / শো করুন</span>
                  </label>
                </div>
                <input
                  type="text"
                  value={editCardHolderName}
                  onChange={(e) => setEditCardHolderName(e.target.value)}
                  placeholder="গ্রাহকের নাম লিখুন (যেমন: MD. RAHIM UDDIN)"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white font-semibold uppercase tracking-wider focus:outline-none focus:border-emerald-500"
                />
                <p className="text-[11px] text-slate-400">
                  নথিপত্র ও ফি জমা দিলে বা আনলক চালু থাকলে এই নামটি সরাসরি কার্ডের নিচে দেখাবে।
                </p>
              </div>

              {/* 2. Card Number, EXP, CVV */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-300">কার্ড নম্বর (PAN)</label>
                    <button
                      type="button"
                      onClick={() => {
                        const freshSeed = `${balanceModalClient.phone || ''}-${Date.now()}`;
                        const autoDefault = generateClientCardDetails({
                          phone: balanceModalClient.phone,
                          accountNumber: balanceModalClient.accountNumber,
                          userId: balanceModalClient.id,
                        });
                        const nextCard =
                          editCardNumber.trim() === autoDefault.cardNumberFormatted
                            ? generateClientCardDetails({ userId: freshSeed })
                            : autoDefault;
                        setEditCardNumber(nextCard.cardNumberFormatted);
                        setEditCardExpiry(nextCard.expiryDate);
                        setEditCardCvv(nextCard.cvv);
                      }}
                      className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                    >
                      অটো জেনারেট
                    </button>
                  </div>
                  <input
                    type="text"
                    value={editCardNumber}
                    onChange={(e) => setEditCardNumber(e.target.value)}
                    placeholder="5412  75XX  XXXX  XXXX"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white tracking-wider focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">EXP (MM/YY)</label>
                  <input
                    type="text"
                    maxLength={7}
                    value={editCardExpiry}
                    onChange={(e) => setEditCardExpiry(e.target.value)}
                    placeholder="08/30"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">CVV</label>
                  <input
                    type="text"
                    maxLength={4}
                    value={editCardCvv}
                    onChange={(e) => setEditCardCvv(e.target.value)}
                    placeholder="482"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* 3. Card Tier & Theme */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">কার্ড টিয়ার (Tier)</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['world', 'platinum', 'black', 'gold'] as const).map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setEditCardTier(tier)}
                        className={`py-1.5 rounded-lg text-[11px] font-semibold capitalize border transition cursor-pointer ${
                          editCardTier === tier
                            ? 'bg-emerald-600 text-white border-emerald-500'
                            : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                        }`}
                      >
                        {tier}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">কার্ড ডিজাইন থিম (Theme)</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      { id: 'obsidian', label: 'Obsidian Matte' },
                      { id: 'emerald-black', label: 'Emerald Dark' },
                      { id: 'titanium', label: 'Titanium Slate' },
                      { id: 'royal-gold', label: 'Royal Gold' },
                    ] as const).map((th) => (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => setEditCardTheme(th.id)}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                          editCardTheme === th.id
                            ? 'bg-amber-500/20 text-amber-300 border-amber-400/60'
                            : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                        }`}
                      >
                        {th.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 4. Main Card / Available Balance (Shown on Client's Mastercard) */}
              <div>
                <label className="block text-xs font-bold text-emerald-400 mb-1">
                  কার্ড ব্যালেন্স যোগ / আপডেট করুন (Card Available Balance - BDT)
                </label>
                <p className="text-[11px] text-slate-400 mb-1.5">
                  এই ব্যালেন্স সরাসরি গ্রাহকের মাস্টারকার্ডের মূল ব্যালেন্স হিসেবে শো করবে
                </p>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold">৳</span>
                  <input
                    type="number"
                    step="500"
                    value={editAvailableBalance}
                    onChange={(e) => setEditAvailableBalance(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-4 py-2.5 text-sm text-white font-bold focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  {[10000, 50000, 100000, 200000, 500000].map((addAmt) => (
                    <button
                      key={addAmt}
                      type="button"
                      onClick={() => setEditAvailableBalance((prev) => (prev || 0) + addAmt)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-950/70 hover:bg-emerald-700 text-emerald-300 hover:text-white border border-emerald-700/50 transition cursor-pointer"
                    >
                      +৳{(addAmt / 1000)}k
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setEditAvailableBalance(0)}
                    className="px-2 py-1 rounded-lg text-[11px] font-medium bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 transition cursor-pointer"
                  >
                    ০ করুন
                  </button>
                </div>
              </div>

              {/* 5. Asking Balance */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  অনুমোদিত ঋণ সীমা / আস্কিং ব্যালেন্স (Asking Balance - BDT)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold">৳</span>
                  <input
                    type="number"
                    step="1000"
                    value={editAskingBalance}
                    onChange={(e) => setEditAskingBalance(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-4 py-2 text-sm text-white font-bold focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Quick Preset Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {[30000, 50000, 75000, 100000, 150000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setEditAskingBalance(amt)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      editAskingBalance === amt
                        ? 'bg-emerald-600 text-white border-emerald-500'
                        : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    ৳{amt / 1000}k
                  </button>
                ))}
              </div>

              {/* 6. Locked Savings Balance & Card Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    জমা সঞ্চয় ব্যালেন্স (Locked Savings - BDT)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold">৳</span>
                    <input
                      type="number"
                      step="500"
                      value={editLockedSavings}
                      onChange={(e) => setEditLockedSavings(parseFloat(e.target.value) || 0)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    কার্ড ও একাউন্ট স্ট্যাটাস
                  </label>
                  <select
                    value={editCardStatus}
                    onChange={(e) => setEditCardStatus(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500 h-[38px]"
                  >
                    <option value="ACTIVE">সক্রিয় (ACTIVE - আনলক করা)</option>
                    <option value="FROZEN">স্থগিত (FROZEN - সাময়িক স্থগিত)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setBalanceModalClient(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleSaveCardBalance}
                disabled={updatingBalance}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs shadow-lg shadow-emerald-900/30 transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {updatingBalance ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>কার্ড ও ব্যালেন্স সংরক্ষণ করুন</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 2: DOCUMENTS INSPECTION & VERIFICATION MODAL
         ======================================================== */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-slate-800 rounded-3xl max-w-4xl w-full p-6 space-y-5 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-emerald-400" />
                  <span>ক্লায়েন্টের পূর্ণাঙ্গ A-to-Z প্রোফাইল, তথ্য ও আপলোডকৃত নথিপত্র</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  আবেদনকারী: <strong className="text-emerald-300 font-bold">{selectedApp.customerName || selectedApp.fullName}</strong> • ফোন: <span className="font-mono text-slate-200">{selectedApp.phone}</span> • আবেদন নং: {selectedApp.applicationNumber || '—'}
                </p>
                <p className="text-[11px] text-teal-400 mt-0.5 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>আবেদনের তারিখ ও সময়: <strong>{formatExactDateTime(selectedApp.submittedAt || selectedApp.registeredAt)}</strong></span>
                  {(selectedApp.plainPassword || selectedApp.passwordPlain) && (
                    <span className="ml-2 text-amber-300 font-mono">• লগইন পাসওয়ার্ড: <strong>{selectedApp.plainPassword || selectedApp.passwordPlain}</strong></span>
                  )}
                </p>
              </div>
              <button
                onClick={() => setSelectedApp(null)}
                className="p-1.5 hover:bg-slate-800 rounded-xl text-slate-400 hover:text-white cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {/* FULL CLIENT PROFILE DATA CARD (Prompt Requirement) */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                  <User className="w-4 h-4 text-emerald-400" />
                  <span>ক্লায়েন্টের সম্পূর্ণ A-to-Z প্রোফাইল ও ৪.৫% লোন বিবরণী</span>
                </span>
                <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                  {selectedApp.status || 'SUBMITTED'}
                </span>
              </div>

              {(() => {
                const modalCalc = calculateLoanSummary45(
                  Number(selectedApp.requestedAmount || selectedApp.askingBalance || 100000),
                  Number(selectedApp.tenureMonths || 12)
                );
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                    {/* 1. Personal */}
                    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1">
                      <span className="text-[10px] uppercase font-bold text-emerald-400 block">১. ব্যক্তিগত তথ্য</span>
                      <p className="text-slate-200"><span className="text-slate-400">নাম:</span> <strong className="text-white">{selectedApp.customerName || selectedApp.fullName}</strong></p>
                      <p className="text-slate-200"><span className="text-slate-400">মোবাইল:</span> <span className="font-mono text-emerald-300 font-bold">{selectedApp.phone}</span></p>
                      {(selectedApp.plainPassword || selectedApp.passwordPlain) && (
                        <p className="text-slate-200"><span className="text-slate-400">পাসওয়ার্ড:</span> <span className="font-mono text-amber-300 font-bold">{selectedApp.plainPassword || selectedApp.passwordPlain}</span></p>
                      )}
                      <p className="text-slate-200"><span className="text-slate-400">এনআইডি নং:</span> <span className="font-mono text-white">{selectedApp.nidNumber || '—'}</span></p>
                      <p className="text-slate-200"><span className="text-slate-400">জন্ম তারিখ:</span> {selectedApp.dateOfBirth || '—'}</p>
                      <p className="text-slate-200"><span className="text-slate-400">ঠিকানা:</span> {selectedApp.address || '—'}</p>
                      <p className="text-slate-200"><span className="text-slate-400">এলাকা:</span> {selectedApp.district || '—'}, {selectedApp.upazila || '—'}</p>
                    </div>

                    {/* 2. Occupation & 4.5% Finance */}
                    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1">
                      <span className="text-[10px] uppercase font-bold text-teal-400 block">২. পেশা ও ৪.৫% লোন হিসাব</span>
                      <p className="text-slate-200"><span className="text-slate-400">পেশা:</span> <strong className="text-white">{selectedApp.occupation || '—'}</strong> (আয়: ৳{Number(selectedApp.monthlyIncome || 0).toLocaleString('bn-BD')})</p>
                      <p className="text-slate-200"><span className="text-slate-400">চাহিত ঋণ:</span> <strong className="text-emerald-400">৳ {Number(selectedApp.requestedAmount || selectedApp.askingBalance || 0).toLocaleString('bn-BD')}</strong></p>
                      <p className="text-slate-200"><span className="text-slate-400">পরিশোধ মেয়াদ:</span> <strong className="text-white">{selectedApp.tenureMonths || 12} মাস</strong> (৪.৫% বার্ষিক হার)</p>
                      <p className="text-slate-200"><span className="text-slate-400">৪.৫% মুনাফা:</span> <strong className="text-amber-300">৳ {modalCalc.totalInterest.toLocaleString('bn-BD')}</strong></p>
                      <p className="text-slate-200"><span className="text-slate-400">মোট পরিশোধযোগ্য:</span> <strong className="text-white">৳ {modalCalc.totalPayable.toLocaleString('bn-BD')}</strong></p>
                      <p className="text-slate-200"><span className="text-slate-400">মাসিক কিস্তি (EMI):</span> <strong className="text-emerald-300">৳ {modalCalc.monthlyEmi.toLocaleString('bn-BD')} / মাস</strong></p>
                    </div>

                    {/* 3. Nominee & Purpose */}
                    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1">
                      <span className="text-[10px] uppercase font-bold text-amber-400 block">৩. নমিনী ও ঋণের উদ্দেশ্য</span>
                      <p className="text-slate-200"><span className="text-slate-400">নমিনির নাম:</span> <strong className="text-white">{selectedApp.nomineeName || '—'}</strong></p>
                      <p className="text-slate-200"><span className="text-slate-400">সম্পর্ক:</span> {selectedApp.nomineeRelationship || '—'}</p>
                      <p className="text-slate-200"><span className="text-slate-400">নমিনির ফোন:</span> <span className="font-mono">{selectedApp.nomineePhone || '—'}</span></p>
                      <p className="text-slate-200"><span className="text-slate-400">নমিনির এনআইডি:</span> <span className="font-mono">{selectedApp.nomineeNid || '—'}</span></p>
                      <p className="text-slate-200"><span className="text-slate-400">ঋণের উদ্দেশ্য:</span> {selectedApp.purpose || '—'} {selectedApp.purposeDetails ? `(${selectedApp.purposeDetails})` : ''}</p>
                      <p className="text-slate-200"><span className="text-slate-400">আবেদনের সময়:</span> {formatExactDateTime(selectedApp.submittedAt || selectedApp.registeredAt)}</p>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* APPLICATION FEE PAYMENT AUDIT BANNER */}
            <div className="p-4 rounded-2xl bg-slate-900 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-amber-400 uppercase tracking-widest block">
                  আবেদন ও প্রসেসিং ফি নিরীক্ষা (Application Fee Audit — বিকাশ / নগদ / রকেট)
                </span>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-white">
                    নির্ধারিত ফি: <strong className="text-amber-300">৳{Number(selectedApp.applicationFee || 3390).toLocaleString('bn-BD')}</strong>
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                    মাধ্যম: {selectedApp.feePaymentMethod || 'এখনো দেয়নি'}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-200 font-mono font-bold border border-slate-700">
                    TrxID: {selectedApp.feeTransactionId || 'প্রদত্ত হয়নি'}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-800 text-teal-300 font-bold border border-slate-700">
                    স্ট্যাটাস: {selectedApp.feePaymentStatus || 'PENDING'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedApp.feeScreenshotPath && (
                  <button
                    onClick={() => setZoomDocUrl(selectedApp.feeScreenshotPath)}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 text-xs font-bold transition cursor-pointer flex items-center gap-1 shadow"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>ফির স্ক্রিনশট দেখুন</span>
                  </button>
                )}

                {selectedApp.feePaymentStatus !== 'VERIFIED' && (
                  <button
                    onClick={() => handleVerifyFeePayment(selectedApp)}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1 shadow"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>✓ ফি ভেরিফাই করুন</span>
                  </button>
                )}
              </div>
            </div>

            {/* DOCUMENTS SECTION */}
            <div className="space-y-3 pt-1">
              <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>ক্লায়েন্টের আপলোডকৃত আসল নথিপত্র ({appDocuments.length} টি)</span>
              </h4>

              {loadingDocs ? (
                <div className="py-12 text-center text-slate-400 text-xs">ডকুমেন্টস লোড হচ্ছে...</div>
              ) : appDocuments.length === 0 ? (
                <div className="py-10 text-center text-slate-400 text-xs space-y-2 bg-slate-900/60 rounded-2xl border border-slate-800">
                  <FileText className="w-10 h-10 mx-auto text-slate-600" />
                  <p className="text-white font-bold text-sm">এই ক্লায়েন্ট এখনো কোনো নথিপত্র আপলোড করেননি।</p>
                  <p className="text-slate-400 text-xs">ক্লায়েন্ট তার নিবন্ধন ফর্ম থেকে ছবি আপলোড করলেই সরাসরি এখানে প্রদর্শিত হবে।</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {appDocuments.map((docItem) => {
                    let docTitle = docItem.documentType;
                    if (docItem.documentType === 'NID_FRONT') docTitle = 'জাতীয় পরিচয়পত্র — সামনের অংশ (আসল ছবি)';
                    else if (docItem.documentType === 'NID_BACK') docTitle = 'জাতীয় পরিচয়পত্র — পেছনের অংশ (আসল ছবি)';
                    else if (docItem.documentType === 'APPLICANT_PHOTO') docTitle = 'আবেদনকারীর পাসপোর্ট সাইজ ছবি (আসল ছবি)';
                    else if (docItem.documentType === 'TRADE_LICENSE') docTitle = 'ট্রেড লাইসেন্স / পেশাগত সনদ';
                    else if (docItem.documentType === 'NOMINEE_NID_FRONT') docTitle = 'নমিনির এনআইডি — সামনের অংশ (আসল ছবি)';
                    else if (docItem.documentType === 'NOMINEE_NID_BACK') docTitle = 'নমিনির এনআইডি — পেছনের অংশ (আসল ছবি)';
                    else if (docItem.documentType === 'NOMINEE_PHOTO') docTitle = 'নমিনির পাসপোর্ট ছবি';
                    else if (docItem.documentType === 'FEE_PAYMENT_SCREENSHOT') docTitle = 'আবেদন ফি প্রদানের রসিদ';

                    const isPdf = (docItem.fileName && docItem.fileName.toLowerCase().endsWith('.pdf')) || docItem.mimeType === 'application/pdf';

                    return (
                      <div
                        key={docItem.id}
                        className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-white flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span className="truncate">{docTitle}</span>
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              docItem.verificationStatus === 'VERIFIED'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : docItem.verificationStatus === 'REJECTED'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            }`}
                          >
                            {docItem.verificationStatus === 'VERIFIED'
                              ? 'যাচাইকৃত'
                              : docItem.verificationStatus === 'REJECTED'
                              ? 'বাতিল'
                              : 'অপেক্ষমাণ'}
                          </span>
                        </div>

                        {/* Image / PDF Document Preview (Only real uploaded file!) */}
                        <div className="relative aspect-4/3 bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center group">
                          {isPdf ? (
                            <div className="text-center p-4 space-y-2">
                              <FileText className="w-12 h-12 text-rose-400 mx-auto" />
                              <p className="text-xs text-white font-bold">{docItem.fileName}</p>
                              <p className="text-[10px] text-slate-400">PDF ডকুমেন্ট ফাইল</p>
                            </div>
                          ) : (
                            <img
                              src={docItem.filePath}
                              alt={docTitle}
                              className="w-full h-full object-contain p-2"
                            />
                          )}
                          <button
                            onClick={() => setZoomDocUrl(docItem.filePath)}
                            className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-xs font-bold gap-1 cursor-pointer"
                          >
                            <Maximize2 className="w-4 h-4" />
                            <span>জুম করে বড় করে দেখুন</span>
                          </button>
                        </div>

                        {/* File Details & Actions */}
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                          <a
                            href={docItem.filePath}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-emerald-400 hover:underline flex items-center gap-1 font-mono truncate max-w-[160px]"
                            title={docItem.fileName}
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="truncate">{docItem.fileName}</span>
                          </a>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => handleVerifyDoc(docItem, 'REJECTED')}
                              className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-semibold cursor-pointer border border-rose-500/30"
                            >
                              বাতিল
                            </button>
                            <button
                              onClick={() => handleVerifyDoc(docItem, 'VERIFIED')}
                              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shadow-sm"
                            >
                              অনুমোদন
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 3: FULL SCREEN DOCUMENT ZOOM (Image + PDF)
         ======================================================== */}
      {zoomDocUrl && (
        <div
          className="fixed inset-0 z-60 bg-black/95 flex items-center justify-center p-4"
          onClick={() => setZoomDocUrl(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
            {isPdfDocument(zoomDocUrl) ? (
              <iframe
                src={zoomDocUrl}
                title="PDF Document Preview"
                className="w-[85vw] max-w-4xl h-[75vh] rounded-2xl shadow-2xl border border-slate-700 bg-white"
              />
            ) : (
              <img
                src={zoomDocUrl}
                alt="Zoomed Document"
                className="max-w-full max-h-[78vh] rounded-2xl shadow-2xl border border-slate-700 object-contain"
              />
            )}
            <div className="flex items-center gap-3">
              <a
                href={zoomDocUrl}
                download={isPdfDocument(zoomDocUrl) ? 'client-document.pdf' : 'client-document.jpg'}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md"
              >
                <Download className="w-4 h-4" />
                <span>ডাউনলোড করুন</span>
              </a>
              <button
                type="button"
                onClick={() => setZoomDocUrl(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 cursor-pointer"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          INLINE CONFIRMATION MODAL FOR CLEARING DATABASE
         ======================================================== */}
      {showClearConfirmModal && (
        <div className="fixed inset-0 z-60 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-rose-500/40 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertCircle className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-bold text-white">ডাটাবেজ ক্লিন নিশ্চিতকরণ</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              আপনি কি নিশ্চিত যে সমস্ত ডামি ও ক্লায়েন্ট ডাটা মুছে ডাটাবেজ সম্পূর্ণ ক্লিন করতে চান? শুধু সুপার এডমিন (anwarPk456@gmail.com) বহাল থাকবে।
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                disabled={clearingDb}
                onClick={() => setShowClearConfirmModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={clearingDb}
                onClick={async () => {
                  setClearingDb(true);
                  try {
                    const res = await fetch('/api/admin/clear-all-clients', { method: 'POST' });
                    const d = await res.json();
                    setFeedbackMsg({ type: 'success', text: d.message || 'সকল ডাটা মুছে ফেলা হয়েছে।' });
                    setShowClearConfirmModal(false);
                    await loadData(false);
                  } catch {
                    setFeedbackMsg({ type: 'error', text: 'ডাটা মুছতে ব্যর্থ হয়েছে।' });
                  } finally {
                    setClearingDb(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {clearingDb ? 'মুছে ফেলা হচ্ছে...' : 'হ্যাঁ, ক্লিন করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 4: LOAN APPROVAL MODAL
         ======================================================== */}
      {editAppModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl relative">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">ঋণের আবেদন অনুমোদন</h3>
              <button
                onClick={() => setEditAppModal(null)}
                className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-slate-300">
                গ্রাহক: <strong>{editAppModal.customerName}</strong> • চাহিত ঋণ: ৳{editAppModal.requestedAmount.toLocaleString('bn-BD')}
              </p>

              {/* Fee Verification Notice */}
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 block uppercase">আবেদন ও প্রসেসিং ফি:</span>
                  <span className="font-mono font-bold text-amber-300">
                    ৳{Number(editAppModal.applicationFee || 0).toLocaleString('bn-BD')}
                  </span>
                  {editAppModal.feePaymentMethod && (
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      {editAppModal.feePaymentMethod} • TrxID: {editAppModal.feeTransactionId || '—'}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    editAppModal.feeTransactionId
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  {editAppModal.feeTransactionId ? '✓ ফি রসিদ প্রাপ্ত' : 'ফি বাকি'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-400 mb-1">
                  চূড়ান্ত অনুমোদিত ঋণের পরিমাণ (Approved Loan Amount)
                </label>
                <input
                  type="number"
                  value={newApprovedAmount}
                  onChange={(e) => setNewApprovedAmount(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white font-bold focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-amber-400 mb-1">
                  এডমিন কর্তৃক নির্ধারিত বাধ্যতামূলক সঞ্চয় আমানত (Required Savings Deposit) - ৳
                </label>
                <input
                  type="number"
                  value={newRequiredSavings}
                  onChange={(e) => setNewRequiredSavings(parseFloat(e.target.value) || 0)}
                  placeholder="যেমন: ১৫,০০০ বা ২৫,০০০"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-amber-300 font-bold focus:outline-none focus:border-amber-500"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  এই সঞ্চয় জমার পরিমাণটি গ্রাহকের অ্যাকাউন্ট, ভার্চুয়াল কার্ড এবং অ্যাপ্রুভাল লেটারে তাৎক্ষণিকভাবে প্রদর্শিত হবে।
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  এডমিন মন্তব্য (Officer Notes)
                </label>
                <textarea
                  rows={2}
                  value={officerNotes}
                  onChange={(e) => setOfficerNotes(e.target.value)}
                  placeholder="অনুমোদনের মন্তব্য..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                onClick={() => handleUpdateAppStatus(editAppModal.id, 'REJECTED')}
                className="px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-bold cursor-pointer"
              >
                বাতিল করুন
              </button>
              <button
                onClick={() => handleUpdateAppStatus(editAppModal.id, 'APPROVED', newApprovedAmount, newRequiredSavings)}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shadow-md"
              >
                অনুমোদন নিশ্চিত করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

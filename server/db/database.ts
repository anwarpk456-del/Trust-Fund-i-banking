import fs from 'fs';
import path from 'path';
import initSqlJs, { type Database } from 'sql.js';
import bcrypt from 'bcryptjs';
import { initializeApp, getApps } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDocs,
  deleteDoc,
  type Firestore
} from 'firebase/firestore';

let dbInstance: Database | null = null;
let firestoreDb: Firestore | null = null;
let lastCloudPullTime = 0;
let lastDocsPullTime = 0;
let isSyncingFromCloud = false;
let firestoreQuotaBlockedUntil = 0;

function isQuotaError(err: any): boolean {
  const msg = String(err?.message || err?.code || err || '').toLowerCase();
  return msg.includes('resource-exhausted') || msg.includes('resource_exhausted') || msg.includes('quota');
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<{ timedOut: boolean; value?: T; error?: any }> {
  let timer: NodeJS.Timeout | undefined;
  try {
    const res = await Promise.race([
      promise.then((value) => ({ timedOut: false, value })),
      new Promise<{ timedOut: true }>((resolve) => {
        timer = setTimeout(() => resolve({ timedOut: true }), ms);
      }),
    ]);
    return res;
  } catch (error) {
    return { timedOut: false, error };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const DB_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'trustfund.sqlite');
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

// Ensure directories exist
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function getFirestoreInstance(): Firestore | null {
  if (firestoreDb) return firestoreDb;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    const app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
    firestoreDb = getFirestore(app, config.firestoreDatabaseId);
    return firestoreDb;
  } catch (err) {
    console.warn('Firestore init warning:', err);
    return null;
  }
}

let isSyncingToCloud = false;

function migrateLocalUploadsToDataUrl(db: Database): void {
  try {
    const docs = queryRowsAsObjects(db, `SELECT id, file_path, mime_type FROM loan_documents WHERE file_path LIKE '/uploads/%'`);
    for (const d of docs) {
      const rel = String(d.file_path).replace(/^\/+/, '');
      const fullPath = path.resolve(process.cwd(), rel);
      if (fs.existsSync(fullPath)) {
        const buf = fs.readFileSync(fullPath);
        if (buf.length > 0 && buf.length < 750 * 1024) {
          const mime = d.mime_type || 'image/jpeg';
          const dataUrl = `data:${mime};base64,${buf.toString('base64')}`;
          db.run(`UPDATE loan_documents SET file_path = ? WHERE id = ?`, [dataUrl, d.id]);
        }
      }
    }
  } catch (err) {
    console.warn('migrateLocalUploadsToDataUrl warning:', err);
  }
}

export async function getDb(forceCloudSync = false): Promise<Database> {
  if (!dbInstance) {
    const SQL = await initSqlJs();

    if (fs.existsSync(DB_FILE)) {
      const fileBuffer = fs.readFileSync(DB_FILE);
      dbInstance = new SQL.Database(fileBuffer);
    } else {
      dbInstance = new SQL.Database();
    }

    // Disable strict foreign keys so document uploads & cloud sync never fail on insertion order
    dbInstance.run('PRAGMA foreign_keys = OFF;');

    initializeSchema(dbInstance);
    seedInitialData(dbInstance);
    migrateLocalUploadsToDataUrl(dbInstance);

    // Pull latest state from Cloud Firestore on boot (with timeout guard)
    await syncFromFirestore(dbInstance, true, true);
    saveLocalFileOnly();
  } else if ((forceCloudSync ? Date.now() - lastCloudPullTime > 5000 : Date.now() - lastCloudPullTime > 15000) && !isSyncingToCloud) {
    await syncFromFirestore(dbInstance, forceCloudSync, false);
  }

  return dbInstance;
}

function saveLocalFileOnly(): void {
  if (!dbInstance) return;
  try {
    const data = dbInstance.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_FILE, buffer);
  } catch (err) {
    console.error('Failed to persist database to disk:', err);
  }
}

export function saveLocalOnly(): void {
  if (!dbInstance) return;
  saveLocalFileOnly();
}

export function saveDb(): void {
  if (!dbInstance) return;
  migrateLocalUploadsToDataUrl(dbInstance);
  saveLocalFileOnly();
  lastCloudPullTime = Date.now();
  // Lightweight background sync (never re-uploads 20MB+ Base64 documents)
  syncToFirestore(dbInstance, undefined, { syncDocuments: false }).catch((err) => {
    console.warn('Background Firestore sync warning:', err);
  });
}

export async function saveDbAsync(options?: { syncDocuments?: boolean }): Promise<void> {
  if (!dbInstance) return;
  migrateLocalUploadsToDataUrl(dbInstance);
  saveLocalFileOnly();
  lastCloudPullTime = Date.now();
  try {
    await syncToFirestore(dbInstance, undefined, { syncDocuments: options?.syncDocuments ?? false });
  } catch (err) {
    console.warn('saveDbAsync Firestore sync warning:', err);
  }
  lastCloudPullTime = Date.now();
}

export async function saveDbUserAsync(
  userId: string,
  options?: { syncDocuments?: boolean; onlyDocId?: string }
): Promise<void> {
  if (!dbInstance) return;
  migrateLocalUploadsToDataUrl(dbInstance);
  saveLocalFileOnly();
  lastCloudPullTime = Date.now();
  try {
    await syncToFirestore(dbInstance, userId, options);
  } catch (err) {
    console.warn('saveDbUserAsync Firestore sync warning:', err);
  }
  lastCloudPullTime = Date.now();
}

function queryRowsAsObjects(db: Database, sql: string, params: any[] = []): Record<string, any>[] {
  try {
    const res = params.length > 0 ? db.exec(sql, params) : db.exec(sql);
    if (!res || res.length === 0) return [];
    const { columns, values } = res[0];
    return values.map((row) => {
      const obj: Record<string, any> = {};
      columns.forEach((col, i) => {
        obj[col] = row[i] === undefined ? null : row[i];
      });
      return obj;
    });
  } catch {
    return [];
  }
}

function normalizePhone(raw: any): string {
  if (!raw) return '';
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const normalized = String(raw).replace(/[০-৯]/g, (d) => String(bnDigits.indexOf(d)));
  let clean = normalized.replace(/[^\d]/g, '');
  if (clean.startsWith('880') && clean.length >= 13) {
    clean = clean.slice(3);
  }
  if (!clean.startsWith('0') && clean.length === 10 && clean.startsWith('1')) {
    clean = '0' + clean;
  }
  return /^01[3-9]\d{8}$/.test(clean) ? clean : '';
}

function isPlaceholder(val: any): boolean {
  if (val === null || val === undefined) return true;
  const s = String(val).trim();
  if (!s) return true;
  const placeholders = new Set([
    '—', '-', '--', 'N/A', 'n/a', 'null', 'undefined', 'unknown',
    'সম্মানিত গ্রাহক', 'Valued Customer', 'গ্রাহক'
  ]);
  return placeholders.has(s);
}

function cleanText(val: any): string | null {
  if (val === null || val === undefined) return null;
  let s = String(val).trim();
  // Strip leading em-dash corruption like "—রায়হান" -> "রায়হান"
  s = s.replace(/^—+/, '').trim();
  if (!s || isPlaceholder(s)) return null;
  return s;
}

function pickReal(...vals: any[]): string | null {
  for (const v of vals) {
    const c = cleanText(v);
    if (c !== null) return c;
  }
  return null;
}

export async function syncToFirestore(
  db: Database,
  targetUserId?: string,
  options?: { syncDocuments?: boolean; onlyDocId?: string }
): Promise<void> {
  if (Date.now() < firestoreQuotaBlockedUntil) return;
  const fsDb = getFirestoreInstance();
  if (!fsDb) return;

  const shouldSyncDocs = Boolean(options?.syncDocuments || options?.onlyDocId);

  isSyncingToCloud = true;
  try {
    // Map user_id -> valid BD phone
    const allUsers = queryRowsAsObjects(db, `SELECT id, phone, plain_password FROM users`);
    const userPhoneMap = new Map<string, string>();
    for (const u of allUsers) {
      const p = normalizePhone(u.phone);
      if (u.id && p) userPhoneMap.set(String(u.id), p);
    }

    const writePromises: Promise<any>[] = [];
    const now = new Date().toISOString();

    const queueWrite = (colName: string, docId: string, data: Record<string, any>) => {
      if (!docId || docId.length > 120) return;
      writePromises.push(
        setDoc(
          doc(fsDb, colName, docId),
          {
            ...data,
            _syncedAt: now,
          },
          { merge: true }
        ).catch((err) => {
          if (isQuotaError(err)) {
            firestoreQuotaBlockedUntil = Date.now() + 120_000;
          }
          throw err;
        })
      );
    };

    // 1. Users (canonical u_{phone} for customers to halve Firestore write quota)
    const users = targetUserId
      ? queryRowsAsObjects(db, `SELECT * FROM users WHERE id = ?`, [targetUserId])
      : queryRowsAsObjects(db, `SELECT * FROM users`);
    for (const row of users) {
      const docId = String(row.id || '').trim();
      if (!docId) continue;
      const phone = normalizePhone(row.phone);
      const payload = {
        ...row,
        userId: docId,
        phone: phone || row.phone || '',
        plainPassword: row.plain_password || '',
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
      const targetDocId = phone && row.role === 'CUSTOMER' ? `u_${phone}` : docId;
      queueWrite('users', targetDocId, payload);
    }

    // 2. Customer Profiles (canonical u_{phone} when phone exists; skip huge photo_url if not targetUserId)
    const profiles = targetUserId
      ? queryRowsAsObjects(db, `SELECT * FROM customer_profiles WHERE user_id = ?`, [targetUserId])
      : queryRowsAsObjects(db, `SELECT * FROM customer_profiles`);
    for (const row of profiles) {
      const userId = String(row.user_id || '').trim();
      if (!userId) continue;
      const phone = userPhoneMap.get(userId) || '';
      const payload: Record<string, any> = {
        id: row.id,
        user_id: userId,
        userId,
        phone,
        full_name: cleanText(row.full_name) || 'সম্মানিত গ্রাহক',
        fullName: cleanText(row.full_name) || 'সম্মানিত গ্রাহক',
        nid_number: cleanText(row.nid_number) || '',
        nidNumber: cleanText(row.nid_number) || '',
        date_of_birth: cleanText(row.date_of_birth) || '',
        dateOfBirth: cleanText(row.date_of_birth) || '',
        address: cleanText(row.address) || '',
        district: cleanText(row.district) || '',
        upazila: cleanText(row.upazila) || '',
        occupation: cleanText(row.occupation) || '',
        monthly_income: Number(row.monthly_income || 0),
        monthlyIncome: Number(row.monthly_income || 0),
        monthly_expenses: Number(row.monthly_expenses || 0),
        monthlyExpenses: Number(row.monthly_expenses || 0),
        existing_loans: cleanText(row.existing_loans) || 'কোনো ঋণ নেই',
        existingLoans: cleanText(row.existing_loans) || 'কোনো ঋণ নেই',
        nominee_name: cleanText(row.nominee_name) || '',
        nomineeName: cleanText(row.nominee_name) || '',
        nominee_relationship: cleanText(row.nominee_relationship) || '',
        nomineeRelationship: cleanText(row.nominee_relationship) || '',
        nominee_phone: cleanText(row.nominee_phone) || '',
        nomineePhone: cleanText(row.nominee_phone) || '',
        nominee_nid: cleanText(row.nominee_nid) || '',
        nomineeNid: cleanText(row.nominee_nid) || '',
        created_at: row.created_at,
        createdAt: row.created_at,
        updated_at: row.updated_at,
        updatedAt: row.updated_at,
      };
      if (targetUserId && row.photo_url && String(row.photo_url).length < 900000) {
        payload.photo_url = row.photo_url;
        payload.photoUrl = row.photo_url;
      }
      queueWrite('customerProfiles', phone ? `u_${phone}` : userId, payload);
    }

    // 3. Accounts (canonical acc_{phone} when phone exists)
    const accounts = targetUserId
      ? queryRowsAsObjects(db, `SELECT * FROM accounts WHERE user_id = ?`, [targetUserId])
      : queryRowsAsObjects(db, `SELECT * FROM accounts`);
    for (const row of accounts) {
      const docId = String(row.id || '').trim();
      const userId = String(row.user_id || '').trim();
      if (!docId || !userId) continue;
      const phone = userPhoneMap.get(userId) || '';
      const payload = {
        ...row,
        userId,
        phone,
        accountNumber: row.account_number,
        availableBalance: Number(row.available_balance || 0),
        lockedSavingsBalance: Number(row.locked_savings_balance || 0),
        cardNumber: row.card_number || null,
        cardExpiry: row.card_expiry || null,
        cardCvv: row.card_cvv || null,
        cardHolderName: row.card_holder_name || null,
        cardTier: row.card_tier || 'world',
        cardTheme: row.card_theme || 'obsidian',
        cardNameUnlocked: Boolean(row.card_name_unlocked),
        createdAt: row.created_at,
      };
      queueWrite('accounts', phone ? `acc_${phone}` : docId, payload);
    }

    // 4. Savings
    const savingsRows = targetUserId
      ? queryRowsAsObjects(db, `SELECT * FROM savings WHERE user_id = ?`, [targetUserId])
      : queryRowsAsObjects(db, `SELECT * FROM savings`);
    for (const row of savingsRows) {
      const docId = String(row.id || '').trim();
      if (!docId) continue;
      queueWrite('savings', docId, {
        ...row,
        userId: row.user_id,
        phone: userPhoneMap.get(String(row.user_id)) || '',
      });
    }

    // 5. Loan Applications (canonical app_{phone} when phone exists)
    const apps = targetUserId
      ? queryRowsAsObjects(db, `SELECT * FROM loan_applications WHERE user_id = ?`, [targetUserId])
      : queryRowsAsObjects(db, `SELECT * FROM loan_applications`);
    for (const row of apps) {
      const docId = String(row.id || '').trim();
      const userId = String(row.user_id || '').trim();
      if (!docId || !userId) continue;
      const phone = userPhoneMap.get(userId) || '';
      const payload: Record<string, any> = {
        ...row,
        userId,
        phone,
        applicationNumber: row.application_number,
        requestedAmount: Number(row.requested_amount || 0),
        approvedAmount: row.approved_amount !== null ? Number(row.approved_amount) : null,
        tenureMonths: Number(row.tenure_months || 12),
        purposeDetails: row.purpose_details || '',
        savingsRequired: Number(row.savings_required || 0),
        applicationFee: Number(row.application_fee || 0),
        feePaymentMethod: row.fee_payment_method || null,
        feeTransactionId: row.fee_transaction_id || null,
        feePaidAt: row.fee_paid_at || null,
        feePaymentStatus: row.fee_payment_status || 'PENDING',
        submittedAt: row.submitted_at,
        updatedAt: row.updated_at,
      };
      if (row.fee_screenshot_path && String(row.fee_screenshot_path).length > 900000) {
        delete payload.fee_screenshot_path;
      } else if (row.fee_screenshot_path) {
        payload.feeScreenshotPath = row.fee_screenshot_path;
      }
      queueWrite('loanApplications', phone ? `app_${phone}` : docId, payload);
    }

    // 6. Loan Documents (ONLY when explicitly requested for a doc/user upload so quota is never burned)
    if (shouldSyncDocs) {
      const docs = options?.onlyDocId
        ? queryRowsAsObjects(db, `SELECT * FROM loan_documents WHERE id = ?`, [options.onlyDocId])
        : targetUserId
          ? queryRowsAsObjects(db, `SELECT * FROM loan_documents WHERE user_id = ?`, [targetUserId])
          : [];
      for (const row of docs) {
        const docId = String(row.id || '').trim();
        if (!docId) continue;
        if (row.file_path && String(row.file_path).length > 950000) continue;
        const userId = String(row.user_id || '').trim();
        const phone = userPhoneMap.get(userId) || '';
        const payload = {
          ...row,
          applicationId: row.application_id,
          userId,
          phone,
          documentType: row.document_type,
          fileName: row.file_name,
          filePath: row.file_path,
          fileSize: Number(row.file_size || 0),
          mimeType: row.mime_type || 'image/jpeg',
          verificationStatus: row.verification_status || 'PENDING',
          createdAt: row.created_at,
        };
        const targetKey = phone && row.document_type ? `doc_${phone}_${row.document_type}` : docId;
        queueWrite('loanDocuments', targetKey, payload);
      }
    }

    // 7. Disbursement Requests
    const disbs = targetUserId
      ? queryRowsAsObjects(db, `SELECT * FROM loan_disbursement_requests WHERE user_id = ?`, [targetUserId])
      : queryRowsAsObjects(db, `SELECT * FROM loan_disbursement_requests`);
    for (const row of disbs) {
      const docId = String(row.id || '').trim();
      if (!docId) continue;
      queueWrite('disbursementRequests', docId, {
        ...row,
        userId: row.user_id,
        phone: userPhoneMap.get(String(row.user_id)) || '',
      });
    }

    if (writePromises.length > 0) {
      // Never block HTTP endpoints longer than 2.5s waiting for Firestore SDK backoff
      await withTimeout(Promise.allSettled(writePromises), 2500);
    }
  } catch (err) {
    if (isQuotaError(err)) {
      firestoreQuotaBlockedUntil = Date.now() + 120_000;
    }
    console.warn('syncToFirestore error:', err);
  } finally {
    isSyncingToCloud = false;
    lastCloudPullTime = Date.now();
  }
}

export async function syncFromFirestore(db: Database, force = false, includeDocs = false): Promise<void> {
  if (isSyncingFromCloud || isSyncingToCloud) return;
  if (Date.now() < firestoreQuotaBlockedUntil) return;
  if (!force && Date.now() - lastCloudPullTime < 5000) return;

  const fsDb = getFirestoreInstance();
  if (!fsDb) return;

  isSyncingFromCloud = true;
  try {
    lastCloudPullTime = Date.now();
    const fetchSnap = async (colName: string) => {
      const res = await withTimeout(getDocs(collection(fsDb, colName)), 6000);
      if (res.error && isQuotaError(res.error)) {
        firestoreQuotaBlockedUntil = Date.now() + 120_000;
      }
      return res.value || null;
    };

    // Build canonical user mappings from existing SQLite + Firestore users so u_{phone} and usr-cust-* never collide or spawn phantom rows
    const phoneToUserId = new Map<string, string>();
    const aliasToUserId = new Map<string, string>();

    const localUsers = queryRowsAsObjects(db, `SELECT id, phone FROM users`);
    for (const u of localUsers) {
      const p = normalizePhone(u.phone);
      if (u.id && p) {
        phoneToUserId.set(p, String(u.id));
        aliasToUserId.set(String(u.id), String(u.id));
        aliasToUserId.set(`u_${p}`, String(u.id));
      }
    }

    // 1. Users
    const usersSnap = await fetchSnap('users');
    const rawUserDocs: Array<{ docId: string; data: any; phone: string }> = [];
    if (usersSnap) {
      usersSnap.forEach((docSnap) => {
        const d = docSnap.data();
        if (!d) return;
        const phone = normalizePhone(d.phone || docSnap.id.replace(/^u_/, ''));
        if (!phone && d.role !== 'SUPER_ADMIN') return;
        rawUserDocs.push({ docId: docSnap.id, data: d, phone });
        // Prefer canonical usr-cust-* ID over u_{phone}
        const candidateId = String(d.id || d.userId || docSnap.id).trim();
        if (phone) {
          const existingMapped = phoneToUserId.get(phone);
          if (!existingMapped || (existingMapped.startsWith('u_') && candidateId.startsWith('usr-'))) {
            phoneToUserId.set(phone, candidateId);
          }
        }
      });
    }

    for (const { docId, data: d, phone } of rawUserDocs) {
      const canonicalId = (phone && phoneToUserId.get(phone)) || String(d.id || docId).trim();
      if (!canonicalId) continue;
      aliasToUserId.set(docId, canonicalId);
      if (d.id) aliasToUserId.set(String(d.id), canonicalId);
      if (phone) aliasToUserId.set(`u_${phone}`, canonicalId);

      const existingRows = phone
        ? queryRowsAsObjects(db, `SELECT * FROM users WHERE id = ? OR phone = ? LIMIT 1`, [canonicalId, phone])
        : queryRowsAsObjects(db, `SELECT * FROM users WHERE id = ? LIMIT 1`, [canonicalId]);
      const existing = existingRows[0];

      const finalHash = (d.password_hash && String(d.password_hash).trim()) ? d.password_hash : (existing?.password_hash || '');
      const finalPlain = pickReal(d.plain_password, d.plainPassword, existing?.plain_password) || null;
      const finalPhone = phone || existing?.phone || d.phone;
      if (!finalPhone) continue;

      if (existing) {
        db.run(
          `UPDATE users SET
            email = COALESCE(?, email),
            password_hash = CASE WHEN ? != '' THEN ? ELSE password_hash END,
            plain_password = COALESCE(?, plain_password),
            status = COALESCE(?, status),
            updated_at = ?
           WHERE id = ?`,
          [
            d.email || null,
            finalHash,
            finalHash,
            finalPlain,
            d.status || null,
            d.updated_at || d.updatedAt || existing.updated_at || new Date().toISOString(),
            existing.id,
          ]
        );
      } else {
        db.run(
          `INSERT OR IGNORE INTO users (id, phone, email, password_hash, plain_password, role, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            canonicalId,
            finalPhone,
            d.email || null,
            finalHash,
            finalPlain,
            d.role || 'CUSTOMER',
            d.status || 'ACTIVE',
            d.created_at || d.createdAt || new Date().toISOString(),
            d.updated_at || d.updatedAt || new Date().toISOString(),
          ]
        );
      }
    }

    // Helper to resolve canonical SQLite userId from any Firestore record
    const resolveUserId = (rawUid: any, rawPhone: any, docId?: string): string => {
      const p = normalizePhone(rawPhone) || (docId ? normalizePhone(docId.replace(/^(u_|acc_|app_)/, '')) : '');
      if (p && phoneToUserId.has(p)) return phoneToUserId.get(p)!;
      const uid = String(rawUid || '').trim();
      if (uid && aliasToUserId.has(uid)) return aliasToUserId.get(uid)!;
      if (uid.startsWith('usr-') || (p && uid === `u_${p}`)) return uid;
      return p ? `u_${p}` : '';
    };

    // 2. Customer Profiles
    const profSnap = await fetchSnap('customerProfiles');
    if (profSnap) profSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!d) return;
      const phone = normalizePhone(d.phone) || normalizePhone(docSnap.id.replace(/^u_/, ''));
      const userId = resolveUserId(d.user_id || d.userId, phone, docSnap.id);
      if (!userId) return;

      const existing = queryRowsAsObjects(db, `SELECT * FROM customer_profiles WHERE user_id = ? LIMIT 1`, [userId])[0] || {};

      // Prefer real non-placeholder values (ignoring defaults like 'Bangladesh'/'Dhaka'/'Sadar'/'General' if real value exists)
      const pickAddressField = (a: any, b: any, generic: string, fallback: string) => {
        const ca = cleanText(a);
        const cb = cleanText(b);
        if (ca && ca !== generic) return ca;
        if (cb && cb !== generic) return cb;
        return ca || cb || fallback;
      };

      const finalName = pickReal(d.full_name, d.fullName, existing.full_name) || 'সম্মানিত গ্রাহক';
      const finalNid = pickReal(d.nid_number, d.nidNumber, existing.nid_number) || '—';
      const finalDob = pickReal(d.date_of_birth, d.dateOfBirth, existing.date_of_birth) || '1990-01-01';
      const finalAddr = pickAddressField(d.address, existing.address, 'Bangladesh', 'Bangladesh');
      const finalDist = pickAddressField(d.district, existing.district, 'Dhaka', 'Dhaka');
      const finalUpa = pickAddressField(d.upazila, existing.upazila, 'Sadar', 'Sadar');
      const finalOcc = pickAddressField(d.occupation, existing.occupation, 'General', 'General');
      const finalIncome = Number(d.monthly_income ?? d.monthlyIncome ?? existing.monthly_income ?? 20000);
      const finalExpenses = Number(d.monthly_expenses ?? d.monthlyExpenses ?? existing.monthly_expenses ?? 0);
      const finalLoans = pickReal(d.existing_loans, d.existingLoans, existing.existing_loans) || 'কোনো ঋণ নেই';
      const finalPhoto = d.photo_url || d.photoUrl || existing.photo_url || null;
      const finalNomName = pickReal(d.nominee_name, d.nomineeName, existing.nominee_name);
      const finalNomRel = pickReal(d.nominee_relationship, d.nomineeRelationship, existing.nominee_relationship);
      const finalNomPhone = pickReal(d.nominee_phone, d.nomineePhone, existing.nominee_phone);
      const finalNomNid = pickReal(d.nominee_nid, d.nomineeNid, existing.nominee_nid);
      const finalCreated = existing.created_at || d.created_at || d.createdAt || new Date().toISOString();
      const finalUpdated = d.updated_at || d.updatedAt || existing.updated_at || new Date().toISOString();

      if (existing.id) {
        db.run(
          `UPDATE customer_profiles SET
            full_name = ?, nid_number = ?, date_of_birth = ?, address = ?, district = ?, upazila = ?,
            occupation = ?, monthly_income = ?, monthly_expenses = ?, existing_loans = ?, photo_url = ?,
            nominee_name = ?, nominee_relationship = ?, nominee_phone = ?, nominee_nid = ?, updated_at = ?
           WHERE user_id = ?`,
          [
            finalName, finalNid, finalDob, finalAddr, finalDist, finalUpa,
            finalOcc, finalIncome, finalExpenses, finalLoans, finalPhoto,
            finalNomName, finalNomRel, finalNomPhone, finalNomNid, finalUpdated, userId
          ]
        );
      } else {
        db.run(
          `INSERT OR IGNORE INTO customer_profiles (
            id, user_id, full_name, nid_number, date_of_birth, address, district, upazila,
            occupation, monthly_income, monthly_expenses, existing_loans, photo_url,
            nominee_name, nominee_relationship, nominee_phone, nominee_nid, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            d.id && !String(d.id).startsWith('u_') ? d.id : `prof-${userId}`,
            userId,
            finalName, finalNid, finalDob, finalAddr, finalDist, finalUpa,
            finalOcc, finalIncome, finalExpenses, finalLoans, finalPhoto,
            finalNomName, finalNomRel, finalNomPhone, finalNomNid, finalCreated, finalUpdated
          ]
        );
      }
    });

    // 3. Accounts
    const accSnap = await fetchSnap('accounts');
    if (accSnap) accSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!d) return;
      const phone = normalizePhone(d.phone) || normalizePhone(docSnap.id.replace(/^acc_/, ''));
      const userId = resolveUserId(d.user_id || d.userId, phone, docSnap.id);
      if (!userId) return;

      const existing = queryRowsAsObjects(db, `SELECT * FROM accounts WHERE user_id = ? LIMIT 1`, [userId])[0];
      const accNum = d.account_number || d.accountNumber || existing?.account_number || `TF-${Date.now().toString().slice(-8)}`;
      const avail = Number(d.available_balance ?? d.availableBalance ?? existing?.available_balance ?? 0);
      const locked = Number(d.locked_savings_balance ?? d.lockedSavingsBalance ?? existing?.locked_savings_balance ?? 0);
      const cardNumber = d.card_number ?? d.cardNumber ?? existing?.card_number ?? null;
      const cardExpiry = d.card_expiry ?? d.cardExpiry ?? existing?.card_expiry ?? null;
      const cardCvv = d.card_cvv ?? d.cardCvv ?? existing?.card_cvv ?? null;
      const cardHolderName = d.card_holder_name ?? d.cardHolderName ?? existing?.card_holder_name ?? null;
      const cardTier = d.card_tier ?? d.cardTier ?? existing?.card_tier ?? 'world';
      const cardTheme = d.card_theme ?? d.cardTheme ?? existing?.card_theme ?? 'obsidian';
      const cardNameUnlocked = (d.card_name_unlocked ?? d.cardNameUnlocked ?? existing?.card_name_unlocked) ? 1 : 0;

      if (existing) {
        db.run(
          `UPDATE accounts SET available_balance = ?, locked_savings_balance = ?, status = ?,
           card_number = ?, card_expiry = ?, card_cvv = ?, card_holder_name = ?,
           card_tier = ?, card_theme = ?, card_name_unlocked = ? WHERE id = ?`,
          [avail, locked, d.status || existing.status || 'ACTIVE', cardNumber, cardExpiry, cardCvv, cardHolderName, cardTier, cardTheme, cardNameUnlocked, existing.id]
        );
      } else {
        db.run(
          `INSERT OR IGNORE INTO accounts (
            id, account_number, user_id, account_type, currency, available_balance, locked_savings_balance, status,
            card_number, card_expiry, card_cvv, card_holder_name, card_tier, card_theme, card_name_unlocked, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            d.id && !String(d.id).startsWith('acc_') ? d.id : `acc-${userId}`,
            accNum,
            userId,
            d.account_type || 'MICRO_SAVINGS',
            d.currency || 'BDT',
            avail,
            locked,
            d.status || 'ACTIVE',
            cardNumber, cardExpiry, cardCvv, cardHolderName, cardTier, cardTheme, cardNameUnlocked,
            d.created_at || d.createdAt || new Date().toISOString(),
          ]
        );
      }
    });

    // 4. Savings
    const savSnap = await fetchSnap('savings');
    if (savSnap) savSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!d) return;
      const userId = resolveUserId(d.user_id || d.userId, d.phone, docSnap.id);
      if (!userId) return;
      const existing = queryRowsAsObjects(db, `SELECT * FROM savings WHERE user_id = ? LIMIT 1`, [userId])[0];
      if (existing) {
        db.run(
          `UPDATE savings SET required_savings = ?, paid_savings = ?, remaining_savings = ?, updated_at = ? WHERE id = ?`,
          [
            Number(d.required_savings ?? existing.required_savings ?? 10000),
            Number(d.paid_savings ?? existing.paid_savings ?? 0),
            Number(d.remaining_savings ?? existing.remaining_savings ?? 10000),
            d.updated_at || new Date().toISOString(),
            existing.id,
          ]
        );
      } else {
        db.run(
          `INSERT OR IGNORE INTO savings (
            id, user_id, account_id, required_savings, paid_savings, remaining_savings, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            d.id || `sav-${userId}`,
            userId,
            d.account_id || '',
            Number(d.required_savings || 10000),
            Number(d.paid_savings || 0),
            Number(d.remaining_savings || 10000),
            d.updated_at || new Date().toISOString(),
          ]
        );
      }
    });

    // 5. Loan Applications
    const allowedAppStatuses = new Set([
      'DRAFT', 'SUBMITTED', 'UNDER_VERIFICATION', 'MORE_INFORMATION_REQUIRED', 'APPROVED', 'REJECTED', 'CANCELLED',
    ]);
    const appSnap = await fetchSnap('loanApplications');
    if (appSnap) appSnap.forEach((docSnap) => {
      try {
        const d = docSnap.data();
        if (!d) return;
        const phone = normalizePhone(d.phone) || normalizePhone(docSnap.id.replace(/^app_/, ''));
        const userId = resolveUserId(d.user_id || d.userId, phone, docSnap.id);
        // Skip corrupt phantom IDs like app_usrcust...
        if (!userId || docSnap.id.includes('usrcust') || docSnap.id.includes('apptf')) return;

        const id = String(d.id || docSnap.id).trim();
        const appNum = d.application_number || d.applicationNumber || '';

        const existing =
          queryRowsAsObjects(db, `SELECT * FROM loan_applications WHERE id = ? LIMIT 1`, [id])[0] ||
          (appNum ? queryRowsAsObjects(db, `SELECT * FROM loan_applications WHERE application_number = ? LIMIT 1`, [appNum])[0] : undefined) ||
          (docSnap.id.startsWith('app_') ? queryRowsAsObjects(db, `SELECT * FROM loan_applications WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 1`, [userId])[0] : undefined) ||
          {};

        const targetId = existing.id || id;
        const targetAppNum = existing.application_number || appNum || `APP-${new Date().getFullYear()}-${String(targetId).slice(-4)}`;
        const reqAmt = Number(d.requested_amount ?? d.requestedAmount ?? existing.requested_amount ?? 50000);
        const defaultFee = reqAmt > 500000 ? 6690 : 3390;
        const rawStatus = String(d.status || existing.status || 'SUBMITTED').trim().toUpperCase();
        const safeStatus = allowedAppStatuses.has(rawStatus) ? rawStatus : 'SUBMITTED';

        const feeTrx = pickReal(d.fee_transaction_id, d.feeTransactionId, existing.fee_transaction_id);
        const feeShot = d.fee_screenshot_path || d.feeScreenshotPath || existing.fee_screenshot_path || null;
        const feeStatus = d.fee_payment_status || d.feePaymentStatus || existing.fee_payment_status || (feeTrx || feeShot ? 'SUBMITTED' : 'PENDING');

        if (existing.id) {
          db.run(
            `UPDATE loan_applications SET
              requested_amount = ?, approved_amount = ?, tenure_months = ?,
              purpose = ?, purpose_details = ?, status = ?,
              rejection_reason = COALESCE(?, rejection_reason),
              officer_notes = COALESCE(?, officer_notes),
              more_info_notes = COALESCE(?, more_info_notes),
              updated_at = ?, savings_required = ?, application_fee = ?,
              fee_payment_method = COALESCE(?, fee_payment_method),
              fee_transaction_id = COALESCE(?, fee_transaction_id),
              fee_screenshot_path = COALESCE(?, fee_screenshot_path),
              fee_paid_at = COALESCE(?, fee_paid_at),
              fee_payment_status = ?
             WHERE id = ?`,
            [
              reqAmt,
              d.approved_amount ?? d.approvedAmount ?? existing.approved_amount ?? null,
              Number(d.tenure_months ?? d.tenureMonths ?? existing.tenure_months ?? 12),
              d.purpose || existing.purpose || 'Business',
              d.purpose_details || d.purposeDetails || existing.purpose_details || '',
              safeStatus,
              d.rejection_reason || null,
              d.officer_notes || null,
              d.more_info_notes || null,
              d.updated_at || d.updatedAt || existing.updated_at || new Date().toISOString(),
              Number(d.savings_required ?? d.savingsRequired ?? existing.savings_required ?? 0),
              Number(d.application_fee ?? d.applicationFee ?? existing.application_fee ?? defaultFee),
              d.fee_payment_method || d.feePaymentMethod || null,
              feeTrx,
              feeShot,
              d.fee_paid_at || d.feePaidAt || null,
              feeStatus,
              existing.id,
            ]
          );
        } else {
          db.run(
            `INSERT OR IGNORE INTO loan_applications (
              id, application_number, user_id, requested_amount, approved_amount, tenure_months,
              purpose, purpose_details, status, rejection_reason, officer_notes, more_info_notes,
              submitted_at, updated_at, savings_required, application_fee, fee_payment_method,
              fee_transaction_id, fee_screenshot_path, fee_paid_at, fee_payment_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              targetId,
              targetAppNum,
              userId,
              reqAmt,
              d.approved_amount ?? d.approvedAmount ?? null,
              Number(d.tenure_months ?? d.tenureMonths ?? 12),
              d.purpose || 'Business',
              d.purpose_details || d.purposeDetails || '',
              safeStatus,
              d.rejection_reason || null,
              d.officer_notes || null,
              d.more_info_notes || null,
              d.submitted_at || d.submittedAt || new Date().toISOString(),
              d.updated_at || d.updatedAt || new Date().toISOString(),
              Number(d.savings_required ?? d.savingsRequired ?? 0),
              Number(d.application_fee ?? d.applicationFee ?? defaultFee),
              d.fee_payment_method || d.feePaymentMethod || null,
              feeTrx,
              feeShot,
              d.fee_paid_at || d.feePaidAt || null,
              feeStatus,
            ]
          );
        }
      } catch (rowErr) {
        console.warn('Skipping malformed loanApplication row during syncFromFirestore:', rowErr);
      }
    });

    // 6. Loan Documents (Real Uploaded Photos / Base64 Data URLs - throttled to avoid re-downloading 20MB+ every few seconds)
    const shouldFetchDocs = includeDocs || Date.now() - lastDocsPullTime > 60000;
    const docSnapList = shouldFetchDocs ? await fetchSnap('loanDocuments') : null;
    if (docSnapList) {
      lastDocsPullTime = Date.now();
    }
    if (docSnapList) docSnapList.forEach((docSnap) => {
      const d = docSnap.data();
      if (!d) return;
      const docType = d.document_type || d.documentType;
      const filePath = d.file_path || d.filePath;
      if (!docType || !filePath) return;

      const phone = normalizePhone(d.phone);
      const userId = resolveUserId(d.user_id || d.userId, phone);
      const appId = d.application_id || d.applicationId || (userId ? `app-pending-${userId}` : '');
      const id = String(d.id || docSnap.id).trim();
      const createdAt = d.created_at || d.createdAt || new Date().toISOString();

      // Avoid duplicates for the same user + documentType; keep whichever is newer
      const existing = userId
        ? queryRowsAsObjects(db, `SELECT id, created_at FROM loan_documents WHERE user_id = ? AND document_type = ? LIMIT 1`, [userId, docType])[0]
        : queryRowsAsObjects(db, `SELECT id, created_at FROM loan_documents WHERE id = ? LIMIT 1`, [id])[0];

      if (existing) {
        if (!existing.created_at || createdAt >= existing.created_at) {
          db.run(
            `UPDATE loan_documents SET
              application_id = COALESCE(NULLIF(?, ''), application_id),
              file_name = ?, file_path = ?, file_size = ?, mime_type = ?,
              verification_status = COALESCE(?, verification_status), created_at = ?
             WHERE id = ?`,
            [
              appId,
              d.file_name || d.fileName || `${docType}.jpg`,
              filePath,
              Number(d.file_size || d.fileSize || filePath.length || 0),
              d.mime_type || d.mimeType || 'image/jpeg',
              d.verification_status || d.verificationStatus || 'PENDING',
              createdAt,
              existing.id,
            ]
          );
        }
      } else {
        db.run(
          `INSERT OR IGNORE INTO loan_documents (
            id, application_id, user_id, document_type, file_name, file_path,
            file_size, mime_type, verification_status, verified_by, verified_at, rejection_notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            appId,
            userId || null,
            docType,
            d.file_name || d.fileName || `${docType}.jpg`,
            filePath,
            Number(d.file_size || d.fileSize || filePath.length || 0),
            d.mime_type || d.mimeType || 'image/jpeg',
            d.verification_status || d.verificationStatus || 'PENDING',
            d.verified_by || null,
            d.verified_at || null,
            d.rejection_notes || null,
            createdAt,
          ]
        );
      }

      if (userId && (docType === 'APPLICANT_PHOTO' || docType === 'BORROWER_PHOTO')) {
        db.run(`UPDATE customer_profiles SET photo_url = COALESCE(NULLIF(photo_url, ''), ?) WHERE user_id = ?`, [filePath, userId]);
      }
      if (userId && docType === 'FEE_PAYMENT_SCREENSHOT') {
        db.run(`UPDATE loan_applications SET fee_screenshot_path = COALESCE(NULLIF(fee_screenshot_path, ''), ?) WHERE user_id = ?`, [filePath, userId]);
      }
    });

    // 7. Disbursement Requests
    const disbSnap = await fetchSnap('disbursementRequests');
    if (disbSnap) disbSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!d) return;
      const id = d.id || docSnap.id;
      const userId = resolveUserId(d.user_id || d.userId, d.phone, docSnap.id);
      if (!id || !userId) return;
      db.run(
        `INSERT OR REPLACE INTO loan_disbursement_requests (
          id, user_id, account_id, application_id, bank_name, branch_name,
          bank_account_number, account_holder_name, routing_number, cheque_number,
          amount, required_savings, savings_deposited, status, created_at, disbursed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          d.account_id || '',
          d.application_id || null,
          d.bank_name || d.bankName || '',
          d.branch_name || d.branchName || '',
          d.bank_account_number || d.bankAccountNumber || '',
          d.account_holder_name || d.accountHolderName || '',
          d.routing_number || null,
          d.cheque_number || d.chequeNumber || '',
          Number(d.amount || 0),
          Number(d.required_savings ?? d.requiredSavings ?? 0),
          Number(d.savings_deposited ?? d.savingsDeposited ?? 0),
          d.status || 'PENDING_SAVINGS',
          d.created_at || d.createdAt || new Date().toISOString(),
          d.disbursed_at || null,
        ]
      );
    });

    saveLocalFileOnly();
  } catch (err) {
    console.warn('syncFromFirestore warning:', err);
  } finally {
    isSyncingFromCloud = false;
  }
}

export async function clearCloudFirestoreData(): Promise<void> {
  const fsDb = getFirestoreInstance();
  if (!fsDb) return;
  try {
    const collections = [
      'users',
      'customerProfiles',
      'accounts',
      'savings',
      'loanApplications',
      'loanDocuments',
      'disbursementRequests',
    ];
    for (const colName of collections) {
      const snap = await getDocs(collection(fsDb, colName));
      const deletes: Promise<any>[] = [];
      snap.forEach((d) => {
        if (colName === 'users' && d.id === 'usr-admin-anwar') return;
        deletes.push(deleteDoc(doc(fsDb, colName, d.id)));
      });
      await Promise.allSettled(deletes);
    }
  } catch (err) {
    console.warn('clearCloudFirestoreData warning:', err);
  }
}

function initializeSchema(db: Database): void {
  // 1. Users
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      phone TEXT UNIQUE NOT NULL,
      email TEXT,
      password_hash TEXT NOT NULL,
      plain_password TEXT,
      role TEXT NOT NULL CHECK(role IN ('SUPER_ADMIN', 'LOAN_OFFICER', 'FINANCE_OFFICER', 'SUPPORT', 'CUSTOMER')),
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'SUSPENDED', 'PENDING')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // 2. Customer Profiles
  db.run(`
    CREATE TABLE IF NOT EXISTS customer_profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      nid_number TEXT NOT NULL,
      date_of_birth TEXT,
      address TEXT NOT NULL,
      district TEXT NOT NULL,
      upazila TEXT NOT NULL,
      occupation TEXT NOT NULL,
      monthly_income REAL NOT NULL,
      monthly_expenses REAL DEFAULT 0,
      existing_loans TEXT,
      photo_url TEXT,
      nominee_name TEXT,
      nominee_relationship TEXT,
      nominee_phone TEXT,
      nominee_nid TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // 3. Accounts
  db.run(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      account_number TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      account_type TEXT NOT NULL DEFAULT 'MICRO_SAVINGS',
      currency TEXT NOT NULL DEFAULT 'BDT',
      available_balance REAL NOT NULL DEFAULT 0,
      locked_savings_balance REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'FROZEN', 'CLOSED')),
      created_at TEXT NOT NULL
    );
  `);

  // 4. Loan Applications
  db.run(`
    CREATE TABLE IF NOT EXISTS loan_applications (
      id TEXT PRIMARY KEY,
      application_number TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      requested_amount REAL NOT NULL,
      approved_amount REAL,
      tenure_months INTEGER NOT NULL,
      purpose TEXT NOT NULL,
      purpose_details TEXT,
      status TEXT NOT NULL DEFAULT 'SUBMITTED',
      rejection_reason TEXT,
      officer_notes TEXT,
      more_info_notes TEXT,
      submitted_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      savings_required REAL DEFAULT 0,
      application_fee REAL DEFAULT 3390,
      fee_payment_method TEXT,
      fee_transaction_id TEXT,
      fee_screenshot_path TEXT,
      fee_paid_at TEXT,
      fee_payment_status TEXT DEFAULT 'PENDING'
    );
  `);

  // 5. Loan Documents (No FK constraint so documents are never rejected)
  db.run(`
    CREATE TABLE IF NOT EXISTS loan_documents (
      id TEXT PRIMARY KEY,
      application_id TEXT NOT NULL,
      user_id TEXT,
      document_type TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'PENDING',
      verified_by TEXT,
      verified_at TEXT,
      rejection_notes TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // 6. Loans
  db.run(`
    CREATE TABLE IF NOT EXISTS loans (
      id TEXT PRIMARY KEY,
      loan_number TEXT UNIQUE NOT NULL,
      application_id TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      account_id TEXT NOT NULL,
      principal_amount REAL NOT NULL,
      total_payable REAL NOT NULL,
      tenure_months INTEGER NOT NULL,
      monthly_installment REAL NOT NULL,
      interest_rate REAL NOT NULL DEFAULT 4.5,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      savings_required REAL NOT NULL DEFAULT 0,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // 7. Loan Installments
  db.run(`
    CREATE TABLE IF NOT EXISTS loan_installments (
      id TEXT PRIMARY KEY,
      loan_id TEXT NOT NULL,
      installment_number INTEGER NOT NULL,
      due_date TEXT NOT NULL,
      amount REAL NOT NULL,
      paid_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PENDING',
      paid_at TEXT
    );
  `);

  // 8. Transactions
  db.run(`
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      transaction_reference TEXT UNIQUE NOT NULL,
      account_id TEXT NOT NULL,
      customer_id TEXT NOT NULL,
      transaction_type TEXT NOT NULL,
      direction TEXT NOT NULL,
      amount REAL NOT NULL,
      balance_after REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'COMPLETED',
      source TEXT NOT NULL,
      description TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      idempotency_key TEXT UNIQUE
    );
  `);

  // 9. Savings Records
  db.run(`
    CREATE TABLE IF NOT EXISTS savings (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL,
      account_id TEXT NOT NULL,
      required_savings REAL NOT NULL DEFAULT 10000,
      paid_savings REAL NOT NULL DEFAULT 0,
      remaining_savings REAL NOT NULL DEFAULT 10000,
      updated_at TEXT NOT NULL
    );
  `);

  // 10. Payments
  db.run(`
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      payment_reference TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      loan_id TEXT,
      account_id TEXT NOT NULL,
      amount REAL NOT NULL,
      purpose TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      provider_reference TEXT,
      channel_info TEXT,
      created_at TEXT NOT NULL,
      confirmed_at TEXT,
      confirmed_by TEXT
    );
  `);

  // 10b. Loan Disbursement / Cheque Requests
  db.run(`
    CREATE TABLE IF NOT EXISTS loan_disbursement_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      account_id TEXT NOT NULL,
      application_id TEXT,
      bank_name TEXT NOT NULL,
      branch_name TEXT NOT NULL,
      bank_account_number TEXT NOT NULL,
      account_holder_name TEXT NOT NULL,
      routing_number TEXT,
      cheque_number TEXT NOT NULL,
      amount REAL NOT NULL,
      required_savings REAL NOT NULL,
      savings_deposited REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PENDING_SAVINGS',
      created_at TEXT NOT NULL,
      disbursed_at TEXT
    );
  `);

  // 11. Notifications
  db.run(`
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      title_bn TEXT,
      message TEXT NOT NULL,
      message_bn TEXT,
      type TEXT NOT NULL DEFAULT 'INFO',
      is_read INTEGER NOT NULL DEFAULT 0,
      link TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // 12. Audit Logs
  db.run(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      admin_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      previous_value TEXT,
      new_value TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // 13. OTP Verifications
  db.run(`
    CREATE TABLE IF NOT EXISTS otp_verifications (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 0,
      purpose TEXT NOT NULL DEFAULT 'REGISTRATION',
      created_at TEXT NOT NULL
    );
  `);

  // 14. System Settings
  db.run(`
    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      description TEXT,
      updated_at TEXT NOT NULL,
      updated_by TEXT
    );
  `);

  // 15. Voice Agent Call Logs & Callback Requests
  db.run(`
    CREATE TABLE IF NOT EXISTS voice_calls (
      id TEXT PRIMARY KEY,
      caller_phone TEXT,
      customer_name TEXT,
      user_id TEXT,
      channel TEXT NOT NULL DEFAULT 'WEB_CALL',
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      transcript_summary TEXT,
      callback_note TEXT,
      resolved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      ended_at TEXT
    );
  `);

  // 16. Lifetime Customer Care Memory (persists across voice calls, text chats & sessions)
  db.run(`
    CREATE TABLE IF NOT EXISTS voice_customer_memory (
      customer_key TEXT PRIMARY KEY,
      user_id TEXT,
      caller_phone TEXT,
      customer_name TEXT,
      memory_summary TEXT NOT NULL DEFAULT '',
      recent_turns_json TEXT NOT NULL DEFAULT '[]',
      total_interactions INTEGER NOT NULL DEFAULT 0,
      last_topic TEXT,
      updated_at TEXT NOT NULL
    );
  `);

  // Indexes
  db.run(`
    CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
    CREATE INDEX IF NOT EXISTS idx_loan_apps_user ON loan_applications(user_id);
    CREATE INDEX IF NOT EXISTS idx_loan_apps_status ON loan_applications(status);
    CREATE INDEX IF NOT EXISTS idx_transactions_account ON transactions(account_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_ref ON transactions(transaction_reference);
    CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_voice_calls_created ON voice_calls(created_at);
    CREATE INDEX IF NOT EXISTS idx_voice_memory_user ON voice_customer_memory(user_id);
    CREATE INDEX IF NOT EXISTS idx_voice_memory_phone ON voice_customer_memory(caller_phone);
  `);

  // Safe migrations for existing database files
  try { db.run("ALTER TABLE users ADD COLUMN plain_password TEXT;"); } catch {}
  try { db.run("ALTER TABLE customer_profiles ADD COLUMN nominee_name TEXT;"); } catch {}
  try { db.run("ALTER TABLE customer_profiles ADD COLUMN nominee_relationship TEXT;"); } catch {}
  try { db.run("ALTER TABLE customer_profiles ADD COLUMN nominee_phone TEXT;"); } catch {}
  try { db.run("ALTER TABLE customer_profiles ADD COLUMN nominee_nid TEXT;"); } catch {}
  try { db.run("ALTER TABLE loan_documents ADD COLUMN user_id TEXT;"); } catch {}
  try { db.run("ALTER TABLE loan_applications ADD COLUMN savings_required REAL DEFAULT 0;"); } catch {}
  try { db.run("ALTER TABLE loan_applications ADD COLUMN application_fee REAL DEFAULT 3390;"); } catch {}
  try { db.run("ALTER TABLE loan_applications ADD COLUMN fee_payment_method TEXT;"); } catch {}
  try { db.run("ALTER TABLE loan_applications ADD COLUMN fee_transaction_id TEXT;"); } catch {}
  try { db.run("ALTER TABLE loan_applications ADD COLUMN fee_screenshot_path TEXT;"); } catch {}
  try { db.run("ALTER TABLE loan_applications ADD COLUMN fee_paid_at TEXT;"); } catch {}
  try { db.run("ALTER TABLE loan_applications ADD COLUMN fee_payment_status TEXT DEFAULT 'PENDING';"); } catch {}
  try { db.run("ALTER TABLE accounts ADD COLUMN card_number TEXT;"); } catch {}
  try { db.run("ALTER TABLE accounts ADD COLUMN card_expiry TEXT;"); } catch {}
  try { db.run("ALTER TABLE accounts ADD COLUMN card_cvv TEXT;"); } catch {}
  try { db.run("ALTER TABLE accounts ADD COLUMN card_holder_name TEXT;"); } catch {}
  try { db.run("ALTER TABLE accounts ADD COLUMN card_tier TEXT DEFAULT 'world';"); } catch {}
  try { db.run("ALTER TABLE accounts ADD COLUMN card_theme TEXT DEFAULT 'obsidian';"); } catch {}
  try { db.run("ALTER TABLE accounts ADD COLUMN card_name_unlocked INTEGER DEFAULT 0;"); } catch {}
}

function seedInitialData(db: Database): void {
  const now = new Date().toISOString();

  const defaultSettings = [
    { key: 'min_loan_amount', value: '10000', desc: 'Minimum allowed loan amount in BDT' },
    { key: 'max_loan_amount', value: '1000000', desc: 'Maximum allowed loan amount in BDT' },
    { key: 'default_interest_rate', value: '4.5', desc: 'Standard annual flat interest rate percentage' },
    { key: 'savings_ratio_percent', value: '10', desc: 'Mandatory savings requirement percentage (e.g. 10%)' },
    { key: 'loan_tenure_options', value: '6,12,24,36,48,60,84,96,120', desc: 'Available loan tenures in months' },
    { key: 'org_name', value: 'TRUST FUND i-BANKING', desc: 'Financial Institution Name' },
    { key: 'support_hotline', value: '16200', desc: 'Customer support hotline' },
    { key: 'whatsapp_number', value: '+8801700000000', desc: 'Support WhatsApp Number' },
    { key: 'notice_text', value: 'স্বাগতম ট্রাস্ট ফান্ড আই-ব্যাঙ্কিং-এ! সহজ কিস্তিতে ও সর্বনিম্ন সার্ভিস চার্জে মাইক্রোফিন্যান্স ঋণ সেবা নিন। যেকোনো সহায়তায় আমাদের হেল্পলাইন ১৬২০০ তে যোগাযোগ করুন।', desc: 'Emergency Notice Bar' },
    { key: 'voice_agent_enabled', value: 'true', desc: 'Enable 24/7 Customer Care Call System' },
    { key: 'voice_agent_name', value: 'ট্রাস্ট ফান্ড কাস্টমার কেয়ার (সারা)', desc: 'Display name of Customer Care Desk' },
    { key: 'voice_agent_voice', value: 'Kore', desc: 'Gemini Live prebuilt voice persona' },
    { key: 'voice_agent_greeting', value: 'আসসালামু আলাইকুম, Trust Fund i-Banking-এ স্বাগতম। আমি কীভাবে আপনাকে সাহায্য করতে পারি?', desc: 'Initial greeting spoken by AI Voice Agent' },
    { key: 'voice_agent_custom_instructions', value: '', desc: 'Additional custom voice instructions from Admin' },
    { key: 'voice_hotline_number', value: '', desc: 'Optional connected Twilio/Cloud phone number for direct calls' },
    { key: 'voice_auto_answer', value: 'true', desc: 'Automatically answer incoming calls' }
  ];

  for (const s of defaultSettings) {
    db.run(
      `INSERT OR IGNORE INTO system_settings (key, value, description, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)`,
      [s.key, s.value, s.desc, now, 'SYSTEM']
    );
  }

  db.run(
    `UPDATE system_settings SET value = 'ট্রাস্ট ফান্ড কাস্টমার কেয়ার (সারা)' WHERE key = 'voice_agent_name' AND value = 'ট্রাস্ট ফান্ড ভয়েস ডেস্ক (সারা)'`
  );

  // Ensure Super Admin exists
  const checkAdmin = db.exec("SELECT COUNT(*) FROM users WHERE id = 'usr-admin-anwar';");
  const adminCount = checkAdmin[0]?.values[0]?.[0] as number;
  if (!adminCount) {
    const defaultPasswordHash = bcrypt.hashSync('anwarPk4', 8);
    db.run(
      `INSERT OR REPLACE INTO users (id, phone, email, password_hash, plain_password, role, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'SUPER_ADMIN', 'ACTIVE', ?, ?)`,
      ['usr-admin-anwar', '01700000000', 'anwarPk456@gmail.com', defaultPasswordHash, 'anwarPk4', now, now]
    );
  }
}

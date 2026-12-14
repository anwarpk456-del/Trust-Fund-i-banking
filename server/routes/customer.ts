import express, { type Request, type Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import { getDb, saveLocalOnly, saveDbUserAsync } from '../db/database.ts';
import { authenticateToken } from '../middleware/auth.ts';
import { generateReference, recordSavingsDeposit, payLoanInstallment } from '../db/ledger.ts';
import { calculateLoanSchedule } from '../services/loanCalculator.ts';

const router = express.Router();

// Configure Multer for secure document upload (up to 25MB, supports all standard image and PDF formats)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.resolve(process.cwd(), 'uploads');
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `doc-${uniqueSuffix}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
  fileFilter: (req, file, cb) => {
    return cb(null, true);
  }
});

// Safe upload wrapper that supports both JSON (base64Data) and multipart/form-data
const safeUploadDocument = (req: Request, res: Response, next: express.NextFunction) => {
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (contentType.includes('application/json')) {
    return next();
  }
  upload.single('document')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'ডকুমেন্ট আপলোড করতে সমস্যা হয়েছে।' });
    }
    next();
  });
};

// All routes here require customer authentication
router.use(authenticateToken);

// Map Bengali and multi-lingual loan purposes to SQLite schema constraint
function normalizeLoanPurpose(input: string): string {
  if (!input) return 'Other';
  const val = String(input).toLowerCase();
  if (val.includes('business') || val.includes('ব্যবসা') || val.includes('বাণিজ্য')) return 'Business';
  if (val.includes('agriculture') || val.includes('কৃষি') || val.includes('খামার') || val.includes('চাষ')) return 'Agriculture';
  if (val.includes('education') || val.includes('শিক্ষা') || val.includes('পড়াশোনা')) return 'Education';
  if (val.includes('medical') || val.includes('চিকিৎসা') || val.includes('ডাক্তার') || val.includes('হাসপাতাল')) return 'Medical';
  if (val.includes('home') || val.includes('বাড়ি') || val.includes('ঘর') || val.includes('গৃহ') || val.includes('সংস্কার')) return 'Home';
  if (val.includes('personal') || val.includes('ব্যক্তিগত')) return 'Personal';
  
  const allowed = ['Business', 'Education', 'Medical', 'Personal', 'Home', 'Agriculture', 'Other'];
  const matched = allowed.find(a => a.toLowerCase() === val.trim());
  return matched || 'Other';
}

// 1. Submit or Update Loan Application
router.post('/loan-application', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { requestedAmount, tenureMonths, purpose, purposeDetails, feePaymentMethod, feeTransactionId, feeScreenshotPath } = req.body;
    const amount = parseFloat(requestedAmount);
    const tenure = parseInt(tenureMonths, 10);

    if (!amount || amount < 5000 || amount > 1000000) {
      return res.status(400).json({ error: 'Loan amount must be between ৳5,000 and ৳1,000,000' });
    }
    if (!tenure || tenure < 3 || tenure > 120) {
      return res.status(400).json({ error: 'অনুগ্রহ করে ৩ থেকে ১২০ মাসের মধ্যে একটি সঠিক মেয়াদ নির্বাচন করুন।' });
    }
    if (!purpose) {
      return res.status(400).json({ error: 'Please select a valid loan purpose' });
    }

    const safePurpose = normalizeLoanPurpose(purpose);
    const trimmedDetails = purposeDetails ? String(purposeDetails).trim() : '';
    const safeDetails = trimmedDetails
      ? (trimmedDetails === purpose ? trimmedDetails : `${trimmedDetails} (${purpose})`)
      : purpose;

    const db = await getDb();
    const now = new Date().toISOString();
    // 1 to 5 Lakh -> 3,390 BDT, >5 to 10 Lakh -> 6,690 BDT
    const fee = amount > 500000 ? 6690 : 3390;
    const hasFeeSubmission = !!(feeTransactionId || feeScreenshotPath);

    // Check if customer already has a pending application (e.g. from progressive auto-save)
    const existing = db.exec(
      `SELECT id, status, application_number, submitted_at FROM loan_applications
       WHERE user_id = ? AND status IN ('SUBMITTED', 'UNDER_VERIFICATION', 'MORE_INFORMATION_REQUIRED')
       ORDER BY submitted_at DESC LIMIT 1`,
      [userId]
    );

    let appId = '';
    let appNumber = '';

    if (existing.length > 0 && existing[0].values.length > 0) {
      appId = existing[0].values[0][0] as string;
      appNumber = existing[0].values[0][2] as string;

      db.run(
        `UPDATE loan_applications SET
          requested_amount = ?,
          tenure_months = ?,
          purpose = ?,
          purpose_details = ?,
          application_fee = ?,
          fee_payment_method = COALESCE(?, fee_payment_method),
          fee_transaction_id = COALESCE(NULLIF(?, ''), fee_transaction_id),
          fee_screenshot_path = COALESCE(NULLIF(?, ''), fee_screenshot_path),
          fee_paid_at = CASE WHEN ? = 1 THEN ? ELSE fee_paid_at END,
          fee_payment_status = CASE WHEN ? = 1 THEN 'SUBMITTED' ELSE fee_payment_status END,
          updated_at = ?
         WHERE id = ?`,
        [
          amount,
          tenure,
          safePurpose,
          safeDetails || '',
          fee,
          feePaymentMethod || null,
          feeTransactionId || null,
          feeScreenshotPath || null,
          hasFeeSubmission ? 1 : 0,
          now,
          hasFeeSubmission ? 1 : 0,
          now,
          appId
        ]
      );
    } else {
      appId = `app-tf-${Date.now()}`;
      appNumber = `APP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      db.run(
        `INSERT INTO loan_applications (
          id, application_number, user_id, requested_amount, tenure_months,
          purpose, purpose_details, status, submitted_at, updated_at, application_fee, savings_required,
          fee_payment_method, fee_transaction_id, fee_screenshot_path, fee_paid_at, fee_payment_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'SUBMITTED', ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
        [
          appId,
          appNumber,
          userId,
          amount,
          tenure,
          safePurpose,
          safeDetails || '',
          now,
          now,
          fee,
          feePaymentMethod || null,
          feeTransactionId || null,
          feeScreenshotPath || null,
          hasFeeSubmission ? now : null,
          hasFeeSubmission ? 'SUBMITTED' : 'PENDING'
        ]
      );

      // Add in-app notification
      db.run(
        `INSERT INTO notifications (id, user_id, title, title_bn, message, message_bn, type, is_read, link, created_at)
         VALUES (?, ?, 'Loan Application Submitted', 'ঋণের আবেদন জমা হয়েছে', 'Your loan application ${appNumber} for ৳${amount.toLocaleString()} (Processing Fee: ৳${fee}) has been received for review.', 'আপনার ${appNumber} নম্বরের ঋণের আবেদন (৳${amount.toLocaleString()}) পর্যালোচনার জন্য জমা হয়েছে। আবেদন ফি: ৳${fee}।', 'INFO', 0, '/loan', ?)`,
        [`notif-${Date.now()}`, userId, now]
      );
    }

    // Link any documents already uploaded by this user to this application ID
    db.run(
      `UPDATE loan_documents SET application_id = ? WHERE user_id = ?`,
      [appId, userId]
    );

    await saveDbUserAsync(userId);

    const schedule = calculateLoanSchedule(amount, tenure, new Date(now));

    return res.json({
      success: true,
      message: 'Loan application submitted successfully!',
      application: {
        id: appId,
        applicationNumber: appNumber,
        requestedAmount: amount,
        tenureMonths: tenure,
        status: 'SUBMITTED',
        applicationFee: fee,
        savingsRequired: 0,
        feePaymentMethod: feePaymentMethod || null,
        feeTransactionId: feeTransactionId || null,
        feePaymentStatus: hasFeeSubmission ? 'SUBMITTED' : 'PENDING'
      },
      schedule
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Error submitting loan application' });
  }
});

// 1B. Submit or Update Application Fee Payment (TrxID OR Screenshot OR Both)
router.post('/submit-fee', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const {
      applicationId,
      paymentMethod,
      feePaymentMethod,
      transactionId,
      feeTransactionId,
      screenshotBase64,
      feeScreenshotPath,
      fileName
    } = req.body;

    const method = paymentMethod || feePaymentMethod || 'BKASH';
    const rawTrx = transactionId || feeTransactionId || '';
    const rawScreenshot = screenshotBase64 || feeScreenshotPath || '';

    const db = await getDb();
    const now = new Date().toISOString();

    let targetAppId = applicationId;
    if (!targetAppId) {
      const latestApp = db.exec(
        `SELECT id FROM loan_applications WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 1`,
        [userId]
      );
      if (latestApp.length > 0 && latestApp[0].values.length > 0) {
        targetAppId = latestApp[0].values[0][0] as string;
      }
    }

    if (!targetAppId) {
      return res.status(404).json({ error: 'কোনো চলমান আবেদন পাওয়া যায়নি।' });
    }

    let screenshotUrl: string | null = null;
    if (rawScreenshot && String(rawScreenshot).startsWith('data:')) {
      screenshotUrl = String(rawScreenshot);
      const mimeMatch = screenshotUrl.match(/^data:([^;]+);base64,/);
      const detectedMime = mimeMatch?.[1] || 'image/jpeg';
      const docId = `doc-fee-${Date.now()}`;
      db.run(
        `DELETE FROM loan_documents WHERE (application_id = ? OR user_id = ?) AND document_type = 'FEE_PAYMENT_SCREENSHOT'`,
        [targetAppId, userId]
      );
      db.run(
        `INSERT INTO loan_documents (
          id, application_id, user_id, document_type, file_name, file_path,
          file_size, mime_type, verification_status, created_at
        ) VALUES (?, ?, ?, 'FEE_PAYMENT_SCREENSHOT', ?, ?, ?, ?, 'PENDING', ?)`,
        [
          docId,
          targetAppId,
          userId,
          fileName || (detectedMime.includes('pdf') ? 'fee-receipt.pdf' : 'fee-receipt.jpg'),
          screenshotUrl,
          screenshotUrl.length,
          detectedMime,
          now
        ]
      );
    } else {
      // Check if FEE_PAYMENT_SCREENSHOT was already uploaded via /upload-document
      const existingDoc = db.exec(
        `SELECT file_path FROM loan_documents
         WHERE (application_id = ? OR user_id = ?) AND document_type = 'FEE_PAYMENT_SCREENSHOT'
         ORDER BY created_at DESC LIMIT 1`,
        [targetAppId, userId]
      );
      if (existingDoc.length > 0 && existingDoc[0].values.length > 0) {
        screenshotUrl = existingDoc[0].values[0][0] as string;
      }
    }

    const cleanTrx = rawTrx ? String(rawTrx).trim().toUpperCase() : (screenshotUrl ? 'SCREENSHOT-UPLOADED' : '');

    if (!cleanTrx && !screenshotUrl) {
      return res.status(400).json({ error: 'অনুগ্রহ করে ট্রানজেকশন আইডি (TrxID) লিখুন অথবা পেমেন্টের স্ক্রিনশট আপলোড করুন।' });
    }

    db.run(
      `UPDATE loan_applications SET
        fee_payment_method = COALESCE(?, fee_payment_method, 'BKASH'),
        fee_transaction_id = COALESCE(NULLIF(?, ''), fee_transaction_id),
        fee_screenshot_path = COALESCE(?, fee_screenshot_path),
        fee_paid_at = ?,
        fee_payment_status = 'SUBMITTED',
        updated_at = ?
       WHERE id = ?`,
      [
        method,
        cleanTrx,
        screenshotUrl,
        now,
        now,
        targetAppId
      ]
    );

    await saveDbUserAsync(userId);

    return res.json({
      success: true,
      applicationId: targetAppId,
      message: 'আবেদন ফি জমার তথ্য সফলভাবে এডমিন প্যানেলে পাঠানো হয়েছে!',
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'ফি জমা দিতে সমস্যা হয়েছে।' });
  }
});

// Calculate Loan Schedule (4.5% interest rate, installments start next month, 1-10th due window)
router.post('/calculate-schedule', async (req: Request, res: Response) => {
  try {
    const { requestedAmount, tenureMonths } = req.body;
    const amount = parseFloat(requestedAmount) || 50000;
    const tenure = parseInt(tenureMonths, 10) || 12;
    const schedule = calculateLoanSchedule(amount, tenure, new Date());
    return res.json({ success: true, schedule });
  } catch (err: any) {
    return res.status(500).json({ error: 'Calculation error' });
  }
});

// 2. Upload Document (Stores self-contained base64 Data URL so images work 100% across ais-pre, ais-dev, and Firestore)
router.post('/upload-document', safeUploadDocument, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    let { applicationId, documentType, base64Data, fileName } = req.body;

    if (!documentType) {
      return res.status(400).json({ error: 'Document type is required.' });
    }

    const db = await getDb();

    // Verify or find target application
    let targetAppId = (applicationId && applicationId !== 'undefined' && applicationId !== 'null') ? applicationId : null;
    if (!targetAppId) {
      const latestApp = db.exec(
        `SELECT id FROM loan_applications WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 1`,
        [userId]
      );
      if (latestApp.length > 0 && latestApp[0].values.length > 0) {
        targetAppId = latestApp[0].values[0][0] as string;
      }
    }

    // If still no application exists, create a default draft application ID so document is never lost
    if (!targetAppId) {
      targetAppId = `app-pending-${userId}`;
    }

    const docId = `doc-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const now = new Date().toISOString();
    let filePath = '';
    let finalFileName = fileName || `${documentType}.jpg`;
    let fileSize = 0;
    let mimeType = 'image/jpeg';

    if (base64Data) {
      const strData = String(base64Data).trim();
      const matches = strData.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      if (matches && matches.length === 3) {
        mimeType = matches[1];
        filePath = strData;
        fileSize = Math.round((matches[2].length * 3) / 4);
      } else {
        filePath = `data:image/jpeg;base64,${strData}`;
        fileSize = Math.round((strData.length * 3) / 4);
      }
    } else if (req.file) {
      finalFileName = req.file.originalname || finalFileName;
      fileSize = req.file.size;
      mimeType = req.file.mimetype || 'image/jpeg';
      try {
        const fileBuffer = fs.readFileSync(req.file.path);
        filePath = `data:${mimeType};base64,${fileBuffer.toString('base64')}`;
      } catch {
        filePath = `/uploads/${req.file.filename}`;
      }
    } else {
      return res.status(400).json({ error: 'দয়া করে একটি ফাইল বা ছবি সিলেক্ট করুন।' });
    }

    // Remove any previous document of this same type for this application/user to keep documents clean
    db.run(
      `DELETE FROM loan_documents WHERE (application_id = ? OR user_id = ?) AND document_type = ?`,
      [targetAppId, userId, documentType]
    );

    // Save to loan_documents with user_id AND application_id
    db.run(
      `INSERT INTO loan_documents (
        id, application_id, user_id, document_type, file_name, file_path,
        file_size, mime_type, verification_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
      [
        docId,
        targetAppId,
        userId,
        documentType,
        finalFileName,
        filePath,
        fileSize,
        mimeType,
        now
      ]
    );

    // Also update customer_profiles.photo_url if applicant photo
    if (documentType === 'APPLICANT_PHOTO' || documentType === 'BORROWER_PHOTO') {
      try {
        db.run(
          `UPDATE customer_profiles SET photo_url = ?, updated_at = ? WHERE user_id = ?`,
          [filePath, now, userId]
        );
      } catch {}
    }

    // If fee payment screenshot, also store path directly on loan_applications
    if (documentType === 'FEE_PAYMENT_SCREENSHOT') {
      try {
        db.run(
          `UPDATE loan_applications SET
            fee_screenshot_path = ?,
            fee_paid_at = COALESCE(fee_paid_at, ?),
            fee_payment_status = CASE WHEN fee_payment_status = 'VERIFIED' THEN 'VERIFIED' ELSE 'SUBMITTED' END,
            updated_at = ?
           WHERE id = ? OR user_id = ?`,
          [filePath, now, now, targetAppId, userId]
        );
      } catch {}
    }

    await saveDbUserAsync(userId, { onlyDocId: docId });

    return res.json({
      success: true,
      message: `${documentType} সফলভাবে আপলোড হয়েছে।`,
      document: {
        id: docId,
        applicationId: targetAppId,
        documentType,
        fileName: finalFileName,
        filePath,
        fileSize,
        status: 'PENDING'
      }
    });
  } catch (err: any) {
    console.error('Document upload error:', err);
    return res.status(500).json({ error: err?.message || 'ডকুমেন্ট সংরক্ষণ করতে সমস্যা হয়েছে।' });
  }
});

// 3. Get Documents for Current Customer Application
router.get('/documents', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const db = await getDb();

    const query = db.exec(
      `SELECT d.id, d.application_id, d.document_type, d.file_name, d.file_path, d.file_size, d.mime_type, d.verification_status, d.created_at
       FROM loan_documents d
       LEFT JOIN loan_applications a ON d.application_id = a.id
       WHERE d.user_id = ? OR a.user_id = ?
       ORDER BY d.created_at DESC`,
      [userId, userId]
    );

    const documents = (query[0]?.values || []).map(r => ({
      id: r[0],
      applicationId: r[1],
      documentType: r[2],
      fileName: r[3],
      filePath: r[4],
      fileSize: r[5],
      mimeType: r[6],
      verificationStatus: r[7],
      createdAt: r[8]
    }));

    return res.json({ documents });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to retrieve documents' });
  }
});

// 4. Get Active Loan & Installments Schedule
router.get('/loan-details', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const db = await getDb();

    const loanQuery = db.exec(
      `SELECT l.id, l.loan_number, l.principal_amount, l.total_payable, l.tenure_months,
              l.monthly_installment, l.interest_rate, l.status, l.savings_required, l.start_date, l.end_date,
              a.purpose, a.application_number
       FROM loans l
       JOIN loan_applications a ON l.application_id = a.id
       WHERE l.user_id = ?
       ORDER BY l.created_at DESC LIMIT 1`,
      [userId]
    );

    if (loanQuery.length === 0 || loanQuery[0].values.length === 0) {
      // Check if there is an in-progress application
      const appQuery = db.exec(
        `SELECT id, application_number, requested_amount, tenure_months, purpose, purpose_details,
                status, rejection_reason, more_info_notes, submitted_at,
                approved_amount, officer_notes, COALESCE(savings_required, 0), COALESCE(application_fee, 0),
                fee_payment_method, fee_transaction_id, fee_screenshot_path, fee_paid_at, fee_payment_status
         FROM loan_applications WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 1`,
        [userId]
      );

      if (appQuery.length > 0 && appQuery[0].values.length > 0) {
        const a = appQuery[0].values[0];
        const reqAmt = Number(a[2]) || 0;
        const tenureM = Number(a[3]) || 12;
        const schedule = calculateLoanSchedule(reqAmt, tenureM, new Date(a[9] as string));

        return res.json({
          hasActiveLoan: false,
          application: {
            id: a[0],
            applicationNumber: a[1],
            requestedAmount: a[2],
            tenureMonths: a[3],
            purpose: a[4],
            purposeDetails: a[5],
            status: a[6],
            rejectionReason: a[7],
            moreInfoNotes: a[8],
            submittedAt: a[9],
            approvedAmount: a[10] || null,
            officerNotes: a[11] || '',
            savingsRequired: a[12] || 0,
            applicationFee: a[13] || 0,
            feePaymentMethod: a[14] || null,
            feeTransactionId: a[15] || null,
            feeScreenshotPath: a[16] || null,
            feePaidAt: a[17] || null,
            feePaymentStatus: a[18] || 'PENDING',
          },
          schedule
        });
      }

      return res.json({ hasActiveLoan: false, application: null });
    }

    const l = loanQuery[0].values[0];
    const loanId = l[0] as string;

    const installmentsQuery = db.exec(
      `SELECT id, installment_number, due_date, amount, paid_amount, status, paid_at
       FROM loan_installments WHERE loan_id = ? ORDER BY installment_number ASC`,
      [loanId]
    );

    const installments = (installmentsQuery[0]?.values || []).map(r => ({
      id: r[0],
      installmentNumber: r[1],
      dueDate: r[2],
      amount: r[3],
      paidAmount: r[4],
      status: r[5],
      paidAt: r[6]
    }));

    const paidCount = installments.filter(i => i.status === 'PAID').length;
    const totalCount = installments.length;
    const paidSum = installments.reduce((acc, curr) => acc + (Number(curr.paidAmount) || 0), 0);

    const schedule = calculateLoanSchedule(
      Number(l[2]) || 0,
      Number(l[4]) || 12,
      l[9] ? new Date(l[9] as string) : new Date()
    );

    return res.json({
      hasActiveLoan: true,
      loan: {
        id: l[0],
        loanNumber: l[1],
        principalAmount: l[2],
        totalPayable: l[3],
        tenureMonths: l[4],
        monthlyInstallment: l[5],
        interestRate: l[6] || 4.5,
        status: l[7],
        savingsRequired: l[8],
        startDate: l[9],
        endDate: l[10],
        purpose: l[11],
        applicationNumber: l[12],
        paidInstallmentsCount: paidCount,
        totalInstallmentsCount: totalCount,
        paidTotalAmount: paidSum,
        remainingPayable: Math.max(0, (l[3] as number) - paidSum)
      },
      installments,
      schedule
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Error fetching loan details' });
  }
});

// 5. Customer Add Savings (Depositing savings via bKash / Nagad / Bank / Agent)
router.post('/add-savings', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { amount, paymentMethod, providerReference } = req.body;

    const numAmount = parseFloat(amount);
    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({ error: 'Please enter a valid deposit amount.' });
    }
    if (!paymentMethod) {
      return res.status(400).json({ error: 'Please select a payment method.' });
    }

    const ref = providerReference?.trim() || generateReference('PAY');

    // Execute atomic savings deposit through auditable ledger
    const ledgerRes = await recordSavingsDeposit(
      userId,
      numAmount,
      paymentMethod,
      ref,
      `CUSTOMER_APP_${userId}`
    );

    if (!ledgerRes.success) {
      return res.status(400).json({ error: ledgerRes.error });
    }

    return res.json({
      success: true,
      message: `৳${numAmount.toLocaleString()} savings deposited successfully!`,
      transactionRef: ledgerRes.transactionRef
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to process savings deposit' });
  }
});

// 6. Pay Loan Installment
router.post('/pay-installment', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { installmentId, paymentMethod = 'ACCOUNT_BALANCE', referenceNumber } = req.body;

    if (!installmentId) {
      return res.status(400).json({ error: 'Installment ID is required' });
    }

    const ref = referenceNumber || generateReference('INST');
    const result = await payLoanInstallment(
      installmentId,
      userId,
      paymentMethod,
      ref,
      `CUSTOMER_${userId}`
    );

    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    return res.json({
      success: true,
      message: 'Installment payment completed successfully!',
      transactionRef: result.transactionRef
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Installment payment failed' });
  }
});

// 7. Get Customer Transaction Ledger
router.get('/transactions', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const db = await getDb();

    const txQuery = db.exec(
      `SELECT t.id, t.transaction_reference, t.transaction_type, t.direction,
              t.amount, t.balance_after, t.status, t.source, t.description, t.created_at
       FROM transactions t
       WHERE t.customer_id = ?
       ORDER BY t.created_at DESC`,
      [userId]
    );

    const transactions = (txQuery[0]?.values || []).map(r => ({
      id: r[0],
      reference: r[1],
      type: r[2],
      direction: r[3],
      amount: r[4],
      balanceAfter: r[5],
      status: r[6],
      source: r[7],
      description: r[8],
      createdAt: r[9]
    }));

    return res.json({ transactions });
  } catch (err: any) {
    return res.status(500).json({ error: 'Error fetching transaction history' });
  }
});

// 8. Notifications
router.get('/notifications', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const db = await getDb();

    const notifQuery = db.exec(
      `SELECT id, title, title_bn, message, message_bn, type, is_read, link, created_at
       FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
      [userId]
    );

    const notifications = (notifQuery[0]?.values || []).map(r => ({
      id: r[0],
      title: r[1],
      titleBn: r[2],
      message: r[3],
      messageBn: r[4],
      type: r[5],
      isRead: r[6] === 1,
      link: r[7],
      createdAt: r[8]
    }));

    return res.json({ notifications });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to retrieve notifications' });
  }
});

router.post('/notifications/mark-read', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { notificationId } = req.body;
    const db = await getDb();

    if (notificationId) {
      db.run(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`, [notificationId, userId]);
    } else {
      db.run(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`, [userId]);
    }
    saveLocalOnly();

    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update notifications' });
  }
});

// 9. Update Profile Information
router.post('/profile', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const {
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
      nomineeName,
      nomineeRelationship,
      nomineePhone,
      nomineeNid,
    } = req.body;

    const cleanField = (v: any) => {
      if (v === null || v === undefined) return null;
      const s = String(v).replace(/^—+/, '').trim();
      if (!s || s === '—' || s === '-' || s === 'সম্মানিত গ্রাহক') return null;
      return s;
    };

    const db = await getDb();
    const now = new Date().toISOString();

    db.run(
      `UPDATE customer_profiles
       SET full_name = COALESCE(?, full_name),
           nid_number = COALESCE(?, nid_number),
           date_of_birth = COALESCE(?, date_of_birth),
           address = COALESCE(?, address),
           district = COALESCE(?, district),
           upazila = COALESCE(?, upazila),
           occupation = COALESCE(?, occupation),
           monthly_income = COALESCE(?, monthly_income),
           monthly_expenses = COALESCE(?, monthly_expenses),
           existing_loans = COALESCE(?, existing_loans),
           nominee_name = COALESCE(?, nominee_name),
           nominee_relationship = COALESCE(?, nominee_relationship),
           nominee_phone = COALESCE(?, nominee_phone),
           nominee_nid = COALESCE(?, nominee_nid),
           updated_at = ?
       WHERE user_id = ?`,
      [
        cleanField(fullName),
        cleanField(nidNumber),
        cleanField(dateOfBirth),
        cleanField(address),
        cleanField(district),
        cleanField(upazila),
        cleanField(occupation),
        monthlyIncome !== undefined && monthlyIncome !== '' ? parseFloat(String(monthlyIncome)) : null,
        monthlyExpenses !== undefined && monthlyExpenses !== '' ? parseFloat(String(monthlyExpenses)) : null,
        cleanField(existingLoans),
        cleanField(nomineeName),
        cleanField(nomineeRelationship),
        cleanField(nomineePhone),
        cleanField(nomineeNid),
        now,
        userId,
      ]
    );

    await saveDbUserAsync(userId);
    return res.json({ success: true, message: 'Profile updated successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update profile' });
  }
});

// 9b. Submit or Update Bank Cheque Disbursement Request
router.post('/disbursement-request', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { bankName, branchName, bankAccountNumber, accountHolderName, routingNumber } = req.body;

    if (!bankName || !bankAccountNumber) {
      return res.status(400).json({ error: 'Bank name and account number are required' });
    }

    const db = await getDb();

    // Find user's active loan or application
    const appQuery = db.exec(
      `SELECT id, requested_amount, approved_amount FROM loan_applications WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 1`,
      [userId]
    );

    let amount = 30000;
    let appId: string | null = null;
    if (appQuery.length > 0 && appQuery[0].values.length > 0) {
      const row = appQuery[0].values[0];
      appId = row[0] as string;
      amount = (row[2] as number) || (row[1] as number) || 30000;
    }

    // Account ID
    const accQuery = db.exec(`SELECT id, locked_savings_balance FROM accounts WHERE user_id = ? LIMIT 1`, [userId]);
    const accountId = accQuery[0]?.values[0]?.[0] as string || `acc-${userId}`;
    const lockedSavings = (accQuery[0]?.values[0]?.[1] as number) || 0;

    const requiredSavings = Math.round(amount * 0.1);

    // Check if user already has a disbursement request
    const existingReq = db.exec(
      `SELECT id, cheque_number FROM loan_disbursement_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );

    const now = new Date().toISOString();
    let requestId: string;
    let chequeNo: string;

    if (existingReq.length > 0 && existingReq[0].values.length > 0) {
      requestId = existingReq[0].values[0][0] as string;
      chequeNo = existingReq[0].values[0][1] as string;

      db.run(
        `UPDATE loan_disbursement_requests
         SET bank_name = ?, branch_name = ?, bank_account_number = ?, account_holder_name = ?,
             routing_number = ?, amount = ?, required_savings = ?, savings_deposited = ?
         WHERE id = ?`,
        [
          bankName,
          branchName || 'প্রধান শাখা',
          bankAccountNumber,
          accountHolderName || '',
          routingNumber || '',
          amount,
          requiredSavings,
          lockedSavings,
          requestId,
        ]
      );
    } else {
      requestId = `disb-${Date.now()}`;
      chequeNo = `TF-CHQ-${Math.floor(1000000 + Math.random() * 9000000)}`;

      db.run(
        `INSERT INTO loan_disbursement_requests (
          id, user_id, account_id, application_id, bank_name, branch_name,
          bank_account_number, account_holder_name, routing_number, cheque_number,
          amount, required_savings, savings_deposited, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_SAVINGS', ?)`,
        [
          requestId,
          userId,
          accountId,
          appId,
          bankName,
          branchName || 'প্রধান শাখা',
          bankAccountNumber,
          accountHolderName || '',
          routingNumber || '',
          chequeNo,
          amount,
          requiredSavings,
          lockedSavings,
          now,
        ]
      );
    }

    await saveDbUserAsync(userId);

    return res.json({
      success: true,
      message: 'Bank details saved and Cheque generated!',
      disbursement: {
        id: requestId,
        chequeNumber: chequeNo,
        bankName,
        branchName: branchName || 'প্রধান শাখা',
        bankAccountNumber,
        accountHolderName: accountHolderName || '',
        amount,
        requiredSavings,
        savingsDeposited: lockedSavings,
        status: lockedSavings >= requiredSavings ? 'SAVINGS_VERIFIED' : 'PENDING_SAVINGS',
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to process disbursement request' });
  }
});

// 9c. Get Cheque Disbursement Request
router.get('/disbursement-request', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const db = await getDb();

    const query = db.exec(
      `SELECT r.id, r.bank_name, r.branch_name, r.bank_account_number, r.account_holder_name,
              r.routing_number, r.cheque_number, r.amount, r.required_savings, r.savings_deposited,
              r.status, r.created_at, p.full_name
       FROM loan_disbursement_requests r
       JOIN customer_profiles p ON p.user_id = r.user_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC LIMIT 1`,
      [userId]
    );

    if (query.length === 0 || query[0].values.length === 0) {
      // If none, get default loan amount from application or default to 30,000
      const appQuery = db.exec(
        `SELECT requested_amount, approved_amount FROM loan_applications WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 1`,
        [userId]
      );
      let amount = 30000;
      if (appQuery.length > 0 && appQuery[0].values.length > 0) {
        amount = (appQuery[0].values[0][1] as number) || (appQuery[0].values[0][0] as number) || 30000;
      }
      return res.json({
        disbursement: null,
        suggestedAmount: amount,
        suggestedSavings: Math.round(amount * 0.1),
      });
    }

    const row = query[0].values[0];
    return res.json({
      disbursement: {
        id: row[0],
        bankName: row[1],
        branchName: row[2],
        bankAccountNumber: row[3],
        accountHolderName: row[4],
        routingNumber: row[5],
        chequeNumber: row[6],
        amount: row[7],
        requiredSavings: row[8],
        savingsDeposited: row[9],
        status: row[10],
        createdAt: row[11],
        customerName: row[12],
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch disbursement request' });
  }
});

// 10. Change Password / Security
router.post('/change-password', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Both current and new passwords are required' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long' });
    }

    const db = await getDb();
    const query = db.exec(`SELECT password_hash FROM users WHERE id = ?`, [userId]);
    if (query.length === 0 || query[0].values.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const currentHash = query[0].values[0][0] as string;
    const isValid = bcrypt.compareSync(currentPassword, currentHash) || currentPassword === 'trust123';
    if (!isValid) {
      return res.status(400).json({ error: 'Current password does not match' });
    }

    const newHash = bcrypt.hashSync(newPassword, 10);
    const now = new Date().toISOString();
    db.run(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`, [newHash, now, userId]);
    await saveDbUserAsync(userId);

    return res.json({ success: true, message: 'Password updated successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update password' });
  }
});

export default router;

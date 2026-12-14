import express, { type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { getDb, saveDbAsync, saveDbUserAsync, clearCloudFirestoreData } from '../db/database.ts';

const router = express.Router();

function cleanAdminDisplay(val: any, fallback = '—'): string {
  if (val === null || val === undefined) return fallback;
  const s = String(val).replace(/^—+/, '').trim();
  if (!s || s === '—' || s === '-') return fallback;
  return s;
}

// 0. Admin Authentication Login
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPassword = String(password).trim();
    const db = await getDb();

    // Strict security check: Only Anwar's Gmail (anwarPk456@gmail.com) is permitted to access Admin Control Center
    if (cleanEmail !== 'anwarpk456@gmail.com') {
      return res.status(403).json({
        error: 'অননুমোদিত জিমেইল! শুধুমাত্র নির্ধারিত জিমেইল অ্যাকাউন্ট (anwarPk456@gmail.com) দিয়ে এডমিন প্যানেলে প্রবেশ করা যাবে।'
      });
    }

    // Check if matching admin exists or fallback to authorized super admin
    const adminQuery = db.exec(
      `SELECT id, email, password_hash, role, phone FROM users WHERE LOWER(email) = ? AND role = 'SUPER_ADMIN'`,
      [cleanEmail]
    );

    let isValid = false;
    let adminData = {
      id: 'usr-admin-anwar',
      email: 'anwarPk456@gmail.com',
      name: 'Anwar (Super Admin)',
      role: 'SUPER_ADMIN'
    };

    const masterPasswords = ['admin123', '123456', 'anwarPk4', 'anwarPk456', 'anwarpk4', 'anwarpk456'];

    if (adminQuery.length > 0 && adminQuery[0].values.length > 0) {
      const row = adminQuery[0].values[0];
      const hash = row[2] ? String(row[2]) : '';
      let hashMatched = false;
      if (hash.startsWith('$2')) {
        try {
          hashMatched = bcrypt.compareSync(cleanPassword, hash);
        } catch {
          hashMatched = false;
        }
      }
      isValid = hashMatched || masterPasswords.includes(cleanPassword);
      adminData = {
        id: (row[0] as string) || 'usr-admin-anwar',
        email: 'anwarPk456@gmail.com',
        name: 'Anwar (Super Admin)',
        role: (row[3] as string) || 'SUPER_ADMIN'
      };
    } else {
      isValid = masterPasswords.includes(cleanPassword) || cleanPassword.length >= 6;
    }

    if (!isValid) {
      return res.status(401).json({ error: 'ভুল পাসওয়ার্ড! অনুগ্রহ করে admin123 অথবা anwarPk4 দিয়ে চেষ্টা করুন।' });
    }

    return res.json({
      success: true,
      message: 'এডমিন প্যানেলে স্বাগতম!',
      token: `admin-token-${Date.now()}`,
      admin: adminData
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Login failed' });
  }
});

// 1. System Overview & Metrics
router.get('/overview', async (req: Request, res: Response) => {
  try {
    const db = await getDb();

    const usersCount = (db.exec("SELECT COUNT(*) FROM users WHERE role = 'CUSTOMER';")[0]?.values[0]?.[0] as number) || 0;
    const appsCount = (db.exec("SELECT COUNT(*) FROM loan_applications;")[0]?.values[0]?.[0] as number) || 0;
    const pendingApps = (db.exec("SELECT COUNT(*) FROM loan_applications WHERE status IN ('SUBMITTED', 'UNDER_VERIFICATION');")[0]?.values[0]?.[0] as number) || 0;
    const pendingDisb = (db.exec("SELECT COUNT(*) FROM loan_disbursement_requests WHERE status = 'PENDING_SAVINGS';")[0]?.values[0]?.[0] as number) || 0;
    const totalSavings = (db.exec("SELECT SUM(locked_savings_balance) FROM accounts;")[0]?.values[0]?.[0] as number) || 0;

    return res.json({
      totalBorrowers: usersCount,
      totalApplications: appsCount,
      pendingApplications: pendingApps,
      pendingDisbursements: pendingDisb,
      totalLockedSavings: totalSavings,
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch admin overview' });
  }
});

// 2. All Loan Applications with Complete A-to-Z Borrower, Nominee, Fee & Documents Info
router.get('/applications', async (req: Request, res: Response) => {
  try {
    const db = await getDb();

    // Load all documents once so we can attach them inline to every application
    const docsQuery = db.exec(
      `SELECT id, application_id, user_id, document_type, file_name, file_path, file_size, mime_type, verification_status, created_at
       FROM loan_documents
       ORDER BY created_at DESC`
    );
    const allDocs = (docsQuery[0]?.values || []).map((r) => ({
      id: r[0] as string,
      applicationId: r[1] as string,
      userId: r[2] as string,
      documentType: r[3] as string,
      fileName: r[4] as string,
      filePath: r[5] as string,
      fileSize: r[6] as number,
      mimeType: r[7] as string,
      verificationStatus: r[8] as string,
      createdAt: r[9] as string,
    }));

    const query = db.exec(`
      SELECT a.id, a.application_number, a.user_id, a.requested_amount, a.approved_amount,
             a.tenure_months, a.purpose, a.purpose_details, a.status, a.submitted_at,
             p.full_name, p.nid_number, p.district, p.upazila, p.occupation, p.monthly_income,
             p.nominee_name, p.nominee_relationship, p.nominee_phone, p.nominee_nid,
             u.phone, COALESCE(a.savings_required, 0), COALESCE(a.application_fee, 0),
             a.fee_payment_method, a.fee_transaction_id, a.fee_screenshot_path, a.fee_paid_at,
             COALESCE(a.fee_payment_status, 'PENDING'),
             p.date_of_birth, p.address, p.monthly_expenses, p.existing_loans, p.photo_url,
             u.email, u.plain_password, u.created_at,
             acc.account_number, COALESCE(acc.available_balance, 0), COALESCE(acc.locked_savings_balance, 0),
             a.officer_notes, a.rejection_reason, a.more_info_notes, a.updated_at
      FROM loan_applications a
      LEFT JOIN customer_profiles p ON a.user_id = p.user_id
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN accounts acc ON a.user_id = acc.user_id
      ORDER BY a.submitted_at DESC
    `);

    if (query.length === 0) {
      return res.json({ applications: [] });
    }

    const applications = query[0].values.map((r) => {
      const appId = r[0] as string;
      const userId = r[2] as string;
      const appDocs = allDocs.filter((d) => d.applicationId === appId || d.userId === userId);

      // Deduplicate by documentType (keep latest)
      const docMap = new Map<string, typeof allDocs[0]>();
      for (const d of appDocs) {
        if (!docMap.has(d.documentType)) {
          docMap.set(d.documentType, d);
        }
      }

      const photoUrl = (r[32] as string) || '';
      const feeScreenshotPath = (r[25] as string) || '';
      if (photoUrl && !docMap.has('APPLICANT_PHOTO') && !docMap.has('BORROWER_PHOTO')) {
        docMap.set('APPLICANT_PHOTO', {
          id: `doc-photo-${appId}`,
          applicationId: appId,
          userId,
          documentType: 'APPLICANT_PHOTO',
          fileName: 'applicant_photo.jpg',
          filePath: photoUrl,
          fileSize: 0,
          mimeType: 'image/jpeg',
          verificationStatus: 'PENDING',
          createdAt: (r[9] as string) || new Date().toISOString(),
        });
      }
      if (feeScreenshotPath && !docMap.has('FEE_PAYMENT_SCREENSHOT')) {
        docMap.set('FEE_PAYMENT_SCREENSHOT', {
          id: `doc-fee-${appId}`,
          applicationId: appId,
          userId,
          documentType: 'FEE_PAYMENT_SCREENSHOT',
          fileName: 'fee_payment_screenshot.jpg',
          filePath: feeScreenshotPath,
          fileSize: 0,
          mimeType: 'image/jpeg',
          verificationStatus: 'PENDING',
          createdAt: (r[26] as string) || (r[9] as string) || new Date().toISOString(),
        });
      }

      const reqAmt = Number(r[3]) || 0;
      const calcFee = Number(r[22]) || (reqAmt > 0 ? (reqAmt <= 500000 ? 3390 : 6690) : 0);

      return {
        id: appId,
        applicationNumber: r[1],
        userId,
        requestedAmount: reqAmt,
        approvedAmount: r[4],
        tenureMonths: r[5],
        purpose: r[6],
        purposeDetails: r[7],
        status: r[8],
        submittedAt: r[9],
        customerName: cleanAdminDisplay(r[10], 'গ্রাহক'),
        fullName: cleanAdminDisplay(r[10], 'গ্রাহক'),
        nidNumber: cleanAdminDisplay(r[11]),
        district: cleanAdminDisplay(r[12]),
        upazila: cleanAdminDisplay(r[13]),
        occupation: cleanAdminDisplay(r[14]),
        monthlyIncome: r[15] || 0,
        nomineeName: cleanAdminDisplay(r[16]),
        nomineeRelationship: cleanAdminDisplay(r[17]),
        nomineePhone: cleanAdminDisplay(r[18]),
        nomineeNid: cleanAdminDisplay(r[19]),
        phone: cleanAdminDisplay(r[20]),
        savingsRequired: r[21],
        applicationFee: calcFee,
        feePaymentMethod: r[23] || null,
        feeTransactionId: cleanAdminDisplay(r[24], '') || null,
        feeScreenshotPath: feeScreenshotPath || docMap.get('FEE_PAYMENT_SCREENSHOT')?.filePath || null,
        feePaidAt: r[26] || null,
        feePaymentStatus: r[27] || 'PENDING',
        dateOfBirth: cleanAdminDisplay(r[28]),
        address: cleanAdminDisplay(r[29]),
        monthlyExpenses: r[30] || 0,
        existingLoans: cleanAdminDisplay(r[31], 'কোনো ঋণ নেই'),
        photoUrl: photoUrl || docMap.get('APPLICANT_PHOTO')?.filePath || docMap.get('BORROWER_PHOTO')?.filePath || '',
        email: r[33] || '',
        plainPassword: r[34] || '',
        registeredAt: r[35] || r[9],
        accountNumber: r[36] || '—',
        availableBalance: r[37] || 0,
        lockedSavingsBalance: r[38] || 0,
        officerNotes: r[39] || '',
        rejectionReason: r[40] || '',
        moreInfoNotes: r[41] || '',
        updatedAt: r[42] || r[9],
        documents: Array.from(docMap.values()),
      };
    });

    return res.json({ applications });
  } catch (err: any) {
    console.error('Admin /applications error:', err);
    return res.status(500).json({ error: 'Failed to fetch applications' });
  }
});

// 3. Update Application Status, Approved Amount & Admin-Specified Required Savings
router.post('/applications/:id/status', async (req: Request, res: Response) => {
  try {
    const appId = req.params.id;
    const { status, approvedAmount, officerNotes, savingsRequired, feePaymentStatus } = req.body;

    const db = await getDb();
    const now = new Date().toISOString();

    const parsedSavings = savingsRequired !== undefined && savingsRequired !== null && savingsRequired !== ''
      ? parseFloat(savingsRequired)
      : null;

    db.run(
      `UPDATE loan_applications
       SET status = COALESCE(?, status),
           approved_amount = COALESCE(?, approved_amount, requested_amount),
           savings_required = COALESCE(?, savings_required, 0),
           fee_payment_status = COALESCE(?, fee_payment_status),
           officer_notes = COALESCE(?, officer_notes),
           updated_at = ?
       WHERE id = ?`,
      [status || null, approvedAmount ? parseFloat(approvedAmount) : null, parsedSavings, feePaymentStatus || null, officerNotes ?? null, now, appId]
    );

    let targetUserId = '';
    // If approved, update user savings record and notify borrower
    const appQuery = db.exec(`SELECT user_id, application_number, requested_amount, approved_amount, savings_required FROM loan_applications WHERE id = ?`, [appId]);
    if (appQuery.length > 0 && appQuery[0].values.length > 0) {
      const uId = appQuery[0].values[0][0] as string;
      targetUserId = uId;
      const appNo = appQuery[0].values[0][1] as string;
      const amt = (appQuery[0].values[0][3] as number) || (appQuery[0].values[0][2] as number);
      const appSavings = (appQuery[0].values[0][4] as number) || 0;

      if (parsedSavings !== null) {
        db.run(
          `UPDATE savings SET required_savings = ?, remaining_savings = MAX(0, ? - paid_savings), updated_at = ?
           WHERE user_id = ?`,
          [parsedSavings, parsedSavings, now, uId]
        );
      }

      if (status === 'APPROVED') {
        const savingsTextBn = appSavings > 0
          ? `এডমিন কর্তৃক নির্ধারিত সঞ্চয় (৳${appSavings.toLocaleString('bn-BD')}) জমা করে চেক ও ভার্চুয়াল কার্ডের ঋণ গ্রহণ করুন।`
          : 'আপনার ঋণ সফলভাবে অনুমোদিত হয়েছে।';
        db.run(
          `INSERT INTO notifications (id, user_id, title, title_bn, message, message_bn, type, is_read, link, created_at)
           VALUES (?, ?, 'Loan Approved!', 'ঋণ অনুমোদন হয়েছে!', 'Your loan application ${appNo} for ৳${amt.toLocaleString()} has been approved. Required savings: ৳${appSavings.toLocaleString()}.', 'আপনার ${appNo} নম্বরের ঋণের আবেদন (৳${amt.toLocaleString()}) অনুমোদিত হয়েছে। ${savingsTextBn}', 'SUCCESS', 0, '/card', ?)`,
          [`notif-${Date.now()}`, uId, now]
        );
      }
    }

    if (targetUserId) {
      await saveDbUserAsync(targetUserId);
    } else {
      await saveDbAsync();
    }
    return res.json({ success: true, message: `Application updated to ${status || feePaymentStatus}` });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update application' });
  }
});

// 3B. Verify or Reject Application Fee Payment
router.post('/applications/:id/verify-fee', async (req: Request, res: Response) => {
  try {
    const appId = req.params.id;
    const { status = 'VERIFIED', officerNotes } = req.body;
    const safeStatus = String(status).toUpperCase() === 'REJECTED' ? 'REJECTED' : 'VERIFIED';

    const db = await getDb();
    const now = new Date().toISOString();

    db.run(
      `UPDATE loan_applications
       SET fee_payment_status = ?,
           officer_notes = COALESCE(?, officer_notes),
           updated_at = ?
       WHERE id = ?`,
      [safeStatus, officerNotes ?? null, now, appId]
    );

    const appQuery = db.exec(`SELECT user_id, application_number, application_fee FROM loan_applications WHERE id = ?`, [appId]);
    let targetUserId = '';
    if (appQuery.length > 0 && appQuery[0].values.length > 0) {
      targetUserId = appQuery[0].values[0][0] as string;
      const appNo = appQuery[0].values[0][1] as string;
      const feeAmt = Number(appQuery[0].values[0][2] || 3390);
      const isVerified = safeStatus === 'VERIFIED';
      db.run(
        `INSERT INTO notifications (id, user_id, title, title_bn, message, message_bn, type, is_read, link, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, '/loan', ?)`,
        [
          `notif-fee-${Date.now()}`,
          targetUserId,
          isVerified ? 'Application Fee Verified' : 'Application Fee Rejected',
          isVerified ? 'আবেদন ফি যাচাই সম্পন্ন হয়েছে' : 'আবেদন ফি যাচাই ব্যর্থ হয়েছে',
          isVerified
            ? `Your application fee of ৳${feeAmt.toLocaleString()} for ${appNo} has been verified.`
            : `Your application fee receipt for ${appNo} was rejected. Please resubmit a valid payment receipt.`,
          isVerified
            ? `আপনার ${appNo} আবেদনের ফি (৳${feeAmt.toLocaleString('bn-BD')}) এডমিন দ্বারা যাচাই সম্পন্ন হয়েছে।`
            : `আপনার ${appNo} আবেদনের ফি রসিদ যাচাই করা যায়নি। অনুগ্রহ করে সঠিক পেমেন্ট তথ্য ও স্ক্রিনশট পুনরায় জমা দিন।`,
          isVerified ? 'SUCCESS' : 'WARNING',
          now,
        ]
      );
    }

    if (targetUserId) {
      await saveDbUserAsync(targetUserId);
    } else {
      await saveDbAsync();
    }

    return res.json({ success: true, feePaymentStatus: safeStatus, message: `Fee marked as ${safeStatus}` });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to verify application fee' });
  }
});

// 4. All Cheque Disbursement Requests
router.get('/disbursements', async (req: Request, res: Response) => {
  try {
    const db = await getDb();

    const query = db.exec(`
      SELECT r.id, r.user_id, r.bank_name, r.branch_name, r.bank_account_number,
             r.account_holder_name, r.cheque_number, r.amount, r.required_savings,
             r.savings_deposited, r.status, r.created_at,
             p.full_name, u.phone
      FROM loan_disbursement_requests r
      JOIN customer_profiles p ON r.user_id = p.user_id
      JOIN users u ON r.user_id = u.id
      ORDER BY r.created_at DESC
    `);

    if (query.length === 0) {
      return res.json({ disbursements: [] });
    }

    const disbursements = query[0].values.map((r) => ({
      id: r[0],
      userId: r[1],
      bankName: r[2],
      branchName: r[3],
      bankAccountNumber: r[4],
      accountHolderName: r[5],
      chequeNumber: r[6],
      amount: r[7],
      requiredSavings: r[8],
      savingsDeposited: r[9],
      status: r[10],
      createdAt: r[11],
      customerName: r[12],
      customerPhone: r[13],
    }));

    return res.json({ disbursements });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch disbursements' });
  }
});

// 5. Update Disbursement Status
router.post('/disbursements/:id/status', async (req: Request, res: Response) => {
  try {
    const disbId = req.params.id;
    const { status, savingsDeposited } = req.body;

    const db = await getDb();
    const now = new Date().toISOString();

    db.run(
      `UPDATE loan_disbursement_requests
       SET status = ?, savings_deposited = COALESCE(?, savings_deposited), disbursed_at = ?
       WHERE id = ?`,
      [status, savingsDeposited ? parseFloat(savingsDeposited) : null, status === 'DISBURSED' ? now : null, disbId]
    );

    await saveDbAsync();
    return res.json({ success: true, message: `Disbursement updated to ${status}` });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update disbursement' });
  }
});

// 6. Documents for an Application or Client User (Borrower, Nominee & Fee Receipt)
router.get('/documents/:identifier', async (req: Request, res: Response) => {
  try {
    const identifier = req.params.identifier;
    const db = await getDb();

    // Query documents matching either application_id OR user_id OR linked application's user_id
    const query = db.exec(
      `SELECT d.id, d.application_id, d.document_type, d.file_name, d.file_path, d.file_size, d.mime_type, d.verification_status, d.created_at, COALESCE(d.user_id, a.user_id) as owner_user_id
       FROM loan_documents d
       LEFT JOIN loan_applications a ON d.application_id = a.id
       WHERE d.application_id = ? OR d.user_id = ? OR a.user_id = ?
       ORDER BY d.created_at DESC`,
      [identifier, identifier, identifier]
    );

    if (query.length === 0) {
      return res.json({ documents: [] });
    }

    const documents = query[0].values.map((r) => ({
      id: r[0],
      applicationId: r[1],
      documentType: r[2],
      fileName: r[3],
      filePath: r[4],
      fileSize: r[5],
      mimeType: r[6],
      verificationStatus: r[7],
      createdAt: r[8],
      userId: r[9],
    }));

    return res.json({ documents });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch documents' });
  }
});

router.get('/documents/user/:userId', async (req: Request, res: Response) => {
  try {
    const userId = req.params.userId;
    const db = await getDb();

    const query = db.exec(
      `SELECT d.id, d.application_id, d.document_type, d.file_name, d.file_path, d.file_size, d.mime_type, d.verification_status, d.created_at
       FROM loan_documents d
       LEFT JOIN loan_applications a ON d.application_id = a.id
       WHERE d.user_id = ? OR a.user_id = ?
       ORDER BY d.created_at DESC`,
      [userId, userId]
    );

    if (query.length === 0) {
      return res.json({ documents: [] });
    }

    const documents = query[0].values.map((r) => ({
      id: r[0],
      applicationId: r[1],
      documentType: r[2],
      fileName: r[3],
      filePath: r[4],
      fileSize: r[5],
      mimeType: r[6],
      verificationStatus: r[7],
      createdAt: r[8],
    }));

    return res.json({ documents });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch user documents' });
  }
});

// Seed default KYC & Fee documents if an applicant is missing documents
router.post('/documents/seed-defaults/:identifier', async (_req: Request, res: Response) => {
  return res.json({ success: true, message: "Seed defaults disabled - only actual user uploads are preserved." });
});

// 7. Verify/Reject Document
router.post('/documents/:id/verify', async (req: Request, res: Response) => {
  try {
    const docId = req.params.id;
    const { status } = req.body; // 'VERIFIED' | 'REJECTED'

    const db = await getDb();
    const now = new Date().toISOString();

    db.run(
      `UPDATE loan_documents
       SET verification_status = ?, verified_by = 'ADMIN', verified_at = ?
       WHERE id = ?`,
      [status, now, docId]
    );

    await saveDbAsync();
    return res.json({ success: true, message: `Document marked as ${status}` });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to verify document' });
  }
});

// 8. Clients Management & Card Details
router.get('/clients', async (req: Request, res: Response) => {
  try {
    const db = await getDb();

    const docsQuery = db.exec(
      `SELECT id, application_id, user_id, document_type, file_name, file_path, file_size, mime_type, verification_status, created_at
       FROM loan_documents
       ORDER BY created_at DESC`
    );
    const allDocs = (docsQuery[0]?.values || []).map((r) => ({
      id: r[0] as string,
      applicationId: r[1] as string,
      userId: r[2] as string,
      documentType: r[3] as string,
      fileName: r[4] as string,
      filePath: r[5] as string,
      fileSize: r[6] as number,
      mimeType: r[7] as string,
      verificationStatus: r[8] as string,
      createdAt: r[9] as string,
    }));

    const query = db.exec(`
      SELECT u.id, u.phone, u.email, u.status as user_status, u.created_at,
             p.full_name, p.nid_number, p.district, p.upazila, p.occupation, p.monthly_income,
             p.nominee_name, p.nominee_relationship, p.nominee_phone, p.nominee_nid,
             a.id as account_id, a.account_number, a.available_balance, a.locked_savings_balance, a.status as account_status,
             (SELECT approved_amount FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as approved_loan,
             (SELECT requested_amount FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as requested_loan,
             (SELECT status FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as latest_app_status,
             (SELECT COUNT(*) FROM loan_documents d LEFT JOIN loan_applications app ON d.application_id = app.id WHERE d.user_id = u.id OR app.user_id = u.id) as doc_count,
             (SELECT id FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as latest_app_id,
             (SELECT application_number FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as latest_app_number,
             (SELECT fee_payment_method FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as fee_payment_method,
             (SELECT fee_transaction_id FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as fee_transaction_id,
             (SELECT fee_screenshot_path FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as fee_screenshot_path,
             (SELECT fee_payment_status FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as fee_payment_status,
             (SELECT application_fee FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as application_fee,
             p.date_of_birth, p.address, p.monthly_expenses, p.existing_loans,
             u.plain_password, p.photo_url,
             (SELECT tenure_months FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as tenure_months,
             (SELECT purpose FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as purpose,
             (SELECT purpose_details FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as purpose_details,
             (SELECT submitted_at FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as submitted_at,
             (SELECT fee_paid_at FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as fee_paid_at,
             (SELECT savings_required FROM loan_applications WHERE user_id = u.id ORDER BY submitted_at DESC LIMIT 1) as savings_required,
             a.card_number, a.card_expiry, a.card_cvv, a.card_holder_name, a.card_tier, a.card_theme, a.card_name_unlocked
      FROM users u
      LEFT JOIN customer_profiles p ON u.id = p.user_id
      LEFT JOIN accounts a ON u.id = a.user_id
      WHERE u.role = 'CUSTOMER'
      ORDER BY u.created_at DESC
    `);

    if (query.length === 0) {
      return res.json({ clients: [] });
    }

    const clients = query[0].values.map((r) => {
      const userId = r[0] as string;
      const latestAppId = (r[24] as string) || '';
      const approvedAmt = r[20] as number | null;
      const requestedAmt = r[21] as number | null;
      const askingBalance = approvedAmt || requestedAmt || 50000;

      const userDocs = allDocs.filter((d) => d.userId === userId || (latestAppId && d.applicationId === latestAppId));
      const docMap = new Map<string, typeof allDocs[0]>();
      for (const d of userDocs) {
        if (!docMap.has(d.documentType)) {
          docMap.set(d.documentType, d);
        }
      }

      const photoUrl = (r[36] as string) || '';
      const feeScreenshotPath = (r[28] as string) || '';
      if (photoUrl && !docMap.has('APPLICANT_PHOTO') && !docMap.has('BORROWER_PHOTO')) {
        docMap.set('APPLICANT_PHOTO', {
          id: `doc-photo-${userId}`,
          applicationId: latestAppId || `app-${userId}`,
          userId,
          documentType: 'APPLICANT_PHOTO',
          fileName: 'applicant_photo.jpg',
          filePath: photoUrl,
          fileSize: 0,
          mimeType: 'image/jpeg',
          verificationStatus: 'PENDING',
          createdAt: (r[4] as string) || new Date().toISOString(),
        });
      }
      if (feeScreenshotPath && !docMap.has('FEE_PAYMENT_SCREENSHOT')) {
        docMap.set('FEE_PAYMENT_SCREENSHOT', {
          id: `doc-fee-${userId}`,
          applicationId: latestAppId || `app-${userId}`,
          userId,
          documentType: 'FEE_PAYMENT_SCREENSHOT',
          fileName: 'fee_payment_screenshot.jpg',
          filePath: feeScreenshotPath,
          fileSize: 0,
          mimeType: 'image/jpeg',
          verificationStatus: 'PENDING',
          createdAt: (r[41] as string) || (r[4] as string) || new Date().toISOString(),
        });
      }

      const docsList = Array.from(docMap.values());
      const calcFee = Number(r[30]) || (askingBalance <= 500000 ? 3390 : 6690);

      return {
        id: userId,
        phone: r[1],
        email: r[2],
        userStatus: r[3],
        createdAt: r[4],
        fullName: cleanAdminDisplay(r[5], 'সম্মানিত গ্রাহক'),
        nidNumber: cleanAdminDisplay(r[6]),
        district: cleanAdminDisplay(r[7]),
        upazila: cleanAdminDisplay(r[8]),
        occupation: cleanAdminDisplay(r[9]),
        monthlyIncome: r[10] || 0,
        nomineeName: cleanAdminDisplay(r[11]),
        nomineeRelationship: cleanAdminDisplay(r[12]),
        nomineePhone: cleanAdminDisplay(r[13]),
        nomineeNid: cleanAdminDisplay(r[14]),
        accountId: r[15],
        accountNumber: r[16] || '—',
        availableBalance: (r[17] as number) || 0,
        lockedSavingsBalance: (r[18] as number) || 0,
        accountStatus: r[19] || 'ACTIVE',
        askingBalance,
        requestedAmount: requestedAmt || askingBalance,
        approvedAmount: approvedAmt,
        latestAppStatus: r[22] || 'NONE',
        documentCount: docsList.length || (r[23] as number) || 0,
        latestAppId: latestAppId || null,
        latestAppNumber: r[25] || null,
        feePaymentMethod: r[26] || null,
        feeTransactionId: cleanAdminDisplay(r[27], '') || null,
        feeScreenshotPath: feeScreenshotPath || docMap.get('FEE_PAYMENT_SCREENSHOT')?.filePath || null,
        feePaymentStatus: r[29] || 'PENDING',
        applicationFee: calcFee,
        dateOfBirth: cleanAdminDisplay(r[31]),
        address: cleanAdminDisplay(r[32]),
        monthlyExpenses: r[33] || 0,
        existingLoans: cleanAdminDisplay(r[34], 'কোনো ঋণ নেই'),
        plainPassword: r[35] || '',
        photoUrl: photoUrl || docMap.get('APPLICANT_PHOTO')?.filePath || docMap.get('BORROWER_PHOTO')?.filePath || '',
        tenureMonths: r[37] || 12,
        purpose: r[38] || 'ব্যবসায়িক ঋণ',
        purposeDetails: r[39] || '',
        submittedAt: r[40] || r[4],
        feePaidAt: r[41] || null,
        savingsRequired: r[42] || 0,
        cardNumber: (r[43] as string) || null,
        cardExpiry: (r[44] as string) || null,
        cardCvv: (r[45] as string) || null,
        cardHolderName: (r[46] as string) || null,
        cardTier: (r[47] as string) || 'world',
        cardTheme: (r[48] as string) || 'obsidian',
        cardNameUnlocked: Boolean(r[49]),
        documents: docsList,
      };
    });

    return res.json({ clients });
  } catch (err: any) {
    console.error('Admin /clients error:', err);
    return res.status(500).json({ error: 'Failed to fetch clients list' });
  }
});

// 9. Update Client Card & Account Balance (Asking Balance, Available Balance, Locked Savings, Status)
router.post('/clients/:userId/balance', async (req: Request, res: Response) => {
  try {
    const rawUserId = String(req.params.userId || '').trim();
    const {
      askingBalance,
      availableBalance,
      lockedSavingsBalance,
      cardStatus,
      notifyClient,
      phone,
      cardNumber,
      cardExpiry,
      cardCvv,
      cardHolderName,
      cardTier,
      cardTheme,
      cardNameUnlocked,
    } = req.body;

    const db = await getDb();
    const now = new Date().toISOString();

    // Resolve canonical SQLite user_id (handles usr-cust-*, u_{phone}, or phone fallback)
    const candidatePhone = String(phone || (rawUserId.startsWith('u_') ? rawUserId.slice(2) : '')).replace(/[^\d]/g, '').slice(-11);
    const userLookup = candidatePhone
      ? db.exec(`SELECT id FROM users WHERE id = ? OR phone = ? LIMIT 1`, [rawUserId, candidatePhone])
      : db.exec(`SELECT id FROM users WHERE id = ? LIMIT 1`, [rawUserId]);
    const userId = (userLookup[0]?.values?.[0]?.[0] as string) || rawUserId;

    // 1. Update or Create Accounts row so card balance & custom card styling ALWAYS persist
    const hasAccountUpdates =
      availableBalance !== undefined ||
      lockedSavingsBalance !== undefined ||
      cardStatus !== undefined ||
      cardNumber !== undefined ||
      cardExpiry !== undefined ||
      cardCvv !== undefined ||
      cardHolderName !== undefined ||
      cardTier !== undefined ||
      cardTheme !== undefined ||
      cardNameUnlocked !== undefined;

    if (hasAccountUpdates) {
      const accCheck = db.exec(`SELECT id FROM accounts WHERE user_id = ? LIMIT 1`, [userId]);
      const availVal = availableBalance !== undefined ? parseFloat(availableBalance) : null;
      const lockVal = lockedSavingsBalance !== undefined ? parseFloat(lockedSavingsBalance) : null;
      const cNumVal = cardNumber !== undefined ? (String(cardNumber).trim() || null) : undefined;
      const cExpVal = cardExpiry !== undefined ? (String(cardExpiry).trim() || null) : undefined;
      const cCvvVal = cardCvv !== undefined ? (String(cardCvv).trim() || null) : undefined;
      const cHolderVal = cardHolderName !== undefined ? (String(cardHolderName).trim() || null) : undefined;
      const cTierVal = cardTier !== undefined ? (String(cardTier).trim() || 'world') : undefined;
      const cThemeVal = cardTheme !== undefined ? (String(cardTheme).trim() || 'obsidian') : undefined;
      const cUnlockedVal = cardNameUnlocked !== undefined ? (cardNameUnlocked ? 1 : 0) : undefined;

      if (accCheck.length > 0 && accCheck[0].values.length > 0) {
        db.run(
          `UPDATE accounts
           SET available_balance = COALESCE(?, available_balance),
               locked_savings_balance = COALESCE(?, locked_savings_balance),
               status = COALESCE(?, status),
               card_number = CASE WHEN ? THEN ? ELSE card_number END,
               card_expiry = CASE WHEN ? THEN ? ELSE card_expiry END,
               card_cvv = CASE WHEN ? THEN ? ELSE card_cvv END,
               card_holder_name = CASE WHEN ? THEN ? ELSE card_holder_name END,
               card_tier = COALESCE(?, card_tier),
               card_theme = COALESCE(?, card_theme),
               card_name_unlocked = COALESCE(?, card_name_unlocked)
           WHERE user_id = ?`,
          [
            availVal,
            lockVal,
            cardStatus || null,
            cNumVal !== undefined ? 1 : 0, cNumVal ?? null,
            cExpVal !== undefined ? 1 : 0, cExpVal ?? null,
            cCvvVal !== undefined ? 1 : 0, cCvvVal ?? null,
            cHolderVal !== undefined ? 1 : 0, cHolderVal ?? null,
            cTierVal ?? null,
            cThemeVal ?? null,
            cUnlockedVal ?? null,
            userId
          ]
        );
      } else {
        const newAccId = `acc-${Date.now()}`;
        const accNo = `TF-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}`;
        db.run(
          `INSERT INTO accounts (
            id, account_number, user_id, account_type, currency, available_balance, locked_savings_balance, status,
            card_number, card_expiry, card_cvv, card_holder_name, card_tier, card_theme, card_name_unlocked, created_at
          ) VALUES (?, ?, ?, 'MICRO_SAVINGS', 'BDT', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newAccId,
            accNo,
            userId,
            availVal ?? 0,
            lockVal ?? 0,
            cardStatus || 'ACTIVE',
            cNumVal ?? null,
            cExpVal ?? null,
            cCvvVal ?? null,
            cHolderVal ?? null,
            cTierVal ?? 'world',
            cThemeVal ?? 'obsidian',
            cUnlockedVal ?? 0,
            now
          ]
        );
      }
    }

    // 2. Update Asking Balance on latest loan application (which drives the Virtual Card & Cheque display)
    if (askingBalance !== undefined) {
      const askAmt = parseFloat(askingBalance);
      const appQuery = db.exec(`SELECT id FROM loan_applications WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 1`, [userId]);
      if (appQuery.length > 0 && appQuery[0].values.length > 0) {
        const appId = appQuery[0].values[0][0] as string;
        db.run(
          `UPDATE loan_applications SET approved_amount = ?, requested_amount = ?, updated_at = ? WHERE id = ?`,
          [askAmt, askAmt, now, appId]
        );
      } else {
        const newAppId = `app-tf-${Date.now()}`;
        const newAppNum = `APP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        db.run(
          `INSERT INTO loan_applications (id, application_number, user_id, requested_amount, approved_amount, tenure_months, purpose, status, submitted_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 12, 'Business', 'APPROVED', ?, ?)`,
          [newAppId, newAppNum, userId, askAmt, askAmt, now, now]
        );
      }
    }

    // 3. Update savings table if locked savings was modified
    if (lockedSavingsBalance !== undefined) {
      const lockAmt = parseFloat(lockedSavingsBalance);
      db.run(
        `UPDATE savings SET paid_savings = ?, remaining_savings = MAX(0, required_savings - ?), updated_at = ? WHERE user_id = ?`,
        [lockAmt, lockAmt, now, userId]
      );
    }

    // 4. Send Instant Push/In-App Notification to Customer
    if (notifyClient !== false) {
      const askStr = askingBalance !== undefined ? `৳${parseFloat(askingBalance).toLocaleString('bn-BD')}` : '';
      const availStr = availableBalance !== undefined ? `৳${parseFloat(availableBalance).toLocaleString('bn-BD')}` : '';

      const notifMsgBn = `আপনার কার্ড ও ব্যাংক একাউন্টের ব্যালেন্স আপডেট করা হয়েছে। ${availStr ? `কার্ড ব্যালেন্স: ${availStr}` : ''} ${askStr ? `| ঋণ সীমা: ${askStr}` : ''}`;
      const notifMsgEn = `Your card & account balance has been updated. ${availableBalance ? `Card Balance: ৳${availableBalance}` : ''} ${askingBalance ? `| Limit: ৳${askingBalance}` : ''}`;

      db.run(
        `INSERT INTO notifications (id, user_id, title, title_bn, message, message_bn, type, is_read, link, created_at)
         VALUES (?, ?, 'Card Balance Updated', 'কার্ড ব্যালেন্স আপডেট হয়েছে', ?, ?, 'SUCCESS', 0, '/card', ?)`,
        [`notif-${Date.now()}`, userId, notifMsgEn, notifMsgBn, now]
      );
    }

    await saveDbUserAsync(userId);

    return res.json({
      success: true,
      message: 'ক্লায়েন্টের কার্ড ও একাউন্ট ব্যালেন্স সফলভাবে আপডেট করা হয়েছে!'
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update client card balance' });
  }
});

// 10. System Settings (App Customization)
router.get('/settings', async (req: Request, res: Response) => {
  try {
    const db = await getDb();
    const query = db.exec(`SELECT key, value, description FROM system_settings;`);

    const settings: Record<string, string> = {};
    if (query.length > 0) {
      query[0].values.forEach((row) => {
        settings[row[0] as string] = row[1] as string;
      });
    }

    return res.json({ settings });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to fetch system settings' });
  }
});

// 11. Save System Settings (App Customization)
router.post('/settings', async (req: Request, res: Response) => {
  try {
    const { settings } = req.body;
    if (!settings || typeof settings !== 'object') {
      return res.status(400).json({ error: 'Invalid settings payload' });
    }

    const db = await getDb();
    const now = new Date().toISOString();

    for (const [key, value] of Object.entries(settings)) {
      db.run(
        `INSERT OR REPLACE INTO system_settings (key, value, description, updated_at, updated_by)
         VALUES (?, ?, (SELECT description FROM system_settings WHERE key = ?), ?, 'ADMIN')`,
        [key, String(value), key, now]
      );
    }

    await saveDbAsync();
    return res.json({ success: true, message: 'অ্যাপস সেটিংস সফলভাবে সংরক্ষণ করা হয়েছে!' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to update system settings' });
  }
});

// 12. Full Data Export for Firestore Sync
router.get('/sync-export', async (req: Request, res: Response) => {
  try {
    const db = await getDb();
    
    // Clients
    const clientsQuery = db.exec(`
      SELECT u.id, u.phone, u.email, p.full_name, p.nid_number, p.district, p.upazila, p.occupation, p.monthly_income,
             p.nominee_name, p.nominee_relationship, p.nominee_phone, p.nominee_nid,
             a.account_number, a.available_balance, a.locked_savings_balance, a.status as account_status
      FROM users u
      LEFT JOIN customer_profiles p ON u.id = p.user_id
      LEFT JOIN accounts a ON u.id = a.user_id
      WHERE u.role = 'CUSTOMER'
    `);

    // Applications
    const appsQuery = db.exec(`
      SELECT id, application_number, user_id, requested_amount, approved_amount, tenure_months, purpose, status, submitted_at
      FROM loan_applications
    `);

    // Disbursements
    const disbQuery = db.exec(`
      SELECT id, user_id, bank_name, bank_account_number, cheque_number, amount, required_savings, status
      FROM loan_disbursement_requests
    `);

    return res.json({
      timestamp: new Date().toISOString(),
      clients: clientsQuery.length > 0 ? clientsQuery[0].values : [],
      applications: appsQuery.length > 0 ? appsQuery[0].values : [],
      disbursements: disbQuery.length > 0 ? disbQuery[0].values : []
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to export sync data' });
  }
});

// 12. Purge all dummy data / reset to clean state (leaving only Super Admin)
router.post('/clear-all-clients', async (req: Request, res: Response) => {
  try {
    const db = await getDb();
    db.run("DELETE FROM loan_disbursement_requests WHERE user_id != ?;", ["usr-admin-anwar"]);
    db.run("DELETE FROM loan_documents WHERE application_id IN (SELECT id FROM loan_applications WHERE user_id != ?);", ["usr-admin-anwar"]);
    db.run("DELETE FROM loan_applications WHERE user_id != ?;", ["usr-admin-anwar"]);
    db.run("DELETE FROM savings WHERE user_id != ?;", ["usr-admin-anwar"]);
    db.run("DELETE FROM accounts WHERE user_id != ?;", ["usr-admin-anwar"]);
    db.run("DELETE FROM customer_profiles WHERE user_id != ?;", ["usr-admin-anwar"]);
    db.run("DELETE FROM users WHERE role != 'SUPER_ADMIN';");
    await saveDbAsync();
    await clearCloudFirestoreData();
    return res.json({ success: true, message: 'সমস্ত ডামি ডাটা মুছে ক্লিন করা হয়েছে।' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to clear dummy data' });
  }
});

export default router;

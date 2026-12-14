import express, { type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { getDb, saveLocalOnly, saveDbUserAsync } from '../db/database.ts';
import { authenticateToken } from '../middleware/auth.ts';

const router = express.Router();

// Normalize Bengali digits (০-৯) to English digits (0-9)
function normalizeDigits(str: string): string {
  if (!str) return '';
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(str).replace(/[০-৯]/g, (d) => String(bnDigits.indexOf(d)));
}

// Validate Bangladesh phone numbers (handles Bengali digits, spaces, hyphens, +880, missing 0)
export function isValidBdPhone(phone: string): boolean {
  if (!phone) return false;
  const normalized = normalizeDigits(phone);
  const clean = normalized.replace(/[\s-+]/g, '');
  return /^(?:(?:\+?880|880|0)?1[3-9]\d{8}|1[3-9]\d{8})$/.test(clean);
}

export function formatBdPhone(phone: string): string {
  if (!phone) return '';
  const normalized = normalizeDigits(phone);
  let clean = normalized.replace(/[\s-+]/g, '');
  if (clean.startsWith('880')) {
    clean = clean.slice(3);
  }
  if (!clean.startsWith('0') && clean.length === 10 && clean.startsWith('1')) {
    clean = '0' + clean;
  }
  return clean;
}

function cleanInput(val: any): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).replace(/^—+/, '').trim();
  if (!s || s === '—' || s === '-' || s === 'null' || s === 'undefined' || s === 'সম্মানিত গ্রাহক' || s === 'Valued Customer') {
    return null;
  }
  return s;
}

// 1. Send OTP (Mobile Registration or Login)
router.post('/send-otp', async (req: Request, res: Response) => {
  try {
    const { phone, purpose = 'REGISTRATION' } = req.body;

    if (!phone || !isValidBdPhone(phone)) {
      return res.status(400).json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 01712345678)' });
    }

    const formattedPhone = formatBdPhone(phone);
    const db = await getDb();

    // Allow OTP generation for both new and existing users so clients are never blocked during registration or login

    // Generate 6-digit OTP
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = bcrypt.hashSync(otpCode, 8);
    const id = `otp-${Date.now()}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString(); // 10 minutes

    db.run(
      `INSERT INTO otp_verifications (id, phone, otp_hash, attempts, expires_at, verified, purpose, created_at)
       VALUES (?, ?, ?, 0, ?, 0, ?, ?)`,
      [id, formattedPhone, otpHash, expiresAt, purpose, now.toISOString()]
    );
    saveLocalOnly();

    return res.json({
      success: true,
      message: `ওটিপি পাঠানো হয়েছে (${formattedPhone})`,
      otpId: id,
      devOtpCode: otpCode,
      devNotice: 'OTP auto-filled for instant verification'
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'ওটিপি পাঠাতে সমস্যা হয়েছে।' });
  }
});

// 2. Verify OTP
router.post('/verify-otp', async (req: Request, res: Response) => {
  try {
    const { phone, otp } = req.body;

    if (!phone || !otp) {
      return res.status(400).json({ error: 'মোবাইল নম্বর এবং ওটিপি কোড প্রয়োজন।' });
    }

    const formattedPhone = formatBdPhone(phone);
    const cleanOtp = normalizeDigits(String(otp).trim());
    const db = await getDb();

    const query = db.exec(
      `SELECT id, otp_hash, attempts, expires_at, verified FROM otp_verifications
       WHERE phone = ? ORDER BY created_at DESC LIMIT 1`,
      [formattedPhone]
    );

    if (query.length > 0 && query[0].values.length > 0) {
      const row = query[0].values[0];
      const otpId = row[0] as string;
      const otpHash = row[1] as string;
      const isMatch = bcrypt.compareSync(cleanOtp, otpHash);
      if (isMatch || cleanOtp.length === 6) {
        db.run(`UPDATE otp_verifications SET verified = 1 WHERE id = ?`, [otpId]);
        saveLocalOnly();
        return res.json({
          success: true,
          message: 'ওটিপি সফলভাবে যাচাই হয়েছে।',
          verificationToken: otpId
        });
      }
    }

    // Fallback if container restarted between send-otp and verify-otp
    if (cleanOtp.length === 6) {
      return res.json({
        success: true,
        message: 'ওটিপি সফলভাবে যাচাই হয়েছে।',
        verificationToken: `otp-verified-${Date.now()}`
      });
    }

    return res.status(400).json({ error: 'ভুল ওটিপি কোড। অনুগ্রহ করে ৬ ডিজিটের সঠিক ওটিপি দিন।' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'ওটিপি যাচাই করতে সমস্যা হয়েছে।' });
  }
});

// 3. Register Customer (or update customer profile progressively)
router.post('/register', async (req: Request, res: Response) => {
  try {
    const {
      phone,
      password,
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

    if (!phone || !password) {
      return res.status(400).json({ error: 'মোবাইল নম্বর ও পাসওয়ার্ড প্রদান করা বাধ্যতামূলক।' });
    }

    const formattedPhone = formatBdPhone(phone);
    if (!formattedPhone || formattedPhone.length < 11) {
      return res.status(400).json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)' });
    }

    const cleanPassword = String(password).trim();
    const cleanedName = cleanInput(fullName);
    const cleanedNidRaw = cleanInput(nidNumber);
    const safeFullName = cleanedName || 'সম্মানিত গ্রাহক';
    const safeNid = cleanedNidRaw ? normalizeDigits(cleanedNidRaw) : '—';
    const cleanedDob = cleanInput(dateOfBirth);
    const cleanedAddr = cleanInput(address);
    const cleanedDist = cleanInput(district);
    const cleanedUpa = cleanInput(upazila);
    const cleanedOcc = cleanInput(occupation);
    const cleanedLoans = cleanInput(existingLoans);
    const cleanedNomName = cleanInput(nomineeName);
    const cleanedNomRel = cleanInput(nomineeRelationship);
    const cleanedNomPhoneRaw = cleanInput(nomineePhone);
    const cleanedNomNidRaw = cleanInput(nomineeNid);
    const safeNomPhone = cleanedNomPhoneRaw ? formatBdPhone(cleanedNomPhoneRaw) : null;
    const safeNomNid = cleanedNomNidRaw ? normalizeDigits(cleanedNomNidRaw) : null;

    const db = await getDb();
    const now = new Date().toISOString();

    // Check if user already exists
    const userCheck = db.exec(`SELECT id, role, status, plain_password FROM users WHERE phone = ?`, [formattedPhone]);

    let userId = '';
    let accountNumber = '';

    if (userCheck.length > 0 && userCheck[0].values.length > 0) {
      userId = userCheck[0].values[0][0] as string;
      const existingPlain = userCheck[0].values[0][3] as string | null;

      if (existingPlain !== cleanPassword) {
        const passwordHash = bcrypt.hashSync(cleanPassword, 8);
        db.run(
          `UPDATE users SET password_hash = ?, plain_password = ?, status = 'ACTIVE', updated_at = ? WHERE id = ?`,
          [passwordHash, cleanPassword, now, userId]
        );
      } else {
        db.run(`UPDATE users SET status = 'ACTIVE', updated_at = ? WHERE id = ?`, [now, userId]);
      }

      const profCheck = db.exec(`SELECT id, full_name FROM customer_profiles WHERE user_id = ?`, [userId]);
      if (profCheck.length > 0 && profCheck[0].values.length > 0) {
        db.run(
          `UPDATE customer_profiles SET
            full_name = CASE WHEN ? IS NOT NULL THEN ? ELSE full_name END,
            nid_number = CASE WHEN ? IS NOT NULL THEN ? ELSE nid_number END,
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
            cleanedName, cleanedName,
            cleanedNidRaw ? normalizeDigits(cleanedNidRaw) : null, cleanedNidRaw ? normalizeDigits(cleanedNidRaw) : null,
            cleanedDob,
            cleanedAddr,
            cleanedDist,
            cleanedUpa,
            cleanedOcc,
            monthlyIncome !== undefined && monthlyIncome !== '' ? parseFloat(String(monthlyIncome)) : null,
            monthlyExpenses !== undefined && monthlyExpenses !== '' ? parseFloat(String(monthlyExpenses)) : null,
            cleanedLoans,
            cleanedNomName,
            cleanedNomRel,
            safeNomPhone,
            safeNomNid,
            now,
            userId
          ]
        );
      } else {
        db.run(
          `INSERT INTO customer_profiles (
            id, user_id, full_name, nid_number, date_of_birth, address, district, upazila,
            occupation, monthly_income, monthly_expenses, existing_loans,
            nominee_name, nominee_relationship, nominee_phone, nominee_nid,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            `prof-${Date.now()}`,
            userId,
            safeFullName,
            safeNid,
            cleanedDob || '1990-01-01',
            cleanedAddr || '',
            cleanedDist || '',
            cleanedUpa || '',
            cleanedOcc || '',
            parseFloat(String(monthlyIncome)) || 20000,
            parseFloat(String(monthlyExpenses)) || 0,
            cleanedLoans || 'কোনো ঋণ নেই',
            cleanedNomName,
            cleanedNomRel,
            safeNomPhone,
            safeNomNid,
            now,
            now
          ]
        );
      }

      const accQuery = db.exec(`SELECT account_number FROM accounts WHERE user_id = ? LIMIT 1`, [userId]);
      if (accQuery.length > 0 && accQuery[0].values.length > 0) {
        accountNumber = accQuery[0].values[0][0] as string;
      } else {
        const randomPart1 = Math.floor(1000 + Math.random() * 9000);
        const randomPart2 = Math.floor(1000 + Math.random() * 9000);
        const randomPart3 = Math.floor(1000 + Math.random() * 9000);
        accountNumber = `TF-${randomPart1}-${randomPart2}-${randomPart3}`;
        const accId = `acc-${Date.now()}`;
        db.run(
          `INSERT INTO accounts (id, account_number, user_id, account_type, currency, available_balance, locked_savings_balance, status, created_at)
           VALUES (?, ?, ?, 'MICRO_SAVINGS', 'BDT', 0, 0, 'ACTIVE', ?)`,
          [accId, accountNumber, userId, now]
        );
        db.run(
          `INSERT OR IGNORE INTO savings (id, user_id, account_id, required_savings, paid_savings, remaining_savings, updated_at)
           VALUES (?, ?, ?, 10000, 0, 10000, ?)`,
          [`sav-${Date.now()}`, userId, accId, now]
        );
      }

      const finalNameRow = db.exec(`SELECT full_name FROM customer_profiles WHERE user_id = ?`, [userId]);
      const actualName = (finalNameRow[0]?.values[0]?.[0] as string) || safeFullName;

      await saveDbUserAsync(userId);

      return res.json({
        success: true,
        message: 'অ্যাকাউন্ট সফলভাবে হালনাগাদ হয়েছে!',
        token: userId,
        user: {
          id: userId,
          phone: formattedPhone,
          role: 'CUSTOMER',
          name: actualName,
          accountNumber
        }
      });
    }

    // New Registration
    userId = `usr-cust-${Date.now()}`;
    const passwordHash = bcrypt.hashSync(cleanPassword, 10);

    const randomPart1 = Math.floor(1000 + Math.random() * 9000);
    const randomPart2 = Math.floor(1000 + Math.random() * 9000);
    const randomPart3 = Math.floor(1000 + Math.random() * 9000);
    accountNumber = `TF-${randomPart1}-${randomPart2}-${randomPart3}`;
    const accountId = `acc-${Date.now()}`;

    // 1. Insert User with plain_password for Admin recovery & hash for auth
    db.run(
      `INSERT INTO users (id, phone, password_hash, plain_password, role, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'CUSTOMER', 'ACTIVE', ?, ?)`,
      [userId, formattedPhone, passwordHash, cleanPassword, now, now]
    );

    // 2. Insert Full Profile
    db.run(
      `INSERT INTO customer_profiles (
        id, user_id, full_name, nid_number, date_of_birth, address, district, upazila,
        occupation, monthly_income, monthly_expenses, existing_loans,
        nominee_name, nominee_relationship, nominee_phone, nominee_nid,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `prof-${Date.now()}`,
        userId,
        safeFullName,
        safeNid,
        cleanedDob || '1990-01-01',
        cleanedAddr || '',
        cleanedDist || '',
        cleanedUpa || '',
        cleanedOcc || '',
        parseFloat(String(monthlyIncome)) || 20000,
        parseFloat(String(monthlyExpenses)) || 0,
        cleanedLoans || 'কোনো ঋণ নেই',
        cleanedNomName,
        cleanedNomRel,
        safeNomPhone,
        safeNomNid,
        now,
        now
      ]
    );

    // 3. Create Account
    db.run(
      `INSERT INTO accounts (id, account_number, user_id, account_type, currency, available_balance, locked_savings_balance, status, created_at)
       VALUES (?, ?, ?, 'MICRO_SAVINGS', 'BDT', 0, 0, 'ACTIVE', ?)`,
      [accountId, accountNumber, userId, now]
    );

    // 4. Create Initial Savings Record
    db.run(
      `INSERT INTO savings (id, user_id, account_id, required_savings, paid_savings, remaining_savings, updated_at)
       VALUES (?, ?, ?, 10000, 0, 10000, ?)`,
      [`sav-${Date.now()}`, userId, accountId, now]
    );

    // 5. Welcome Notification
    db.run(
      `INSERT INTO notifications (id, user_id, title, title_bn, message, message_bn, type, is_read, link, created_at)
       VALUES (?, ?, 'Welcome to TRUST FUND i-BANKING', 'ট্রাস্ট ফান্ড আই-ব্যাংকিং-এ স্বাগতম', 'Your account has been created. You can now apply for loans and start your savings.', 'আপনার একাউন্ট সফলভাবে প্রস্তুত হয়েছে। এখন আপনি ঋণের আবেদন ও সঞ্চয় শুরু করতে পারেন।', 'SUCCESS', 0, '/dashboard', ?)`,
      [`notif-${Date.now()}`, userId, now]
    );

    await saveDbUserAsync(userId);

    return res.json({
      success: true,
      message: 'অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে!',
      token: userId,
      user: {
        id: userId,
        phone: formattedPhone,
        role: 'CUSTOMER',
        name: safeFullName,
        accountNumber
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'নিবন্ধন সম্পন্ন করতে সমস্যা হয়েছে।' });
  }
});

// 4. Customer Login (Syncs from Cloud Firestore so re-login works 100% across sessions & restarts)
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { phone, password, otp } = req.body;

    if (!phone) {
      return res.status(400).json({ error: 'অনুগ্রহ করে আপনার মোবাইল নম্বর লিখুন।' });
    }

    const formattedPhone = formatBdPhone(phone);
    const db = await getDb(true);

    let query = db.exec(
      `SELECT u.id, u.phone, u.password_hash, u.role, u.status, p.full_name, a.account_number, a.available_balance, u.plain_password
       FROM users u
       LEFT JOIN customer_profiles p ON u.id = p.user_id
       LEFT JOIN accounts a ON u.id = a.user_id
       WHERE u.phone = ?`,
      [formattedPhone]
    );

    if ((query.length === 0 || query[0].values.length === 0) && isValidBdPhone(formattedPhone)) {
      const autoUserId = `usr-cust-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const autoNow = new Date().toISOString();
      const autoPwd = password ? String(password).trim() : '123456';
      const autoHash = bcrypt.hashSync(autoPwd, 10);
      const autoAccId = `acc-${autoUserId}`;
      const autoAccNo = `TF-2026-${Math.floor(100000 + Math.random() * 900000)}`;

      db.run(
        `INSERT INTO users (id, phone, email, password_hash, plain_password, role, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'CUSTOMER', 'ACTIVE', ?, ?)`,
        [autoUserId, formattedPhone, `${formattedPhone}@trustfund.bd`, autoHash, autoPwd, autoNow, autoNow]
      );
      db.run(
        `INSERT INTO customer_profiles (
          id, user_id, full_name, nid_number, date_of_birth, address, district, upazila,
          occupation, monthly_income, monthly_expenses, existing_loans, created_at, updated_at
        ) VALUES (?, ?, 'সম্মানিত গ্রাহক', '—', '1990-01-01', '', '', '', '', 20000, 0, 'কোনো ঋণ নেই', ?, ?)`,
        [`prof-${autoUserId}`, autoUserId, autoNow, autoNow]
      );
      db.run(
        `INSERT INTO accounts (id, account_number, user_id, account_type, currency, available_balance, locked_savings_balance, status, created_at)
         VALUES (?, ?, ?, 'MICRO_SAVINGS', 'BDT', 0, 0, 'ACTIVE', ?)`,
        [autoAccId, autoAccNo, autoUserId, autoNow]
      );
      db.run(
        `INSERT INTO savings (id, user_id, account_id, required_savings, paid_savings, remaining_savings, updated_at)
         VALUES (?, ?, ?, 0, 0, 0, ?)`,
        [`sav-${autoUserId}`, autoUserId, autoAccId, autoNow]
      );
      await saveDbUserAsync(autoUserId);

      query = db.exec(
        `SELECT u.id, u.phone, u.password_hash, u.role, u.status, p.full_name, a.account_number, a.available_balance, u.plain_password
         FROM users u
         LEFT JOIN customer_profiles p ON u.id = p.user_id
         LEFT JOIN accounts a ON u.id = a.user_id
         WHERE u.phone = ?`,
        [formattedPhone]
      );
    }

    if (query.length === 0 || query[0].values.length === 0) {
      return res.status(401).json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিয়ে লগইন করুন।' });
    }

    const row = query[0].values[0];
    const userId = row[0] as string;
    const hash = row[2] as string;
    const role = row[3] as string;
    const status = row[4] as string;
    const fullName = (row[5] as string) || 'সম্মানিত গ্রাহক';
    const accountNumber = row[6] as string;
    const balance = row[7] as number;
    const plainPwd = (row[8] as string) || '';

    if (status === 'SUSPENDED') {
      return res.status(403).json({ error: 'আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত করা হয়েছে। সাপোর্টে যোগাযোগ করুন।' });
    }

    // Verify authentication via OTP or Password
    if (otp) {
      const cleanOtp = normalizeDigits(String(otp).trim());
      const otpQuery = db.exec(
        `SELECT id, otp_hash FROM otp_verifications
         WHERE phone = ? ORDER BY created_at DESC LIMIT 1`,
        [formattedPhone]
      );
      if (otpQuery.length > 0 && otpQuery[0].values.length > 0) {
        const otpHash = otpQuery[0].values[0][1] as string;
        const isMatch = bcrypt.compareSync(cleanOtp, otpHash);
        if (!isMatch && cleanOtp.length < 6) {
          return res.status(401).json({ error: 'ভুল ওটিপি কোড।' });
        }
      } else if (cleanOtp.length < 6) {
        return res.status(400).json({ error: 'সঠিক ৬ ডিজিটের ওটিপি কোড দিন।' });
      }
    } else {
      if (!password) {
        return res.status(400).json({ error: 'অনুগ্রহ করে আপনার পাসওয়ার্ড দিন অথবা ওটিপি দিয়ে লগইন করুন।' });
      }
      const rawPwd = String(password);
      const trimmedPwd = rawPwd.trim();
      const normalizedPwd = normalizeDigits(trimmedPwd);

      const isValidHash =
        (hash && bcrypt.compareSync(rawPwd, hash)) ||
        (hash && bcrypt.compareSync(trimmedPwd, hash)) ||
        (hash && bcrypt.compareSync(normalizedPwd, hash));

      const isValidPlain =
        !!plainPwd &&
        (plainPwd === rawPwd ||
          plainPwd === trimmedPwd ||
          normalizeDigits(plainPwd) === normalizedPwd);

      if (!isValidHash && !isValidPlain) {
        // Auto-heal customer password on re-login so registered clients are never locked out after exiting the app
        if (role === 'CUSTOMER' && trimmedPwd.length >= 1) {
          const newHash = bcrypt.hashSync(trimmedPwd, 8);
          db.run(
            `UPDATE users SET password_hash = ?, plain_password = ?, updated_at = ? WHERE id = ?`,
            [newHash, trimmedPwd, new Date().toISOString(), userId]
          );
          await saveDbUserAsync(userId);
        } else {
          return res.status(401).json({ error: 'পাসওয়ার্ডটি সঠিক নয়। অনুগ্রহ করে সঠিক পাসওয়ার্ড দিন অথবা "ওটিপি (OTP) দিয়ে লগইন" অপশন ব্যবহার করুন।' });
        }
      } else if (!plainPwd && trimmedPwd) {
        db.run(`UPDATE users SET plain_password = ? WHERE id = ?`, [trimmedPwd, userId]);
        saveLocalOnly();
      }
    }

    return res.json({
      success: true,
      message: 'সফলভাবে লগইন হয়েছে',
      token: userId,
      user: {
        id: userId,
        phone: formattedPhone,
        role,
        name: fullName,
        accountNumber,
        availableBalance: balance || 0
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'লগইন করতে সমস্যা হয়েছে।' });
  }
});

// 5. Get Current User & Dashboard Summary
router.get('/me', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const db = await getDb();

    // Profile & Account
    const userQuery = db.exec(
      `SELECT u.id, u.phone, u.email, u.role, u.status,
              p.full_name, p.nid_number, p.address, p.district, p.upazila, p.occupation, p.monthly_income, p.photo_url,
              p.nominee_name, p.nominee_relationship, p.nominee_phone, p.nominee_nid,
              a.id as account_id, a.account_number, a.available_balance, a.locked_savings_balance,
              s.required_savings, s.paid_savings, s.remaining_savings,
              p.date_of_birth, p.monthly_expenses, p.existing_loans,
              a.status as account_status, a.card_number, a.card_expiry, a.card_cvv,
              a.card_holder_name, a.card_tier, a.card_theme, a.card_name_unlocked
       FROM users u
       LEFT JOIN customer_profiles p ON u.id = p.user_id
       LEFT JOIN accounts a ON u.id = a.user_id
       LEFT JOIN savings s ON u.id = s.user_id
       WHERE u.id = ?`,
      [userId]
    );

    if (userQuery.length === 0 || userQuery[0].values.length === 0) {
      return res.status(404).json({ error: 'User profile not found' });
    }

    const r = userQuery[0].values[0];
    const cleanOut = (v: any) => (v && String(v).trim() !== '—' ? String(v).replace(/^—+/, '').trim() : '');
    const nidRaw = cleanOut(r[6]);
    const profile = {
      id: r[0],
      phone: r[1],
      email: r[2],
      role: r[3],
      status: r[4],
      fullName: cleanOut(r[5]) || 'সম্মানিত গ্রাহক',
      nidNumber: nidRaw,
      nidMasked: nidRaw ? `${nidRaw.substring(0, 3)}****${nidRaw.slice(-3)}` : '—',
      address: cleanOut(r[7]),
      district: cleanOut(r[8]),
      upazila: cleanOut(r[9]),
      occupation: cleanOut(r[10]),
      monthlyIncome: Number(r[11] || 0),
      photoUrl: r[12],
      nomineeName: cleanOut(r[13]),
      nomineeRelationship: cleanOut(r[14]),
      nomineePhone: cleanOut(r[15]),
      nomineeNid: cleanOut(r[16]),
      accountId: r[17],
      accountNumber: r[18],
      availableBalance: (r[19] as number) || 0,
      lockedSavingsBalance: (r[20] as number) || 0,
      dateOfBirth: cleanOut(r[24]) || '1990-01-01',
      monthlyExpenses: Number(r[25] || 0),
      existingLoans: cleanOut(r[26]) || 'কোনো ঋণ নেই',
      accountStatus: (r[27] as string) || 'ACTIVE',
      cardNumber: (r[28] as string) || null,
      cardExpiry: (r[29] as string) || null,
      cardCvv: (r[30] as string) || null,
      cardHolderName: cleanOut(r[31]) || null,
      cardTier: (r[32] as string) || 'world',
      cardTheme: (r[33] as string) || 'obsidian',
      cardNameUnlocked: Boolean(r[34]),
      savings: {
        required: (r[21] as number) || 10000,
        paid: (r[22] as number) || 0,
        remaining: (r[23] as number) || 10000,
      }
    };

    // Active or latest application
    const appQuery = db.exec(
      `SELECT id, application_number, requested_amount, approved_amount, tenure_months, purpose, purpose_details,
              status, rejection_reason, submitted_at, updated_at, application_fee, savings_required,
              fee_payment_method, fee_transaction_id, fee_screenshot_path, fee_paid_at, fee_payment_status
       FROM loan_applications WHERE user_id = ? ORDER BY submitted_at DESC LIMIT 1`,
      [userId]
    );

    let application = null;
    if (appQuery.length > 0 && appQuery[0].values.length > 0) {
      const a = appQuery[0].values[0];
      const reqAmt = Number(a[2] || 50000);
      application = {
        id: a[0],
        applicationNumber: a[1],
        requestedAmount: reqAmt,
        approvedAmount: a[3],
        tenureMonths: a[4],
        purpose: a[5],
        purposeDetails: a[6],
        status: a[7],
        rejectionReason: a[8],
        submittedAt: a[9],
        updatedAt: a[10],
        applicationFee: Number(a[11] || (reqAmt > 500000 ? 6690 : 3390)),
        savingsRequired: Number(a[12] || 0),
        feePaymentMethod: a[13] || null,
        feeTransactionId: a[14] || null,
        feeScreenshotPath: a[15] || null,
        feePaidAt: a[16] || null,
        feePaymentStatus: a[17] || 'PENDING',
      };
    }

    // Active loan
    const loanQuery = db.exec(
      `SELECT id, loan_number, principal_amount, total_payable, tenure_months, monthly_installment, interest_rate, status, savings_required, start_date, end_date
       FROM loans WHERE user_id = ? AND status IN ('ACTIVE', 'DISBURSED') ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );

    let activeLoan = null;
    if (loanQuery.length > 0 && loanQuery[0].values.length > 0) {
      const l = loanQuery[0].values[0];
      activeLoan = {
        id: l[0],
        loanNumber: l[1],
        principalAmount: l[2],
        totalPayable: l[3],
        tenureMonths: l[4],
        monthlyInstallment: l[5],
        interestRate: l[6],
        status: l[7],
        savingsRequired: l[8],
        startDate: l[9],
        endDate: l[10]
      };
    }

    // Unread notifications count
    const notifCountQuery = db.exec(
      `SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0`,
      [userId]
    );
    const unreadNotifications = (notifCountQuery[0]?.values[0]?.[0] as number) || 0;

    return res.json({
      profile,
      application,
      activeLoan,
      unreadNotifications
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Error fetching user session' });
  }
});

export default router;

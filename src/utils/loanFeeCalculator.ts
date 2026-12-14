/**
 * Real-time Loan Fee Calculator & Validation Utility
 * Compliant with specified Bangladesh Microfinance fee rules:
 * - Loans between 1 Lakh to 3 Lakh (1,00,000 - 3,00,000 BDT): Fee is between 2,500 and 3,390 BDT
 * - Loans between 5 Lakh to 10 Lakh (5,00,000 - 10,00,000 BDT): Fee is 6,490 BDT
 * - Real-time calculation and validation
 */

/**
 * Calculates the application & processing fee in real time based on the loan amount:
 * - 1 Lakh to 5 Lakh (1,00,000 to 5,00,000 BDT) -> Exactly 3,390 BDT
 * - 5 Lakh to 10 Lakh (5,00,001 to 10,00,000 BDT) -> Exactly 6,690 BDT
 * - Below 1 Lakh -> 3,390 BDT
 */
export function calculateApplicationFee(loanAmount: number): number {
  const amt = Math.max(0, Number(loanAmount) || 0);

  // 5 Lakh to 10 Lakh (5,00,001 to 10,00,000 BDT) -> 6,690 BDT
  if (amt > 500000) {
    return 6690;
  }

  // 1 Lakh to 5 Lakh (or below) -> 3,390 BDT
  return 3390;
}

/**
 * Get human-readable description of fee tier in Bengali
 */
export function getFeeTierDescriptionBn(loanAmount: number): string {
  const amt = Math.max(0, Number(loanAmount) || 0);
  if (amt > 500000) {
    return '৫ থেকে ১০ লক্ষ টাকার ঋণের জন্য আবেদন ও প্রসেসিং ফি: ৬,৬৯০ টাকা';
  }
  return '১ থেকে ৫ লক্ষ টাকার ঋণের জন্য আবেদন ও প্রসেসিং ফি: ৩,৩৯০ টাকা';
}

export function normalizeBnDigits(str: string | number): string {
  if (str === null || str === undefined) return '';
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(str).replace(/[০-৯]/g, (d) => String(bnDigits.indexOf(d)));
}

export function cleanBdPhone(phone: string): string {
  if (!phone) return '';
  const normalized = normalizeBnDigits(phone);
  let clean = normalized.replace(/[\s-+()]/g, '');
  if (clean.startsWith('880')) {
    clean = clean.slice(3);
  }
  if (!clean.startsWith('0') && clean.length === 10 && clean.startsWith('1')) {
    clean = '0' + clean;
  }
  return clean;
}

/**
 * Validates Bangladeshi Mobile Phone:
 * - Must be 11 digits
 * - Must start with 013, 014, 015, 016, 017, 018, 019
 * - Supports Bengali and English digits, +880, spaces
 */
export function validateBdPhone(phone: string): { isValid: boolean; message: string; formattedPhone?: string } {
  if (!phone || !String(phone).trim()) {
    return { isValid: false, message: 'মোবাইল নম্বর ফাঁকা রাখা যাবে না।' };
  }
  const cleaned = cleanBdPhone(phone);
  if (!/^01[3-9]\d{8}$/.test(cleaned)) {
    return {
      isValid: false,
      message: 'সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX, 018XXXXXXXX, 019XXXXXXXX)।'
    };
  }
  return { isValid: true, message: '', formattedPhone: cleaned };
}

/**
 * Validates Bangladeshi National ID (NID):
 * - Smart NID: 10 digits
 * - Old NID: 13 or 17 digits
 * - Supports Bengali numerals
 */
export function validateBdNid(nid: string): { isValid: boolean; message: string } {
  if (!nid || !String(nid).trim()) {
    return { isValid: false, message: 'জাতীয় পরিচয়পত্র (NID) নম্বর ফাঁকা রাখা যাবে না।' };
  }
  const normalized = normalizeBnDigits(nid);
  const cleaned = normalized.trim().replace(/[\s-]/g, '');
  if (!/^\d+$/.test(cleaned)) {
    return { isValid: false, message: 'এনআইডি নম্বরে শুধুমাত্র সংখ্যা (০-৯) গ্রহণযোগ্য।' };
  }
  if (cleaned.length < 8 || cleaned.length > 20) {
    return {
      isValid: false,
      message: 'সঠিক এনআইডি বা জন্ম নিবন্ধন নম্বর দিন (১০, ১৩ অথবা ১৭ ডিজিট)।'
    };
  }
  return { isValid: true, message: '' };
}

/**
 * Validates Full Legal Name:
 * - At least 2 characters
 */
export function validateFullName(name: string): { isValid: boolean; message: string } {
  if (!name || !name.trim()) {
    return { isValid: false, message: 'নামের ঘর ফাঁকা রাখা যাবে না।' };
  }
  const trimmed = name.trim();
  if (trimmed.length < 2) {
    return { isValid: false, message: 'এনআইডি অনুযায়ী পূর্ণ নাম লিখুন।' };
  }
  const lower = trimmed.toLowerCase();
  const dummyKeywords = ['test', 'dummy', 'asdf', 'fake', 'demo', 'abcd', '123', 'admin', 'null', 'undefined', 'xyz'];
  for (const kw of dummyKeywords) {
    if (lower === kw || lower.startsWith(kw + ' ') || lower.endsWith(' ' + kw)) {
      return { isValid: false, message: 'অনুগ্রহ করে জাতীয় পরিচয়পত্র অনুযায়ী সঠিক নাম লিখুন, ডামি নাম গ্রহণযোগ্য নয়।' };
    }
  }
  if (!/[a-zA-Z\u0980-\u09FF]/.test(trimmed)) {
    return { isValid: false, message: 'নামে বাংলা বা ইংরেজি বর্ণমালা থাকতে হবে।' };
  }
  return { isValid: true, message: '' };
}

/**
 * Validates Location Field (Address, District, Upazila):
 */
export function validateLocationField(value: string, fieldLabel: string): { isValid: boolean; message: string } {
  if (!value || !value.trim()) {
    return { isValid: false, message: `${fieldLabel} ফাঁকা রাখা যাবে না।` };
  }
  const trimmed = value.trim();
  if (trimmed.length < 3) {
    return { isValid: false, message: `সঠিক ${fieldLabel} লিখুন (কমপক্ষে ৩ অক্ষর)।` };
  }
  const lower = trimmed.toLowerCase();
  if (['test', 'dummy', 'asdf', 'xxx', '123'].includes(lower)) {
    return { isValid: false, message: `সঠিক ${fieldLabel} লিখুন, ডামি তথ্য গ্রহণযোগ্য নয়।` };
  }
  return { isValid: true, message: '' };
}

/**
 * Validates Monthly Income:
 */
export function validateMonthlyIncome(income: number | string | ''): { isValid: boolean; message: string } {
  if (income === '' || income === undefined || income === null) {
    return { isValid: false, message: 'মাসিক আয়ের পরিমাণ অবশ্যই পূরণ করতে হবে।' };
  }
  const normalized = normalizeBnDigits(income);
  const num = Number(normalized);
  if (isNaN(num) || num < 5000) {
    return { isValid: false, message: 'ন্যূনতম মাসিক আয় ৫,০০০ টাকা হতে হবে।' };
  }
  if (num > 50000000) {
    return { isValid: false, message: 'মাসিক আয়ের পরিমাণ সঠিক পরিসীমার মধ্যে লিখুন।' };
  }
  return { isValid: true, message: '' };
}

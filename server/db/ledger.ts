import type { Database } from 'sql.js';
import { getDb, saveDb } from './database.ts';

export interface LedgerTransactionParams {
  accountId: string;
  customerId: string;
  transactionType: 'LOAN_DISBURSEMENT' | 'SAVINGS_DEPOSIT' | 'LOAN_INSTALLMENT_PAYMENT' | 'ACCOUNT_CREDIT' | 'ACCOUNT_DEBIT' | 'REVERSAL';
  direction: 'CREDIT' | 'DEBIT';
  amount: number;
  source: string;
  description: string;
  createdBy: string;
  idempotencyKey?: string;
}

export interface LedgerResult {
  success: boolean;
  transactionId?: string;
  transactionReference?: string;
  balanceAfter?: number;
  error?: string;
}

// Generate unique human-readable references
export function generateReference(prefix: string): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomSuffix = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${dateStr}-${randomSuffix}`;
}

/**
 * Execute an immutable, atomic ledger transaction
 */
export async function executeLedgerTransaction(params: LedgerTransactionParams): Promise<LedgerResult> {
  const db = await getDb();

  if (params.amount <= 0) {
    return { success: false, error: 'Transaction amount must be strictly greater than zero' };
  }

  // 1. Idempotency Check
  if (params.idempotencyKey) {
    const existing = db.exec(
      `SELECT id, transaction_reference, balance_after FROM transactions WHERE idempotency_key = ?`,
      [params.idempotencyKey]
    );
    if (existing.length > 0 && existing[0].values.length > 0) {
      const row = existing[0].values[0];
      return {
        success: true,
        transactionId: row[0] as string,
        transactionReference: row[1] as string,
        balanceAfter: row[2] as number,
      };
    }
  }

  // 2. Fetch current account state
  const accQuery = db.exec(
    `SELECT id, available_balance, status FROM accounts WHERE id = ?`,
    [params.accountId]
  );
  if (accQuery.length === 0 || accQuery[0].values.length === 0) {
    return { success: false, error: 'Target account not found' };
  }

  const account = accQuery[0].values[0];
  const currentBalance = account[1] as number;
  const accountStatus = account[2] as string;

  if (accountStatus !== 'ACTIVE') {
    return { success: false, error: `Account is not active (Status: ${accountStatus})` };
  }

  let newBalance = currentBalance;
  if (params.direction === 'CREDIT') {
    newBalance = currentBalance + params.amount;
  } else if (params.direction === 'DEBIT') {
    if (currentBalance < params.amount) {
      return {
        success: false,
        error: `Insufficient account balance. Available: ৳${currentBalance.toFixed(2)}, Requested: ৳${params.amount.toFixed(2)}`
      };
    }
    newBalance = currentBalance - params.amount;
  } else {
    return { success: false, error: 'Invalid transaction direction' };
  }

  const txId = `tx-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const txRef = generateReference('TXN');
  const now = new Date().toISOString();

  try {
    db.run('BEGIN TRANSACTION;');

    // Update account balance
    db.run(
      `UPDATE accounts SET available_balance = ? WHERE id = ?`,
      [newBalance, params.accountId]
    );

    // Insert immutable transaction row
    db.run(
      `INSERT INTO transactions (
        id, transaction_reference, account_id, customer_id, transaction_type,
        direction, amount, balance_after, status, source, description,
        created_by, created_at, idempotency_key
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'COMPLETED', ?, ?, ?, ?, ?)`,
      [
        txId,
        txRef,
        params.accountId,
        params.customerId,
        params.transactionType,
        params.direction,
        params.amount,
        newBalance,
        params.source,
        params.description,
        params.createdBy,
        now,
        params.idempotencyKey || null
      ]
    );

    db.run('COMMIT;');
    saveDb();

    return {
      success: true,
      transactionId: txId,
      transactionReference: txRef,
      balanceAfter: newBalance,
    };
  } catch (err: any) {
    db.run('ROLLBACK;');
    return { success: false, error: err?.message || 'Database error processing transaction' };
  }
}

/**
 * Disburse Loan Principal to Customer Account with full ledger entry
 */
export async function disburseLoanPrincipal(
  loanId: string,
  officerUserId: string
): Promise<{ success: boolean; error?: string; transactionRef?: string }> {
  const db = await getDb();

  const loanQuery = db.exec(
    `SELECT l.id, l.principal_amount, l.user_id, l.account_id, l.status, l.loan_number
     FROM loans l WHERE l.id = ?`,
    [loanId]
  );

  if (loanQuery.length === 0 || loanQuery[0].values.length === 0) {
    return { success: false, error: 'Loan record not found' };
  }

  const loan = loanQuery[0].values[0];
  const principal = loan[1] as number;
  const userId = loan[2] as string;
  const accountId = loan[3] as string;
  const status = loan[4] as string;
  const loanNumber = loan[5] as string;

  if (status !== 'ACTIVE') {
    return { success: false, error: `Loan is not in active state for disbursement (Current: ${status})` };
  }

  // Check if disbursement already took place
  const existingTx = db.exec(
    `SELECT id FROM transactions WHERE account_id = ? AND transaction_type = 'LOAN_DISBURSEMENT' AND description LIKE ?`,
    [accountId, `%${loanNumber}%`]
  );
  if (existingTx.length > 0 && existingTx[0].values.length > 0) {
    return { success: false, error: 'Disbursement transaction already recorded for this loan' };
  }

  const ledgerRes = await executeLedgerTransaction({
    accountId,
    customerId: userId,
    transactionType: 'LOAN_DISBURSEMENT',
    direction: 'CREDIT',
    amount: principal,
    source: 'OFFICER_DISBURSEMENT',
    description: `Disbursement of principal for approved loan ${loanNumber}`,
    createdBy: officerUserId,
    idempotencyKey: `disburse-${loanId}`,
  });

  if (!ledgerRes.success) {
    return { success: false, error: ledgerRes.error };
  }

  // Mark loan status as DISBURSED
  const now = new Date().toISOString();
  db.run(`UPDATE loans SET status = 'DISBURSED' WHERE id = ?`, [loanId]);

  // Create notification
  db.run(
    `INSERT INTO notifications (id, user_id, title, title_bn, message, message_bn, type, is_read, link, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'SUCCESS', 0, '/loan', ?)`,
    [
      `notif-${Date.now()}`,
      userId,
      `Loan Disbursed (${loanNumber})`,
      `ঋণ বিতরণ সম্পন্ন (${loanNumber})`,
      `৳${principal.toLocaleString()} has been credited to your account.`,
      `আপনার একাউন্টে ৳${principal.toLocaleString()} জমা হয়েছে।`,
      now
    ]
  );

  saveDb();
  return { success: true, transactionRef: ledgerRes.transactionReference };
}

/**
 * Record Verified Savings Payment and update ledger & savings state
 */
export async function recordSavingsDeposit(
  userId: string,
  amount: number,
  paymentMethod: string,
  providerRef: string,
  verifiedBy: string
): Promise<{ success: boolean; error?: string; transactionRef?: string }> {
  const db = await getDb();

  const accQuery = db.exec(
    `SELECT a.id, a.available_balance FROM accounts a WHERE a.user_id = ? AND a.status = 'ACTIVE'`,
    [userId]
  );
  if (accQuery.length === 0 || accQuery[0].values.length === 0) {
    return { success: false, error: 'Active account not found for customer' };
  }
  const accountId = accQuery[0].values[0][0] as string;

  const ledgerRes = await executeLedgerTransaction({
    accountId,
    customerId: userId,
    transactionType: 'SAVINGS_DEPOSIT',
    direction: 'CREDIT',
    amount,
    source: `SAVINGS_${paymentMethod.toUpperCase()}`,
    description: `Mandatory/Voluntary savings deposit via ${paymentMethod} (Ref: ${providerRef})`,
    createdBy: verifiedBy,
    idempotencyKey: `sav-${providerRef || Date.now()}`,
  });

  if (!ledgerRes.success) {
    return { success: false, error: ledgerRes.error };
  }

  // Update savings table
  const savQuery = db.exec(`SELECT id, required_savings, paid_savings FROM savings WHERE user_id = ?`, [userId]);
  const now = new Date().toISOString();

  if (savQuery.length > 0 && savQuery[0].values.length > 0) {
    const currentPaid = savQuery[0].values[0][2] as number;
    const required = savQuery[0].values[0][1] as number;
    const newPaid = currentPaid + amount;
    const newRemaining = Math.max(0, required - newPaid);

    db.run(
      `UPDATE savings SET paid_savings = ?, remaining_savings = ?, updated_at = ? WHERE user_id = ?`,
      [newPaid, newRemaining, now, userId]
    );
  } else {
    db.run(
      `INSERT INTO savings (id, user_id, account_id, required_savings, paid_savings, remaining_savings, updated_at)
       VALUES (?, ?, ?, 10000, ?, ?, ?)`,
      [`sav-${Date.now()}`, userId, accountId, amount, Math.max(0, 10000 - amount), now]
    );
  }

  // Update locked savings balance in account
  db.run(
    `UPDATE accounts SET locked_savings_balance = locked_savings_balance + ? WHERE id = ?`,
    [amount, accountId]
  );

  // Notify customer
  db.run(
    `INSERT INTO notifications (id, user_id, title, title_bn, message, message_bn, type, is_read, link, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'SUCCESS', 0, '/savings', ?)`,
    [
      `notif-${Date.now()}`,
      userId,
      'Savings Received',
      'সঞ্চয় জমা নিশ্চিত হয়েছে',
      `৳${amount.toLocaleString()} savings deposited successfully via ${paymentMethod}.`,
      `৳${amount.toLocaleString()} সঞ্চয় ${paymentMethod}-এর মাধ্যমে সফলভাবে জমা হয়েছে।`,
      now
    ]
  );

  saveDb();
  return { success: true, transactionRef: ledgerRes.transactionReference };
}

/**
 * Pay loan installment
 */
export async function payLoanInstallment(
  installmentId: string,
  userId: string,
  paymentMethod: string,
  referenceNo: string,
  recordedBy: string
): Promise<{ success: boolean; error?: string; transactionRef?: string }> {
  const db = await getDb();

  const instQuery = db.exec(
    `SELECT i.id, i.loan_id, i.installment_number, i.amount, i.status, l.account_id, l.loan_number
     FROM loan_installments i
     JOIN loans l ON i.loan_id = l.id
     WHERE i.id = ? AND l.user_id = ?`,
    [installmentId, userId]
  );

  if (instQuery.length === 0 || instQuery[0].values.length === 0) {
    return { success: false, error: 'Installment not found or unauthorized' };
  }

  const inst = instQuery[0].values[0];
  const amount = inst[3] as number;
  const status = inst[4] as string;
  const accountId = inst[5] as string;
  const loanNumber = inst[6] as string;
  const instNumber = inst[2] as number;

  if (status === 'PAID') {
    return { success: false, error: 'Installment has already been paid' };
  }

  const ledgerRes = await executeLedgerTransaction({
    accountId,
    customerId: userId,
    transactionType: 'LOAN_INSTALLMENT_PAYMENT',
    direction: 'DEBIT',
    amount,
    source: `INSTALLMENT_${paymentMethod}`,
    description: `Monthly installment #${instNumber} repayment for loan ${loanNumber} (Ref: ${referenceNo})`,
    createdBy: recordedBy,
    idempotencyKey: `inst-pay-${installmentId}`,
  });

  if (!ledgerRes.success) {
    return { success: false, error: ledgerRes.error };
  }

  const now = new Date().toISOString();
  db.run(
    `UPDATE loan_installments SET paid_amount = ?, status = 'PAID', paid_at = ? WHERE id = ?`,
    [amount, now, installmentId]
  );

  // Check if all installments for this loan are now paid
  const pendingQuery = db.exec(
    `SELECT COUNT(*) FROM loan_installments WHERE loan_id = ? AND status != 'PAID'`,
    [inst[1]]
  );
  const remainingCount = pendingQuery[0]?.values[0]?.[0] as number;
  if (remainingCount === 0) {
    db.run(`UPDATE loans SET status = 'COMPLETED' WHERE id = ?`, [inst[1]]);
  }

  saveDb();
  return { success: true, transactionRef: ledgerRes.transactionReference };
}

/**
 * Reversal transaction (Audit-safe replacement logic)
 */
export async function reverseTransaction(
  originalTxReference: string,
  reason: string,
  adminUserId: string
): Promise<LedgerResult> {
  const db = await getDb();

  const origQuery = db.exec(
    `SELECT id, account_id, customer_id, direction, amount, status FROM transactions WHERE transaction_reference = ?`,
    [originalTxReference]
  );

  if (origQuery.length === 0 || origQuery[0].values.length === 0) {
    return { success: false, error: 'Original transaction not found' };
  }

  const orig = origQuery[0].values[0];
  const accountId = orig[1] as string;
  const customerId = orig[2] as string;
  const originalDirection = orig[3] as string;
  const amount = orig[4] as number;
  const status = orig[5] as string;

  if (status === 'REVERSED') {
    return { success: false, error: 'Transaction has already been reversed' };
  }

  // Opposite direction for reversal
  const reverseDirection: 'CREDIT' | 'DEBIT' = originalDirection === 'CREDIT' ? 'DEBIT' : 'CREDIT';

  const ledgerRes = await executeLedgerTransaction({
    accountId,
    customerId,
    transactionType: 'REVERSAL',
    direction: reverseDirection,
    amount,
    source: 'ADMIN_REVERSAL',
    description: `Reversal of transaction ${originalTxReference}. Reason: ${reason}`,
    createdBy: adminUserId,
    idempotencyKey: `rev-${originalTxReference}`,
  });

  if (ledgerRes.success) {
    db.run(`UPDATE transactions SET status = 'REVERSED' WHERE transaction_reference = ?`, [originalTxReference]);
    saveDb();
  }

  return ledgerRes;
}

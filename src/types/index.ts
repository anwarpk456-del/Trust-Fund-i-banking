export type UserRole = 'CUSTOMER';

export interface User {
  id: string;
  phone: string;
  email?: string;
  role: UserRole;
  status: 'ACTIVE' | 'SUSPENDED' | 'PENDING';
  name?: string;
  accountNumber?: string;
  availableBalance?: number;
}

export interface CustomerProfile {
  id: string;
  phone: string;
  email?: string;
  role: UserRole;
  status: string;
  fullName: string;
  nidNumber: string;
  nidMasked: string;
  dateOfBirth?: string;
  address: string;
  district: string;
  upazila: string;
  occupation: string;
  monthlyIncome: number;
  monthlyExpenses?: number;
  existingLoans?: string;
  photoUrl?: string;
  nomineeName?: string;
  nomineeRelationship?: string;
  nomineePhone?: string;
  nomineeNid?: string;
  accountId: string;
  accountNumber: string;
  availableBalance: number;
  lockedSavingsBalance: number;
  accountStatus?: string;
  cardNumber?: string | null;
  cardExpiry?: string | null;
  cardCvv?: string | null;
  cardHolderName?: string | null;
  cardTier?: string | null;
  cardTheme?: string | null;
  cardNameUnlocked?: boolean;
  savings: {
    required: number;
    paid: number;
    remaining: number;
  };
}

export type ApplicationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_VERIFICATION'
  | 'MORE_INFORMATION_REQUIRED'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED';

export interface LoanApplication {
  id: string;
  applicationNumber: string;
  userId: string;
  requestedAmount: number;
  approvedAmount?: number | null;
  tenureMonths: number;
  purpose: 'Business' | 'Education' | 'Medical' | 'Personal' | 'Home' | 'Agriculture' | 'Other';
  purposeDetails?: string;
  status: ApplicationStatus;
  rejectionReason?: string;
  officerNotes?: string;
  moreInfoNotes?: string;
  submittedAt: string;
  updatedAt: string;
  customerName?: string;
  customerPhone?: string;
  customerDistrict?: string;
  occupation?: string;
  monthlyIncome?: number;
  customerNidMasked?: string;
  savingsRequired?: number;
  applicationFee?: number;
  feePaymentMethod?: string;
  feeTransactionId?: string;
  feeScreenshotPath?: string;
  feePaidAt?: string;
  feePaymentStatus?: string;
}

export interface LoanDocument {
  id: string;
  applicationId: string;
  documentType: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  mimeType: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  verifiedBy?: string;
  verifiedAt?: string;
  rejectionNotes?: string;
  createdAt: string;
}

export interface LoanInstallment {
  id: string;
  installmentNumber: number;
  dueDate: string;
  amount: number;
  paidAmount: number;
  status: 'PENDING' | 'PAID' | 'OVERDUE' | 'PARTIAL';
  paidAt?: string;
}

export interface Loan {
  id: string;
  loanNumber: string;
  userId: string;
  principalAmount: number;
  totalPayable: number;
  tenureMonths: number;
  monthlyInstallment: number;
  interestRate: number;
  status: 'ACTIVE' | 'DISBURSED' | 'COMPLETED' | 'DEFAULTED';
  savingsRequired: number;
  startDate: string;
  endDate: string;
  purpose?: string;
  applicationNumber?: string;
  customerName?: string;
  customerPhone?: string;
  accountNumber?: string;
  paidInstallmentsCount?: number;
  totalInstallmentsCount?: number;
  paidTotalAmount?: number;
  remainingPayable?: number;
}

export interface Transaction {
  id: string;
  reference: string;
  accountId?: string;
  customerId?: string;
  type: 'LOAN_DISBURSEMENT' | 'SAVINGS_DEPOSIT' | 'LOAN_INSTALLMENT_PAYMENT' | 'ACCOUNT_CREDIT' | 'ACCOUNT_DEBIT' | 'REVERSAL';
  transactionType?: string;
  direction: 'CREDIT' | 'DEBIT';
  amount: number;
  balanceAfter: number;
  status: 'COMPLETED' | 'PENDING' | 'FAILED' | 'REVERSED';
  source: string;
  description: string;
  createdAt: string;
  accountNumber?: string;
  customerName?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  titleBn?: string;
  message: string;
  messageBn?: string;
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ALERT';
  isRead: boolean;
  link?: string;
  createdAt: string;
}

export interface DisbursementRequest {
  id: string;
  bankName: string;
  branchName?: string;
  bankAccountNumber: string;
  accountHolderName?: string;
  routingNumber?: string;
  chequeNumber: string;
  amount: number;
  requiredSavings: number;
  savingsDeposited: number;
  status: 'PENDING_SAVINGS' | 'SAVINGS_VERIFIED' | 'DISBURSED' | 'REJECTED';
  createdAt: string;
  customerName?: string;
}

export interface InstallmentScheduleItem {
  installmentNumber: number;
  monthName: string;
  monthNameBn: string;
  dueWindowBn: string;
  dueWindowEn: string;
  dueDate: string;
  amount: number;
  status: 'PENDING' | 'PAID' | 'OVERDUE';
}

export interface LoanScheduleCalculation {
  principalAmount: number;
  interestRate: number; // 4.5%
  interestRateLabel: string;
  tenureMonths: number;
  totalInterest: number;
  totalPayable: number;
  monthlyInstallment: number;
  paymentWindowRuleBn: string;
  paymentWindowRuleEn: string;
  previewCount: number;
  totalCount: number;
  hasMoreInstallments: boolean;
  upcomingInstallments: InstallmentScheduleItem[];
  allInstallments?: InstallmentScheduleItem[];
}


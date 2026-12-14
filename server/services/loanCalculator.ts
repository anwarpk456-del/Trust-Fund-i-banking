export interface InstallmentScheduleItem {
  installmentNumber: number;
  monthName: string;
  monthNameBn: string;
  dueWindowBn: string;
  dueWindowEn: string;
  dueDate: string; // e.g. "2026-11-10"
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
  previewCount: number; // 6
  totalCount: number;
  hasMoreInstallments: boolean;
  upcomingInstallments: InstallmentScheduleItem[];
  allInstallments: InstallmentScheduleItem[];
}

const BN_MONTHS = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'
];

const EN_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

export function toBnDigits(num: number | string): string {
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(num).replace(/\d/g, (d) => bnDigits[Number(d)]);
}

/**
 * Calculates loan repayments based on 4.5% interest rate.
 * Payments start next month, with payment window between 1st and 10th of each month.
 */
export function calculateLoanSchedule(
  principal: number,
  tenureMonths: number,
  startDate: Date = new Date()
): LoanScheduleCalculation {
  const validPrincipal = Math.max(0, Number(principal) || 0);
  const validTenure = Math.max(1, Number(tenureMonths) || 12);
  const interestRate = 4.5; // Fixed 4.5% interest rate as requested

  // Annual interest formula: Principal * 4.5% * (tenure / 12)
  const totalInterest = Math.round(validPrincipal * (interestRate / 100) * (validTenure / 12));
  const totalPayable = validPrincipal + totalInterest;
  const monthlyInstallment = Math.round(totalPayable / validTenure);

  const allInstallments: InstallmentScheduleItem[] = [];

  // Calculation begins from the NEXT month (পরের মাস থেকে)
  const baseYear = startDate.getFullYear();
  const baseMonth = startDate.getMonth(); // 0-indexed

  for (let i = 1; i <= validTenure; i++) {
    // Target month: next month + (i - 1)
    const targetDate = new Date(baseYear, baseMonth + i, 1);
    const year = targetDate.getFullYear();
    const monthIdx = targetDate.getMonth();

    const monthNameBn = `${BN_MONTHS[monthIdx]} ${toBnDigits(year)}`;
    const monthNameEn = `${EN_MONTHS[monthIdx]} ${year}`;

    // Due window: 1st to 10th of the month
    const dueWindowBn = `০১ - ১০ ${BN_MONTHS[monthIdx]} ${toBnDigits(year)}`;
    const dueWindowEn = `01 - 10 ${EN_MONTHS[monthIdx]} ${year}`;
    const dueDate = `${year}-${String(monthIdx + 1).padStart(2, '0')}-10`;

    allInstallments.push({
      installmentNumber: i,
      monthName: monthNameEn,
      monthNameBn,
      dueWindowBn,
      dueWindowEn,
      dueDate,
      amount: monthlyInstallment,
      status: 'PENDING',
    });
  }

  // Preview of 6 installments as requested (৬ মাসের সিরিয়াল/তালিকা)
  const previewInstallments = allInstallments.slice(0, 6);

  return {
    principalAmount: validPrincipal,
    interestRate,
    interestRateLabel: '৪.৫% (4.5% Interest Rate)',
    tenureMonths: validTenure,
    totalInterest,
    totalPayable,
    monthlyInstallment,
    paymentWindowRuleBn: 'পরের মাস থেকে প্রতি মাসের ০১ থেকে ১০ তারিখের মাঝেই কিস্তি পরিশোধ করতে হবে।',
    paymentWindowRuleEn: 'Installments must be deposited between 1st and 10th of each month starting next month.',
    previewCount: previewInstallments.length,
    totalCount: validTenure,
    hasMoreInstallments: validTenure > 6,
    upcomingInstallments: previewInstallments,
    allInstallments,
  };
}

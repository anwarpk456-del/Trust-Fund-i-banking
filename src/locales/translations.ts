export type Language = 'en' | 'bn';

export const translations = {
  en: {
    // App branding
    appName: 'TRUST FUND i-BANKING',
    tagline: 'Simple, Secure Micro-Finance & Savings',
    bdt: '৳',

    // Nav
    navHome: 'Home',
    navLoan: 'Loan',
    navSavings: 'Savings',
    navProfile: 'Profile',
    navTransactions: 'Transactions',
    navSupport: 'Help',
    logout: 'Log Out',

    // Welcome Screen
    welcomeTitle: 'Simple & Secure Financial Support for Everyone',
    welcomeSubtitle: 'Easy loan applications, transparent savings, and instant digital management.',
    getStarted: 'Apply for Loan / Register',
    alreadyRegistered: 'Already have an account? Sign In',
    safetyNotice: 'Regulated microfinance partner. Transparent fees & zero hidden costs.',
    feature1Title: 'Quick Approval',
    feature1Desc: 'Apply within 5 minutes with your National ID (NID)',
    feature2Title: 'Disciplined Savings',
    feature2Desc: 'Build financial resilience with low minimum monthly savings',
    feature3Title: 'Clear Ledger',
    feature3Desc: 'Real-time auditable digital passbook and statement',

    // Auth & OTP
    loginTitle: 'Welcome Back',
    loginSubtitle: 'Enter your 11-digit mobile number and password to access your account.',
    mobileNumber: 'Mobile Number',
    mobilePlaceholder: 'e.g. 01712345678',
    password: 'Password',
    passwordPlaceholder: 'Enter your secret password',
    signInBtn: 'Sign In Securely',
    registerTitle: 'Create New Account',
    registerSubtitle: 'Step 1 of 4: Mobile Verification',
    sendOtpBtn: 'Send OTP Code',
    otpTitle: 'Verify Mobile Number',
    otpSubtitle: 'We sent a 6-digit verification code to',
    enterOtp: 'Enter 6-Digit Code',
    verifyOtpBtn: 'Verify & Continue',
    resendOtp: 'Resend OTP Code',
    resendIn: 'Resend available in',
    devCodeNotice: 'DEVELOPMENT PREVIEW: Use OTP Code',

    // Registration Wizard
    personalInfoTitle: 'Personal Information',
    personalInfoSubtitle: 'Step 2 of 4: Identity & Residence',
    fullName: 'Full Name (as per NID)',
    fullNamePlaceholder: 'Md. / Mst. ...',
    nidNumber: 'NID Number (10 or 17 Digits)',
    nidPlaceholder: 'e.g. 1985269482710384',
    dob: 'Date of Birth',
    address: 'Detailed Address',
    district: 'District (জেলা)',
    upazila: 'Upazila / Thana (উপজেলা)',
    
    financialInfoTitle: 'Financial Information',
    financialInfoSubtitle: 'Step 3 of 4: Income & Employment',
    occupation: 'Current Occupation',
    monthlyIncome: 'Monthly Income (৳)',
    monthlyExpenses: 'Estimated Monthly Family Expenses (৳)',
    existingLoans: 'Any other ongoing loans from banks/NGOs?',
    none: 'None',

    loanRequirementTitle: 'Loan Requirement',
    loanRequirementSubtitle: 'Step 4 of 4: Select Amount & Purpose',
    requestedAmount: 'Requested Loan Amount (৳)',
    loanTenure: 'Loan Tenure (Months)',
    loanPurpose: 'Purpose of Loan',
    purposeDetails: 'Brief Details of Purpose',
    purposePlaceholder: 'Describe how this loan will help your business or family...',
    estMonthlyInstallment: 'Estimated Monthly Installment (EMI)',
    reqSavingsNotice: 'Mandatory savings deposit of 10% required before disbursement.',
    
    // Document Upload
    docUploadTitle: 'Document Upload',
    docUploadSubtitle: 'Provide clear photos or scans of your identification',
    nidFront: 'NID Card Front Side',
    nidBack: 'NID Card Back Side',
    applicantPhoto: 'Applicant Photo / Selfie',
    proofDocument: 'Proof of Address / Trade License',
    uploadSuccess: 'Uploaded successfully',
    uploading: 'Uploading...',
    chooseFile: 'Select File',

    // Review & Submit
    reviewTitle: 'Review Your Application',
    reviewSubtitle: 'Please verify that all details match your official documents before submission.',
    submitApplicationBtn: 'Submit Loan Application',
    agreeTerms: 'I declare that the information provided is truthful and accurate.',
    
    // Submitted Confirmation
    submittedTitle: 'Application Submitted Successfully!',
    submittedSubtitle: 'Our loan verification officer will review your documents shortly.',
    applicationNumber: 'Application Reference Number',
    trackStatusBtn: 'Track Application Status',
    goToDashboardBtn: 'Go to Customer Dashboard',

    // Dashboard
    greeting: 'Welcome back,',
    availableBalance: 'Available Balance',
    maskedAccount: 'Account No.',
    quickActions: 'Quick Actions',
    applyLoanBtn: 'Apply for Loan',
    addSavingsBtn: 'Add Savings',
    viewLoanBtn: 'Loan Details',
    viewTxBtn: 'Passbook & Ledger',
    
    // Status Timeline
    applicationStatus: 'Application Status',
    statusDraft: 'Draft',
    statusSubmitted: 'Submitted',
    statusUnderVerification: 'Under Verification',
    statusMoreInfo: 'More Information Needed',
    statusApproved: 'Approved',
    statusRejected: 'Rejected',
    statusCancelled: 'Cancelled',
    stepSubmitted: 'Application Submitted',
    stepVerification: 'Document Verification',
    stepApproval: 'Officer Approval',
    stepDisbursement: 'Fund Disbursement',

    // Virtual Card
    virtualCardTitle: 'Digital Virtual Account Card',
    virtualCardSubtitle: 'Authorized electronic membership identifier for TRUST FUND i-BANKING.',
    virtualCardNotice: 'This is an internal institution membership card. Balance is strictly managed on secure backend ledger.',
    cardHolder: 'ACCOUNT HOLDER',
    validThru: 'VALID THRU',

    // Loan Screen
    loanDetailsTitle: 'Loan Summary & Repayment',
    activeLoanTitle: 'Active Micro-Loan',
    principalAmount: 'Principal Loan Amount',
    totalPayable: 'Total Payable Amount',
    tenure: 'Tenure',
    interestRate: 'Flat Annual Interest Rate',
    monthlyEmi: 'Monthly Installment (EMI)',
    installmentSchedule: 'Repayment Installments Schedule',
    installmentNo: 'Installment #',
    dueDate: 'Due Date',
    status: 'Status',
    action: 'Action',
    paid: 'PAID',
    pending: 'PENDING',
    payNow: 'Pay Installment',

    // Savings
    savingsTitle: 'Savings & Capital Building',
    requiredSavings: 'Required Savings',
    paidSavings: 'Paid Savings',
    remainingSavings: 'Remaining to Deposit',
    savingsProgress: 'Savings Progress',
    savingsPolicyNote: 'Mandatory savings earn competitive institutional profit and secure your borrowing capacity.',
    addSavingsModalTitle: 'Deposit Savings',
    selectPaymentMethod: 'Select Payment Channel',
    enterAmount: 'Enter Amount (৳)',
    providerRef: 'Transaction / TrxID Reference (Optional)',
    confirmPayment: 'Confirm Deposit',

    // Transactions
    transactionsTitle: 'Transaction History & Ledger',
    all: 'All',
    credits: 'Credits (+)',
    debits: 'Debits (-)',
    txReference: 'Transaction Reference',
    txDate: 'Date & Time',
    txType: 'Category',
    txAmount: 'Amount',
    txBalanceAfter: 'Balance After',
    txDetails: 'Transaction Receipt & Audit Details',
    
    // Notifications
    notificationsTitle: 'Notifications & Alerts',
    noNotifications: 'No notifications at this time',
    markAllRead: 'Mark all as read',

    // Profile & Security
    profileTitle: 'Customer Profile',
    editProfile: 'Update Profile',
    securityTitle: 'Security & Access',
    currentPassword: 'Current Password',
    newPassword: 'New Password',
    updatePasswordBtn: 'Update Password',
    
    // Help
    helpTitle: 'Help & Customer Support',
    hotline: 'Toll-Free Hotline',
    whatsapp: 'WhatsApp Support Desk',
    branchLocations: 'Branch Offices',
    faqTitle: 'Frequently Asked Questions',
  },

  bn: {
    // App branding
    appName: 'ট্রাস্ট ফান্ড আই-ব্যাংকিং',
    tagline: 'সহজ, বিশ্বস্ত ক্ষুদ্রঋণ ও সঞ্চয় ব্যবস্থা',
    bdt: '৳',

    // Nav
    navHome: 'হোম',
    navLoan: 'ঋণ',
    navSavings: 'সঞ্চয়',
    navProfile: 'প্রোফাইল',
    navTransactions: 'লেনদেন',
    navSupport: 'সহায়তা',
    logout: 'লগআউট',

    // Welcome Screen
    welcomeTitle: 'সবার জন্য সহজ ও নিরাপদ আর্থিক সেবা',
    welcomeSubtitle: 'ঝামেলাহীন ঋণের আবেদন, স্বচ্ছ সঞ্চয় ও তাৎক্ষণিক ডিজিটাল হিসাব ব্যবস্থাপনা।',
    getStarted: 'ঋণের আবেদন করুন / নতুন একাউন্ট',
    alreadyRegistered: 'পূর্বের একাউন্ট থাকলে সাইন ইন করুন',
    safetyNotice: 'স্বচ্ছ ক্ষুদ্রঋণ সেবা। কোনো গোপন চার্জ নেই।',
    feature1Title: 'দ্রুত অনুমোদন',
    feature1Desc: 'জাতীয় পরিচয়পত্র (NID) দিয়ে মাত্র ৫ মিনিটে আবেদন',
    feature2Title: 'নিয়মিত সঞ্চয়',
    feature2Desc: 'স্বল্প সঞ্চয় জমার মাধ্যমে আপনার ভবিষ্যৎ তহবিল গড়ুন',
    feature3Title: 'স্বচ্ছ হিসাব খাতা',
    feature3Desc: 'প্রতিটি লেনদেনের ডিজিটাল পাসবই ও বিবরণী',

    // Auth & OTP
    loginTitle: 'একাউন্টে প্রবেশ করুন',
    loginSubtitle: 'আপনার ১১ ডিজিটের মোবাইল নম্বর এবং গোপন পাসওয়ার্ড দিন।',
    mobileNumber: 'মোবাইল নম্বর',
    mobilePlaceholder: 'যেমন: 01712345678',
    password: 'পাসওয়ার্ড',
    passwordPlaceholder: 'আপনার গোপন পাসওয়ার্ড লিখুন',
    signInBtn: 'নিরাপদে প্রবেশ করুন',
    registerTitle: 'নতুন একাউন্ট নিবন্ধন',
    registerSubtitle: 'ধাপ ১/৪: মোবাইল নম্বর যাচাই',
    sendOtpBtn: 'ওটিপি কোড পাঠান',
    otpTitle: 'মোবাইল নম্বর যাচাইকরণ',
    otpSubtitle: 'আপনার মোবাইলে একটি ৬ ডিজিটের কোড পাঠানো হয়েছে:',
    enterOtp: '৬ ডিজিটের কোড লিখুন',
    verifyOtpBtn: 'যাচাই করে এগিয়ে যান',
    resendOtp: 'পুনরায় কোড পাঠান',
    resendIn: 'পুনরায় পাঠানো যাবে',
    devCodeNotice: 'টেস্টিং সুবিধার্থে ওটিপি কোড:',

    // Registration Wizard
    personalInfoTitle: 'ব্যক্তিগত তথ্য',
    personalInfoSubtitle: 'ধাপ ২/৪: পরিচয় ও ঠিকানা',
    fullName: 'পূর্ণ নাম (NID কার্ড অনুযায়ী)',
    fullNamePlaceholder: 'মো: / মোসা: ...',
    nidNumber: 'জাতীয় পরিচয়পত্র নম্বর (NID)',
    nidPlaceholder: 'যেমন: 1985269482710384',
    dob: 'জন্ম তারিখ',
    address: 'বর্তমান পূর্ণ ঠিকানা',
    district: 'জেলা',
    upazila: 'উপজেলা / থানা',
    
    financialInfoTitle: 'আর্থিক তথ্য',
    financialInfoSubtitle: 'ধাপ ৩/৪: পেশা ও পারিবারিক আয়',
    occupation: 'বর্তমান পেশা',
    monthlyIncome: 'মাসিক আয় (৳)',
    monthlyExpenses: 'মাসিক আনুমানিক পারিবারিক ব্যয় (৳)',
    existingLoans: 'অন্য কোনো ব্যাংক বা এনজিওর চলমান ঋণ আছে কি?',
    none: 'নেই',

    loanRequirementTitle: 'ঋণের চাহিদা',
    loanRequirementSubtitle: 'ধাপ ৪/৪: টাকার পরিমাণ ও উদ্দেশ্য',
    requestedAmount: 'প্রার্থিত ঋণের পরিমাণ (৳)',
    loanTenure: 'ঋণ পরিশোধের মেয়াদ (মাস)',
    loanPurpose: 'ঋণ গ্রহণের উদ্দেশ্য',
    purposeDetails: 'উদ্দেশ্যের সংক্ষিপ্ত বিবরণ',
    purposePlaceholder: 'আপনার ব্যবসা বা পারিবারিক প্রয়োজন সম্পর্কে লিখুন...',
    estMonthlyInstallment: 'আনুমানিক মাসিক কিস্তি (EMI)',
    reqSavingsNotice: 'ঋণ গ্রহণের পূর্বে শতকরা ১০% বাধ্যতামূলক সঞ্চয় জমা থাকতে হবে।',
    
    // Document Upload
    docUploadTitle: 'প্রয়োজনীয় কাগজপত্র আপলোড',
    docUploadSubtitle: 'আপনার জাতীয় পরিচয়পত্র ও ছবির স্পষ্ট ছবি বা কপি দিন',
    nidFront: 'NID কার্ডের সামনের দিক',
    nidBack: 'NID কার্ডের পেছনের দিক',
    applicantPhoto: 'আবেদনকারীর ছবি / সেলফি',
    proofDocument: 'ঠিকানার প্রমাণ / ট্রেড লাইসেন্স',
    uploadSuccess: 'সফলভাবে আপলোড হয়েছে',
    uploading: 'আপলোড হচ্ছে...',
    chooseFile: 'ফাইল নির্বাচন করুন',

    // Review & Submit
    reviewTitle: 'আবেদন পর্যালোচনা',
    reviewSubtitle: 'জমা দেওয়ার পূর্বে অনুগ্রহ করে তথ্যের সঠিকতা যাচাই করে নিন।',
    submitApplicationBtn: 'ঋণের আবেদন চূড়ান্তভাবে জমা দিন',
    agreeTerms: 'আমি প্রত্যয়ন করছি যে প্রদত্ত সকল তথ্য সত্য ও সঠিক।',
    
    // Submitted Confirmation
    submittedTitle: 'আবেদন সফলভাবে জমা হয়েছে!',
    submittedSubtitle: 'আমাদের ঋণ কর্মকর্তা শীঘ্রই আপনার কাগজপত্র যাচাই করবেন।',
    applicationNumber: 'আবেদন ট্র্যাকিং নম্বর',
    trackStatusBtn: 'আবেদনের অবস্থা দেখুন',
    goToDashboardBtn: 'গ্রাহক ড্যাশবোর্ডে যান',

    // Dashboard
    greeting: 'স্বাগতম,',
    availableBalance: 'চলতি ব্যালেন্স',
    maskedAccount: 'হিসাব নম্বর',
    quickActions: 'জরুরি সেবা',
    applyLoanBtn: 'ঋণের আবেদন',
    addSavingsBtn: 'সঞ্চয় জমা',
    viewLoanBtn: 'ঋণ বিবরণ',
    viewTxBtn: 'লেনদেন খাতা',
    
    // Status Timeline
    applicationStatus: 'আবেদনের অবস্থা',
    statusDraft: 'খসড়া',
    statusSubmitted: 'জমা দেওয়া হয়েছে',
    statusUnderVerification: 'যাচাই চলছে',
    statusMoreInfo: 'অতিরিক্ত তথ্য প্রয়োজন',
    statusApproved: 'অনুমোদিত',
    statusRejected: 'বাতিল',
    statusCancelled: 'স্থগিত',
    stepSubmitted: 'আবেদন জমা',
    stepVerification: 'কাগজপত্র যাচাই',
    stepApproval: 'কর্মকর্তার অনুমোদন',
    stepDisbursement: 'টাকা হস্তান্তর',

    // Virtual Card
    virtualCardTitle: 'ডিজিটাল ভার্চুয়াল হিসাব কার্ড',
    virtualCardSubtitle: 'ট্রাস্ট ফান্ড আই-ব্যাংকিং-এর অনুমোদিত ডিজিটাল পরিচিতি কার্ড।',
    virtualCardNotice: 'এটি একটি অভ্যন্তরীণ গ্রাহক পরিচিতি কার্ড। ব্যালেন্স কেন্দ্রীয় ডাটাবেসে সুরক্ষিত।',
    cardHolder: 'গ্রাহকের নাম',
    validThru: 'মেয়াদ',

    // Loan Screen
    loanDetailsTitle: 'ঋণের হিসাব ও কিস্তি',
    activeLoanTitle: 'চলমান ঋণ বিবরণ',
    principalAmount: 'মূল ঋণের পরিমাণ',
    totalPayable: 'মোট পরিশোধযোগ্য টাকা',
    tenure: 'মেয়াদ',
    interestRate: 'বার্ষিক সরল মুনাফা হার',
    monthlyEmi: 'মাসিক কিস্তির পরিমাণ',
    installmentSchedule: 'কিস্তি পরিশোধের তালিকা',
    installmentNo: 'কিস্তি নং',
    dueDate: 'পরিশোধের শেষ তারিখ',
    status: 'অবস্থা',
    action: 'পদক্ষেপ',
    paid: 'পরিশোধিত',
    pending: 'বাকি',
    payNow: 'কিস্তি পরিশোধ করুন',

    // Savings
    savingsTitle: 'সঞ্চয় তহবিল',
    requiredSavings: 'প্রয়োজনীয় সঞ্চয়',
    paidSavings: 'জমা হয়েছে',
    remainingSavings: 'আর বাকি আছে',
    savingsProgress: 'সঞ্চয়ের অগ্রগতি',
    savingsPolicyNote: 'বাধ্যতামূলক সঞ্চয় আপনার ভবিষ্যতে ঋণ সুবিধা বৃদ্ধি করে এবং জরুরি প্রয়োজনে নিরাপত্তা দেয়।',
    addSavingsModalTitle: 'সঞ্চয় জমা দিন',
    selectPaymentMethod: 'পেমেন্ট মাধ্যম নির্বাচন করুন',
    enterAmount: 'টাকার পরিমাণ (৳)',
    providerRef: 'লেনদেন ট্রানজেকশন আইডি (ঐচ্ছিক)',
    confirmPayment: 'জমা নিশ্চিত করুন',

    // Transactions
    transactionsTitle: 'লেনদেন বিবরণী ও লেজার',
    all: 'সকল',
    credits: 'জমা (+)',
    debits: 'খরচ (-)',
    txReference: 'লেনদেন রেফারেন্স',
    txDate: 'তারিখ ও সময়',
    txType: 'ধরন',
    txAmount: 'পরিমাণ',
    txBalanceAfter: 'অবশিষ্ট ব্যালেন্স',
    txDetails: 'লেনদেন রসিদ ও নিরীক্ষা বিবরণ',
    
    // Notifications
    notificationsTitle: 'বিজ্ঞপ্তি ও নোটিফিকেশন',
    noNotifications: 'আপাতত কোনো বিজ্ঞপ্তি নেই',
    markAllRead: 'সব পড়া হয়েছে হিসেবে চিহ্নিত করুন',

    // Profile & Security
    profileTitle: 'গ্রাহক প্রোফাইল',
    editProfile: 'তথ্য হালনাগাদ',
    securityTitle: 'নিরাপত্তা ও পাসওয়ার্ড',
    currentPassword: 'বর্তমান পাসওয়ার্ড',
    newPassword: 'নতুন পাসওয়ার্ড',
    updatePasswordBtn: 'পাসওয়ার্ড পরিবর্তন করুন',
    
    // Help
    helpTitle: 'গ্রাহক সেবা ও সহায়তা',
    hotline: 'টোল-ফ্রি হেল্পলাইন',
    whatsapp: 'হোয়াটসঅ্যাপ সাপোর্ট',
    branchLocations: ' শাখা অফিসের ঠিকানা',
    faqTitle: 'সাধারণ জিজ্ঞাসা',
  }
};

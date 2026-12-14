import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { User, CustomerProfile, LoanApplication, Loan } from '../types';
import { api, setAuthToken, getAuthToken, clearStoredCredentials } from '../services/api';
import { db } from '../firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { cleanBdPhone } from '../utils/loanFeeCalculator';

interface AuthContextType {
  user: User | null;
  profile: CustomerProfile | null;
  application: LoanApplication | null;
  activeLoan: Loan | null;
  unreadNotifications: number;
  isLoading: boolean;
  loginAsCustomer: (phone: string, pass: string) => Promise<void>;
  loginWithOtp: (phone: string, otp: string) => Promise<void>;
  logout: () => void;
  refreshUserData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [application, setApplication] = useState<LoanApplication | null>(null);
  const [activeLoan, setActiveLoan] = useState<Loan | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUserData = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setProfile(null);
      setApplication(null);
      setActiveLoan(null);
      setUnreadNotifications(0);
      setIsLoading(false);
      return;
    }

    try {
      const data = await api.getMe();
      setProfile(data.profile);
      setApplication(data.application);
      setActiveLoan(data.activeLoan);
      setUnreadNotifications(data.unreadNotifications || 0);

      if (data.profile?.phone) {
        const clean = cleanBdPhone(data.profile.phone);
        if (clean) localStorage.setItem('trustfund_phone', clean);
      }

      setUser({
        id: data.profile.id,
        phone: data.profile.phone,
        email: data.profile.email,
        role: data.profile.role,
        status: data.profile.status as any,
        name: data.profile.fullName,
        accountNumber: data.profile.accountNumber,
        availableBalance: data.profile.availableBalance
      });
    } catch {
      clearStoredCredentials();
      setUser(null);
      setProfile(null);
      setApplication(null);
      setActiveLoan(null);
      setUnreadNotifications(0);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUserData();
  }, [refreshUserData]);

  // Real-time Firestore listener for logged-in customer so Admin approvals/balances appear immediately
  useEffect(() => {
    const cleanPhone = cleanBdPhone(user?.phone || '');
    if (!cleanPhone || cleanPhone.length < 11) return;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        refreshUserData();
      }, 600);
    };

    const unsubApp = onSnapshot(
      doc(db, 'loanApplications', `app_${cleanPhone}`),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setApplication((prev) =>
            prev
              ? {
                  ...prev,
                  status: d.status || prev.status,
                  approvedAmount: d.approvedAmount ?? prev.approvedAmount,
                  requestedAmount: d.requestedAmount ?? prev.requestedAmount,
                  savingsRequired: d.savingsRequired ?? prev.savingsRequired,
                  feePaymentStatus: d.feePaymentStatus || prev.feePaymentStatus,
                }
              : prev
          );
          scheduleRefresh();
        }
      },
      (err) => console.warn('Customer loanApplications listener warning:', err)
    );

    const unsubAcc = onSnapshot(
      doc(db, 'accounts', `acc_${cleanPhone}`),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          const newAvail = d.availableBalance ?? d.available_balance;
          const newLocked = d.lockedSavingsBalance ?? d.locked_savings_balance;
          if (newAvail !== undefined) {
            setUser((prev) => (prev ? { ...prev, availableBalance: Number(newAvail) } : prev));
          }
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  availableBalance: newAvail !== undefined ? Number(newAvail) : prev.availableBalance,
                  lockedSavingsBalance: newLocked !== undefined ? Number(newLocked) : prev.lockedSavingsBalance,
                  accountStatus: d.status ?? prev.accountStatus,
                  cardNumber: d.cardNumber !== undefined ? d.cardNumber : prev.cardNumber,
                  cardExpiry: d.cardExpiry !== undefined ? d.cardExpiry : prev.cardExpiry,
                  cardCvv: d.cardCvv !== undefined ? d.cardCvv : prev.cardCvv,
                  cardHolderName: d.cardHolderName !== undefined ? d.cardHolderName : prev.cardHolderName,
                  cardTier: d.cardTier !== undefined ? d.cardTier : prev.cardTier,
                  cardTheme: d.cardTheme !== undefined ? d.cardTheme : prev.cardTheme,
                  cardNameUnlocked: d.cardNameUnlocked !== undefined ? Boolean(d.cardNameUnlocked) : prev.cardNameUnlocked,
                }
              : prev
          );
          scheduleRefresh();
        }
      },
      (err) => console.warn('Customer accounts listener warning:', err)
    );

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubApp();
      unsubAcc();
    };
  }, [user?.phone, refreshUserData]);

  const loginAsCustomer = async (phone: string, pass: string) => {
    setIsLoading(true);
    try {
      const res = await api.login(phone, pass);
      setAuthToken(res.token);
      await refreshUserData();
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithOtp = async (phone: string, otp: string) => {
    setIsLoading(true);
    try {
      const res = await api.loginWithOtp(phone, otp);
      setAuthToken(res.token);
      await refreshUserData();
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    clearStoredCredentials();
    setUser(null);
    setProfile(null);
    setApplication(null);
    setActiveLoan(null);
    setUnreadNotifications(0);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        application,
        activeLoan,
        unreadNotifications,
        isLoading,
        loginAsCustomer,
        loginWithOtp,
        logout,
        refreshUserData
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

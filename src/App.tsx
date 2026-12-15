import React, { useState, useEffect } from 'react';
import { LanguageProvider } from './context/LanguageContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Header } from './components/common/Header';
import { BottomNav } from './components/common/BottomNav';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { LiveLoanDisbursementToast } from './components/common/LiveLoanDisbursementToast';
import { VoiceAgentModal } from './components/common/VoiceAgentModal';
import { FloatingCustomerCareButton } from './components/common/FloatingCustomerCareButton';
import { Lock } from 'lucide-react';

// Customer Screens
import { WelcomeScreen } from './components/customer/WelcomeScreen';
import { LoginScreen } from './components/customer/LoginScreen';
import { RegistrationFlow } from './components/customer/RegistrationFlow';
import { CustomerDashboard } from './components/customer/CustomerDashboard';
import { VirtualCardScreen } from './components/customer/VirtualCardScreen';
import { LoanDetailsScreen } from './components/customer/LoanDetailsScreen';
import { ApplyLoanScreen } from './components/customer/ApplyLoanScreen';
import { SavingsScreen } from './components/customer/SavingsScreen';
import { TransactionsScreen } from './components/customer/TransactionsScreen';
import { NotificationsScreen } from './components/customer/NotificationsScreen';
import { ProfileScreen } from './components/customer/ProfileScreen';
import { SecurityScreen } from './components/customer/SecurityScreen';
import { HelpSupportScreen } from './components/customer/HelpSupportScreen';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { testFirebaseConnection } from './firebase';

// Helper to resolve screen from URL pathname, hash, or query parameter
const getScreenFromUrl = (): string => {
  if (typeof window === 'undefined') return 'welcome';

  const pathname = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const search = window.location.search.toLowerCase();

  // 1. Direct Admin Access
  if (
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    hash === '#admin' ||
    hash.startsWith('#admin') ||
    search.includes('screen=admin') ||
    search.includes('page=admin') ||
    search.includes('admin=1') ||
    search.includes('admin=true') ||
    search === '?admin'
  ) {
    return 'admin';
  }

  // 2. Specific Screen Routes
  if (pathname === '/login' || hash === '#login' || search.includes('screen=login')) {
    return 'login';
  }
  if (
    pathname === '/register' ||
    pathname === '/registration' ||
    hash === '#register' ||
    hash === '#registration' ||
    search.includes('screen=registration')
  ) {
    return 'registration';
  }
  if (pathname === '/dashboard' || hash === '#dashboard' || search.includes('screen=dashboard')) {
    return 'dashboard';
  }
  if (pathname === '/card' || hash === '#card' || search.includes('screen=card')) {
    return 'card';
  }
  if (pathname === '/loan' || hash === '#loan' || search.includes('screen=loan')) {
    return 'loan';
  }
  if (pathname === '/apply' || pathname === '/apply-loan' || hash === '#apply' || search.includes('screen=apply-loan')) {
    return 'apply-loan';
  }
  if (pathname === '/savings' || hash === '#savings' || search.includes('screen=savings')) {
    return 'savings';
  }
  if (pathname === '/transactions' || hash === '#transactions' || search.includes('screen=transactions')) {
    return 'transactions';
  }
  if (pathname === '/notifications' || hash === '#notifications' || search.includes('screen=notifications')) {
    return 'notifications';
  }
  if (pathname === '/profile' || hash === '#profile' || search.includes('screen=profile')) {
    return 'profile';
  }
  if (pathname === '/security' || hash === '#security' || search.includes('screen=security')) {
    return 'security';
  }
  if (pathname === '/help' || hash === '#help' || search.includes('screen=help')) {
    return 'help';
  }

  return 'welcome';
};

const getPathForScreen = (screen: string): string => {
  switch (screen) {
    case 'admin':
      return '/admin';
    case 'login':
      return '/login';
    case 'registration':
      return '/register';
    case 'dashboard':
      return '/dashboard';
    case 'card':
      return '/card';
    case 'loan':
      return '/loan';
    case 'apply-loan':
      return '/apply';
    case 'savings':
      return '/savings';
    case 'transactions':
      return '/transactions';
    case 'notifications':
      return '/notifications';
    case 'profile':
      return '/profile';
    case 'security':
      return '/security';
    case 'help':
      return '/help';
    case 'welcome':
    default:
      return '/';
  }
};

function MainAppContent() {
  const { user, isLoading } = useAuth();
  
  // Initialize screen directly from URL (supports /admin, /#admin, ?admin=1, etc.)
  const [currentScreen, setCurrentScreen] = useState<string>(() => getScreenFromUrl());
  const [openAddSavingsDefault, setOpenAddSavingsDefault] = useState(false);
  const [prefilledLoginPhone, setPrefilledLoginPhone] = useState('');
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceAutoStart, setVoiceAutoStart] = useState(false);

  const openVoiceAgent = (autoStart = true) => {
    setVoiceAutoStart(autoStart);
    setVoiceModalOpen(true);
  };

  // Sync URL when browser back/forward or hash changes
  useEffect(() => {
    const checkVoiceDeepLink = () => {
      if (typeof window === 'undefined') return;
      const pathname = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      const search = window.location.search.toLowerCase();
      if (
        pathname === '/trust-fund-customer-care' ||
        pathname === '/trust-fund-ibanking-customer-care' ||
        pathname === '/trust-fund-care' ||
        pathname === '/call' ||
        pathname === '/customer-care' ||
        hash === '#trust-fund-customer-care' ||
        hash === '#call' ||
        hash === '#customer-care' ||
        search.includes('call=voice') ||
        search.includes('call=customer-care') ||
        search.includes('screen=customer-care') ||
        search.includes('voice=1')
      ) {
        document.title = 'Trust Fund i-Banking Customer Care';
        setVoiceAutoStart(true);
        setVoiceModalOpen(true);
      }
    };

    const handleLocationChange = () => {
      const detected = getScreenFromUrl();
      setCurrentScreen(detected);
      checkVoiceDeepLink();
    };

    const handleCustomVoiceOpen = () => {
      openVoiceAgent(true);
    };

    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    window.addEventListener('open-trustfund-voice-agent', handleCustomVoiceOpen);

    // Initial sync
    const initial = getScreenFromUrl();
    if (initial === 'admin') {
      setCurrentScreen('admin');
      document.title = 'TRUST FUND i-BANKING | Admin Control Center';
    } else {
      document.title = 'TRUST FUND i-BANKING';
    }
    checkVoiceDeepLink();

    testFirebaseConnection();

    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
      window.removeEventListener('open-trustfund-voice-agent', handleCustomVoiceOpen);
    };
  }, []);

  // When user is authenticated and visits login screen, route to dashboard
  useEffect(() => {
    if (user && currentScreen === 'login') {
      handleNavigate('dashboard', true);
    }
  }, [user, currentScreen]);

  const handleNavigate = (screen: string, replace = false) => {
    const targetPath = getPathForScreen(screen);

    if (screen === 'admin') {
      setCurrentScreen('admin');
      document.title = 'TRUST FUND i-BANKING | Admin Control Center';
      if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
        if (replace) {
          window.history.replaceState({ screen: 'admin' }, '', targetPath);
        } else {
          window.history.pushState({ screen: 'admin' }, '', targetPath);
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    document.title = 'TRUST FUND i-BANKING';

    if (screen === 'welcome') {
      setCurrentScreen('welcome');
      if (typeof window !== 'undefined' && window.location.pathname !== '/') {
        if (replace) {
          window.history.replaceState({ screen: 'welcome' }, '', '/');
        } else {
          window.history.pushState({ screen: 'welcome' }, '', '/');
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (!user && ['dashboard', 'card', 'apply-loan', 'savings', 'transactions', 'notifications', 'profile', 'security'].includes(screen)) {
      setCurrentScreen('login');
      if (typeof window !== 'undefined') {
        window.history.pushState({ screen: 'login' }, '', getPathForScreen('login'));
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (screen === 'add-savings') {
      setCurrentScreen('savings');
      setOpenAddSavingsDefault(true);
      if (typeof window !== 'undefined') {
        window.history.pushState({ screen: 'savings' }, '', getPathForScreen('savings'));
      }
    } else {
      setOpenAddSavingsDefault(false);
      setCurrentScreen(screen);
      if (typeof window !== 'undefined') {
        if (replace) {
          window.history.replaceState({ screen }, '', targetPath);
        } else {
          window.history.pushState({ screen }, '', targetPath);
        }
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-800 text-white font-extrabold flex items-center justify-center mx-auto shadow-md animate-pulse">
            TF
          </div>
          <p className="text-sm font-semibold text-slate-700">TRUST FUND i-BANKING</p>
          <p className="text-xs text-slate-400">Loading secure environment...</p>
        </div>
      </div>
    );
  }

  // Full-page Admin Dashboard rendering (protected by AdminLogin)
  if (currentScreen === 'admin') {
    return (
      <>
        <AdminDashboard
          onBackToCustomerView={() => {
            handleNavigate('welcome');
          }}
        />
        <VoiceAgentModal
          isOpen={voiceModalOpen}
          onClose={() => setVoiceModalOpen(false)}
          autoStart={voiceAutoStart}
        />
      </>
    );
  }

  const isPublicScreen = currentScreen === 'welcome' || currentScreen === 'login' || currentScreen === 'registration';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans antialiased pb-20 sm:pb-0">
      {/* Header */}
      <Header
        activeScreen={currentScreen}
        onNavigate={handleNavigate}
        onOpenNotifications={() => handleNavigate('notifications')}
        onOpenVoiceAgent={() => openVoiceAgent(true)}
      />

      {/* Main Body */}
      <main className="flex-1">
        {currentScreen === 'welcome' && (
          <WelcomeScreen
            onStartRegistration={() => {
              setPrefilledLoginPhone('');
              setCurrentScreen('registration');
            }}
            onGoToLogin={() => {
              setPrefilledLoginPhone('');
              setCurrentScreen('login');
            }}
            onOpenAdminAccess={() => handleNavigate('admin')}
            onOpenVoiceAgent={() => openVoiceAgent(true)}
          />
        )}

        {currentScreen === 'login' && (
          <LoginScreen
            onBack={() => handleNavigate('welcome')}
            onGoToRegister={() => handleNavigate('registration')}
            onLoginSuccess={() => handleNavigate('dashboard', true)}
            initialPhone={prefilledLoginPhone}
          />
        )}

        {currentScreen === 'registration' && (
          <RegistrationFlow
            onBackToWelcome={() => handleNavigate('welcome')}
            onCompleted={() => handleNavigate('dashboard', true)}
            onGoToLogin={(phone?: string) => {
              if (phone) setPrefilledLoginPhone(phone);
              handleNavigate('login');
            }}
          />
        )}

        {currentScreen === 'dashboard' && (
          <CustomerDashboard
            onNavigate={handleNavigate}
            onOpenAddSavings={() => {
              setCurrentScreen('savings');
              setOpenAddSavingsDefault(true);
            }}
            onOpenVoiceAgent={() => openVoiceAgent(true)}
          />
        )}

        {currentScreen === 'card' && (
          <VirtualCardScreen
            onBack={() => setCurrentScreen('dashboard')}
            onNavigate={handleNavigate}
          />
        )}

        {currentScreen === 'loan' && (
          <LoanDetailsScreen onApplyNewLoan={() => setCurrentScreen(user ? 'apply-loan' : 'welcome')} />
        )}

        {currentScreen === 'apply-loan' && (
          <ApplyLoanScreen
            onBack={() => setCurrentScreen('dashboard')}
            onSuccess={() => setCurrentScreen('loan')}
          />
        )}

        {currentScreen === 'savings' && (
          <SavingsScreen
            isOpenAddModalDefault={openAddSavingsDefault}
            onCloseAddModalDefault={() => setOpenAddSavingsDefault(false)}
          />
        )}

        {currentScreen === 'transactions' && <TransactionsScreen />}

        {currentScreen === 'notifications' && (
          <NotificationsScreen
            onBack={() => setCurrentScreen('dashboard')}
            onNavigate={handleNavigate}
          />
        )}

        {currentScreen === 'profile' && <ProfileScreen onNavigate={handleNavigate} />}

        {currentScreen === 'security' && (
          <SecurityScreen onBack={() => setCurrentScreen('profile')} />
        )}

        {currentScreen === 'help' && (
          <HelpSupportScreen
            onBack={() => setCurrentScreen('profile')}
            onOpenVoiceAgent={() => openVoiceAgent(true)}
          />
        )}
      </main>

      {/* Subtle discreet footer */}
      <footer className="py-3 px-4 text-center text-[11px] text-slate-400 border-t border-slate-200/60 mt-auto bg-slate-50/80 flex items-center justify-center gap-2 sm:gap-3">
        <p>© 2026 TRUST FUND i-BANKING • Certified Microfinance Platform</p>
        <span>•</span>
        <button
          type="button"
          onClick={() => handleNavigate('admin')}
          className="text-slate-400 hover:text-slate-600 transition cursor-pointer p-0.5 opacity-40 hover:opacity-100"
          aria-label="Secure Security"
        >
          <Lock className="w-2.5 h-2.5 text-slate-400 hover:text-slate-600" />
        </button>
      </footer>

      {/* Mobile Bottom Navigation (Visible on customer screens when authenticated) */}
      {!isPublicScreen && (
        <BottomNav activeScreen={currentScreen} onNavigate={handleNavigate} />
      )}

      {/* Live Loan Disbursement Social Proof Notification */}
      <LiveLoanDisbursementToast />

      {/* Offline Connectivity Indicator */}
      <OfflineIndicator />

      {/* Floating Quick-Dial Customer Care Button */}
      {!voiceModalOpen && (
        <FloatingCustomerCareButton onClick={() => openVoiceAgent(true)} />
      )}

      {/* Live Customer Care Voice Support Modal */}
      <VoiceAgentModal
        isOpen={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        autoStart={voiceAutoStart}
      />
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <MainAppContent />
      </AuthProvider>
    </LanguageProvider>
  );
}

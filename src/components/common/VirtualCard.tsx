import React from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Eye, EyeOff } from 'lucide-react';
import { generateClientCardDetails } from '../../utils/cardGenerator';

export type CardVisualTheme = 'obsidian' | 'emerald-black' | 'titanium' | 'royal-gold';

interface VirtualCardProps {
  phone?: string;
  userId?: string;
  accountNumber?: string;
  availableBalance?: number;
  askingBalance?: number;
  holderName?: string | null;
  isVerified?: boolean;
  cardNameUnlocked?: boolean;
  cardNumber?: string | null;
  cardExpiry?: string | null;
  cardCvv?: string | null;
  cardTier?: string | null;
  cardTheme?: CardVisualTheme | string | null;
  cardStatus?: string | null;
  forceShowSensitive?: boolean;
  className?: string;
  variant?: 'account' | 'showcase';
}

const THEME_PALETTES: Record<
  CardVisualTheme,
  {
    bgStops: [string, string, string, string];
    glowColor: string;
    glowOpacity: string;
    borderClass: string;
    chipStops: [string, string, string, string, string];
    tierTextClass: string;
    accentTextClass: string;
  }
> = {
  obsidian: {
    bgStops: ['#161920', '#0b0c10', '#111318', '#050608'],
    glowColor: '#e2e8f0',
    glowOpacity: '0.09',
    borderClass: 'border-white/15',
    chipStops: ['#f1f5f9', '#cbd5e1', '#e2e8f0', '#94a3b8', '#64748b'],
    tierTextClass: 'text-slate-200/90',
    accentTextClass: 'text-amber-300/95',
  },
  'emerald-black': {
    bgStops: ['#0d2e26', '#071713', '#0a231c', '#030a08'],
    glowColor: '#34d399',
    glowOpacity: '0.14',
    borderClass: 'border-emerald-400/25',
    chipStops: ['#ecfdf5', '#cbd5e1', '#e2e8f0', '#94a3b8', '#475569'],
    tierTextClass: 'text-emerald-200/95',
    accentTextClass: 'text-emerald-300',
  },
  titanium: {
    bgStops: ['#334155', '#1e293b', '#273549', '#0f172a'],
    glowColor: '#f8fafc',
    glowOpacity: '0.13',
    borderClass: 'border-slate-300/30',
    chipStops: ['#f8fafc', '#cbd5e1', '#e2e8f0', '#94a3b8', '#64748b'],
    tierTextClass: 'text-slate-100',
    accentTextClass: 'text-sky-200',
  },
  'royal-gold': {
    bgStops: ['#241c0b', '#0f0c05', '#1b1507', '#070502'],
    glowColor: '#fbbf24',
    glowOpacity: '0.14',
    borderClass: 'border-amber-400/30',
    chipStops: ['#fef3c7', '#fcd34d', '#fde68a', '#d97706', '#92400e'],
    tierTextClass: 'text-amber-200',
    accentTextClass: 'text-amber-300',
  },
};

function formatCardPanDisplay(rawOrFormatted: string): string {
  const cleanDigits = rawOrFormatted.replace(/[^0-9A-Za-z*•]/g, '');
  if (!cleanDigits) return rawOrFormatted;
  if (cleanDigits.length >= 12 && /^\d+$/.test(cleanDigits)) {
    return cleanDigits.match(/.{1,4}/g)?.join('  ') || rawOrFormatted;
  }
  return rawOrFormatted.trim();
}

export const VirtualCard: React.FC<VirtualCardProps> = ({
  phone = '',
  userId = '',
  accountNumber = '—',
  availableBalance = 0,
  askingBalance = 0,
  holderName = null,
  isVerified = false,
  cardNameUnlocked = false,
  cardNumber = null,
  cardExpiry = null,
  cardCvv = null,
  cardTier = 'world',
  cardTheme = 'obsidian',
  cardStatus = 'ACTIVE',
  forceShowSensitive = false,
  className = '',
  variant = 'account',
}) => {
  const { formatTaka, language } = useLanguage();
  const [showBalance, setShowBalance] = React.useState(true);
  const [showCardNumber, setShowCardNumber] = React.useState(forceShowSensitive);
  const [showExp, setShowExp] = React.useState(forceShowSensitive);
  const [showCvv, setShowCvv] = React.useState(forceShowSensitive);
  const uid = React.useId().replace(/:/g, '');

  const autoCardDetails = React.useMemo(
    () => generateClientCardDetails({ phone, accountNumber, userId }),
    [phone, accountNumber, userId]
  );

  const resolvedPanFormatted = React.useMemo(() => {
    const custom = (cardNumber || '').trim();
    return custom ? formatCardPanDisplay(custom) : autoCardDetails.cardNumberFormatted;
  }, [cardNumber, autoCardDetails.cardNumberFormatted]);

  const resolvedExpiry = (cardExpiry || '').trim() || autoCardDetails.expiryDate;
  const resolvedCvv = (cardCvv || '').trim() || autoCardDetails.cvv;
  const resolvedTier = (cardTier || 'world').trim().toLowerCase();

  const normalizedTheme: CardVisualTheme =
    cardTheme === 'emerald-black' || cardTheme === 'titanium' || cardTheme === 'royal-gold'
      ? cardTheme
      : 'obsidian';
  const palette = THEME_PALETTES[normalizedTheme];

  const isNameActive = Boolean(isVerified || cardNameUnlocked);
  const trimmedHolder = (holderName || '').trim();
  const isDefaultPlaceholderName = trimmedHolder === 'সম্মানিত গ্রাহক' || trimmedHolder === 'Customer';

  const resolvedHolderDisplay = React.useMemo(() => {
    if (variant === 'showcase') {
      return 'CARD HOLDER';
    }
    if (!isNameActive) {
      return language === 'bn' ? 'যাচাইয়ের অপেক্ষায়' : 'PENDING VERIFICATION';
    }
    if (trimmedHolder && !isDefaultPlaceholderName) {
      return trimmedHolder;
    }
    return language === 'bn' ? 'সম্মানিত গ্রাহক' : 'VERIFIED CLIENT';
  }, [variant, isNameActive, trimmedHolder, isDefaultPlaceholderName, language]);

  const allSensitiveVisible = showCardNumber && showExp && showCvv;
  const toggleAllSensitive = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !allSensitiveVisible;
    setShowCardNumber(next);
    setShowExp(next);
    setShowCvv(next);
  };

  return (
    <div
      className={`group relative w-full select-none overflow-hidden rounded-[20px] bg-[#090a0d] text-white aspect-[1.586/1] min-h-[222px] sm:min-h-[242px] p-5 sm:p-6 flex flex-col justify-between border ${palette.borderClass} shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65),0_8px_20px_-6px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22),inset_0_-1px_0_rgba(0,0,0,0.9)] transition-shadow duration-300 ${className}`}
    >
      {/* Hyper-realistic brushed metallic & studio light SVG backdrop */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none"
        preserveAspectRatio="none"
        viewBox="0 0 400 252"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`bg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.bgStops[0]} />
            <stop offset="42%" stopColor={palette.bgStops[1]} />
            <stop offset="75%" stopColor={palette.bgStops[2]} />
            <stop offset="100%" stopColor={palette.bgStops[3]} />
          </linearGradient>
          <linearGradient id={`sheen-${uid}`} x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.11" />
            <stop offset="28%" stopColor="#ffffff" stopOpacity="0.02" />
            <stop offset="52%" stopColor="#ffffff" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.25" />
          </linearGradient>
          <radialGradient id={`glow-${uid}`} cx="25%" cy="18%" r="65%">
            <stop offset="0%" stopColor={palette.glowColor} stopOpacity={palette.glowOpacity} />
            <stop offset="60%" stopColor={palette.glowColor} stopOpacity="0.02" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
          <filter id={`grain-${uid}`} x="0%" y="0%" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncA type="linear" slope="0.055" />
            </feComponentTransfer>
          </filter>
        </defs>

        <rect width="400" height="252" fill={`url(#bg-${uid})`} />
        <rect width="400" height="252" fill={`url(#glow-${uid})`} />
        <polygon points="0,0 260,0 130,252 0,252" fill={`url(#sheen-${uid})`} />
        <g stroke="#ffffff" strokeOpacity="0.025" strokeWidth="0.5">
          <line x1="0" y1="36" x2="400" y2="36" />
          <line x1="0" y1="84" x2="400" y2="84" />
          <line x1="0" y1="142" x2="400" y2="142" />
          <line x1="0" y1="198" x2="400" y2="198" />
        </g>
        <rect width="400" height="252" filter={`url(#grain-${uid})`} />
      </svg>

      {/* Subtle hover specular sweep */}
      <div className="pointer-events-none absolute -inset-y-10 -left-1/2 w-1/2 rotate-12 bg-gradient-to-r from-transparent via-white/10 to-transparent opacity-0 group-hover:opacity-100 group-hover:translate-x-[260%] transition-all duration-1000 ease-out" />

      {/* 1. Top Header: Trust Fund i-Banking Brand Lockup + Privacy Toggle + Contactless NFC Waves */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Metallic Emblem */}
          <svg
            viewBox="0 0 28 28"
            className="w-6 h-6 sm:w-7 sm:h-7 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={`crest-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="50%" stopColor="#cbd5e1" />
                <stop offset="100%" stopColor="#94a3b8" />
              </linearGradient>
            </defs>
            <rect x="2" y="2" width="24" height="24" rx="4" fill="none" stroke={`url(#crest-${uid})`} strokeWidth="1.6" />
            <path d="M8 9h12v2.4h-4.7V20h-2.6v-8.6H8V9z" fill={`url(#crest-${uid})`} />
            <path d="M16.2 13.8h3.8v1.9h-2v1.2h1.7v1.7h-1.7V20h-1.8v-6.2z" fill="#e2e8f0" fillOpacity="0.9" />
          </svg>

          <div className="min-w-0 leading-none">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="font-serif text-[15px] sm:text-[17px] font-semibold tracking-wide text-slate-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] whitespace-nowrap">
                TRUST FUND
              </span>
              <span className="text-[11px] sm:text-xs font-medium tracking-[0.14em] text-slate-300/95 whitespace-nowrap">
                i-BANKING
              </span>
            </div>
            {variant === 'account' && accountNumber && accountNumber !== '—' && (
              <p className="text-[10px] font-mono text-slate-400 tracking-wider mt-1 truncate">
                A/C · {accountNumber}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {variant === 'account' && cardStatus === 'FROZEN' && (
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-rose-400">
              {language === 'bn' ? 'স্থগিত' : 'FROZEN'}
            </span>
          )}

          {variant === 'account' && (
            <button
              type="button"
              onClick={toggleAllSensitive}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[10px] font-medium text-slate-200 transition cursor-pointer whitespace-nowrap"
              title={allSensitiveVisible ? 'Hide card details' : 'Show card details'}
            >
              {allSensitiveVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              <span>
                {language === 'bn'
                  ? (allSensitiveVisible ? 'লুকান' : 'সব দেখুন')
                  : (allSensitiveVisible ? 'Hide All' : 'Show All')}
              </span>
            </button>
          )}

          {/* Contactless NFC Waves */}
          <svg
            viewBox="0 0 28 28"
            className="w-6 h-6 text-slate-200/90 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
            fill="none"
            aria-hidden="true"
          >
            <path d="M8.5 17.5a5 5 0 0 0 0-7" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
            <path d="M12.2 19.6a8.5 8.5 0 0 0 0-11.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
            <path d="M16 21.7a12 12 0 0 0 0-15.4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
            <path d="M19.8 23.8a15.5 15.5 0 0 0 0-19.6" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          </svg>
        </div>
      </div>

      {/* 2. Middle Row: EMV Chip + Live Card Balance (account) or Tier (showcase) */}
      <div className="relative z-10 flex items-center justify-between gap-3 my-1">
        {/* Metallic EMV Smart Chip */}
        <svg
          viewBox="0 0 54 40"
          className="w-11 h-8 sm:w-12 sm:h-9 shrink-0 rounded-[6px] shadow-[0_2px_6px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.65)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`chip-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={palette.chipStops[0]} />
              <stop offset="30%" stopColor={palette.chipStops[1]} />
              <stop offset="55%" stopColor={palette.chipStops[2]} />
              <stop offset="80%" stopColor={palette.chipStops[3]} />
              <stop offset="100%" stopColor={palette.chipStops[4]} />
            </linearGradient>
          </defs>
          <rect x="0.5" y="0.5" width="53" height="39" rx="5.5" fill={`url(#chip-${uid})`} stroke="#475569" strokeWidth="1" />
          <g stroke="#334155" strokeWidth="1.15" fill="none" strokeOpacity="0.85">
            <rect x="17" y="11" width="20" height="18" rx="3" />
            <line x1="0.5" y1="14" x2="17" y2="14" />
            <line x1="0.5" y1="26" x2="17" y2="26" />
            <line x1="37" y1="14" x2="53.5" y2="14" />
            <line x1="37" y1="26" x2="53.5" y2="26" />
            <line x1="27" y1="0.5" x2="27" y2="11" />
            <line x1="27" y1="29" x2="27" y2="39.5" />
            <path d="M17 20h6M31 20h6" />
          </g>
        </svg>

        {/* Right Side: Live Card Balance (account mode) + Tier Label (showcase) */}
        <div className="flex flex-col items-end text-right">
          {variant === 'account' ? (
            <>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-[0.12em] text-slate-400">
                  {language === 'bn' ? 'কার্ড ব্যালেন্স' : 'Card Balance'}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowBalance(!showBalance);
                  }}
                  className="text-slate-300/80 hover:text-white transition p-1 -m-1 cursor-pointer"
                  aria-label={showBalance ? 'Hide balance' : 'Show balance'}
                >
                  {showBalance ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="text-xl sm:text-2xl font-bold tracking-tight text-slate-50 tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                {showBalance ? formatTaka(availableBalance) : '৳ ••••••'}
              </div>
              {askingBalance > 0 && (
                <div className={`text-[10px] font-medium tracking-wide tabular-nums ${palette.accentTextClass}`}>
                  {language === 'bn' ? 'অনুমোদিত / ঋণ সীমা:' : 'Limit:'} {showBalance ? formatTaka(askingBalance) : '৳ ••••••'}
                </div>
              )}
            </>
          ) : (
            <span className={`text-[13px] sm:text-sm font-semibold tracking-[0.06em] lowercase drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)] ${palette.tierTextClass}`}>
              {resolvedTier}
            </span>
          )}
        </div>
      </div>

      {/* 3. Card Number (No static number on Showcase; auto-detected/admin-customized PAN + hide toggle on Account) + EXP + CVV */}
      <div className="relative z-10 space-y-1.5">
        {variant === 'account' ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <p className="font-mono text-[15px] sm:text-[18px] font-semibold tracking-[0.13em] sm:tracking-[0.16em] text-slate-100 tabular-nums whitespace-nowrap drop-shadow-[0_2px_2px_rgba(0,0,0,0.95)]">
                  {showCardNumber ? resolvedPanFormatted : autoCardDetails.cardNumberHidden}
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowCardNumber(!showCardNumber);
                  }}
                  className="text-slate-300/80 hover:text-white transition p-1 rounded hover:bg-white/10 cursor-pointer shrink-0"
                  aria-label={showCardNumber ? 'Hide card number' : 'Show card number'}
                  title={showCardNumber ? 'কার্ড নম্বর লুকান' : 'কার্ড নম্বর দেখুন'}
                >
                  {showCardNumber ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <span className={`text-[11px] font-semibold tracking-[0.06em] lowercase shrink-0 ${palette.tierTextClass}`}>
                {resolvedTier}
              </span>
            </div>

            {/* Individual Hide/Show Controls for EXP & CVV */}
            <div className="flex items-center gap-5 sm:gap-7 text-[10px] text-slate-300/90 pt-0.5">
              {/* EXP */}
              <div className="flex items-center gap-1.5">
                <span className="text-[8.5px] uppercase tracking-wider text-slate-400">EXP</span>
                <span className="font-mono text-[11px] font-semibold tracking-wider text-slate-200 tabular-nums">
                  {showExp ? resolvedExpiry : '••/••'}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowExp(!showExp);
                  }}
                  className="text-slate-400 hover:text-white transition p-0.5 rounded hover:bg-white/10 cursor-pointer"
                  aria-label={showExp ? 'Hide expiry date' : 'Show expiry date'}
                  title={showExp ? 'EXP লুকান' : 'EXP দেখুন'}
                >
                  {showExp ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                </button>
              </div>

              {/* CVV */}
              <div className="flex items-center gap-1.5">
                <span className="text-[8.5px] uppercase tracking-wider text-slate-400">CVV</span>
                <span className="font-mono text-[11px] font-semibold tracking-widest text-slate-200 tabular-nums">
                  {showCvv ? resolvedCvv : '•••'}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowCvv(!showCvv);
                  }}
                  className="text-slate-400 hover:text-white transition p-0.5 rounded hover:bg-white/10 cursor-pointer"
                  aria-label={showCvv ? 'Hide CVV' : 'Show CVV'}
                  title={showCvv ? 'CVV লুকান' : 'CVV দেখুন'}
                >
                  {showCvv ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                </button>
              </div>
            </div>
          </>
        ) : (
          /* Showcase Mode on Welcome Screen: No hardcoded card number */
          <div className="space-y-1.5">
            <p className="font-mono text-[15px] sm:text-[18px] font-semibold tracking-[0.18em] text-slate-300/75 tabular-nums whitespace-nowrap">
              ••••  ••••  ••••  ••••
            </p>
            <div className="flex items-center gap-6 text-[10px] text-slate-400 pt-0.5">
              <span>EXP <strong className="font-mono text-slate-300 tracking-wider ml-1">••/••</strong></span>
              <span>CVV <strong className="font-mono text-slate-300 tracking-widest ml-1">•••</strong></span>
            </div>
          </div>
        )}
      </div>

      {/* 4. Bottom Row: Client Cardholder Name (unlocked after verification/docs+fee/admin) & Authentic Interlocking Mastercard Logo */}
      <div className="relative z-10 flex items-end justify-between gap-2 pt-0.5">
        <div className="min-w-0">
          {variant === 'account' && !isNameActive ? (
            <div className="flex flex-col">
              <span className="text-[8.5px] uppercase tracking-[0.14em] text-slate-400">
                {language === 'bn' ? 'কার্ড হোল্ডার' : 'CARD HOLDER'}
              </span>
              <p className="text-[11px] sm:text-xs font-medium tracking-wider text-amber-300/85 truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                {resolvedHolderDisplay}
              </p>
            </div>
          ) : (
            <p className="font-mono text-[11.5px] sm:text-[13px] font-semibold tracking-[0.14em] uppercase text-slate-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] truncate">
              {resolvedHolderDisplay}
            </p>
          )}
        </div>

        {/* Authentic Mastercard Interlocking Circles + Wordmark */}
        <div className="flex flex-col items-center shrink-0">
          <svg
            viewBox="0 0 64 40"
            className="w-12 h-7 sm:w-14 sm:h-8 drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]"
            aria-label="Mastercard"
          >
            <circle cx="23" cy="20" r="15" fill="#EB001B" />
            <circle cx="41" cy="20" r="15" fill="#F79E1B" />
            <path d="M32 8.05a15 15 0 0 1 0 23.9 15 15 0 0 1 0-23.9z" fill="#FF5F00" />
          </svg>
          <span className="text-[8.5px] sm:text-[9px] font-semibold tracking-tight text-slate-100 leading-none -mt-0.5">
            mastercard.
          </span>
        </div>
      </div>
    </div>
  );
};

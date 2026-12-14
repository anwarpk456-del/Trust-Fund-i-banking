import { cleanBdPhone } from './loanFeeCalculator';

export interface ClientCardDetails {
  cardNumberRaw: string;
  cardNumberFormatted: string;
  cardNumberHidden: string;
  cardNumberLast4Masked: string;
  last4: string;
  expiryDate: string;
  cvv: string;
}

function fnv1aHash(str: string, seedOffset = 0): number {
  let hash = (0x811c9dc5 ^ seedOffset) >>> 0;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function computeLuhnCheckDigit(partial15: string): number {
  let sum = 0;
  for (let i = 0; i < partial15.length; i++) {
    let digit = parseInt(partial15[partial15.length - 1 - i], 10);
    if (i % 2 === 0) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Generates a unique, deterministic, Luhn-valid 16-digit World Mastercard PAN,
 * EXP (MM/YY), and 3-digit CVV for each client based on their phone / account / userId.
 */
export function generateClientCardDetails(params: {
  phone?: string | null;
  accountNumber?: string | null;
  userId?: string | null;
}): ClientCardDetails {
  const cleanPhone = cleanBdPhone(params.phone || '');
  const cleanAcc = String(params.accountNumber || '').replace(/[^A-Za-z0-9]/g, '');
  const cleanUid = String(params.userId || '').trim();

  // Primary identity seed ensures every distinct client always receives a distinct card
  const seed = cleanPhone || cleanAcc || cleanUid || 'GUEST';

  const h1 = fnv1aHash(seed, 101);
  const h2 = fnv1aHash(`${seed}:pan2`, 313);
  const h3 = fnv1aHash(`${seed}:exp_cvv`, 709);

  // World Mastercard BIN (5412 75...) + 9 deterministic digits + 1 Luhn check digit
  const midDigits = `${String(h1 % 100000).padStart(5, '0')}${String(h2 % 10000).padStart(4, '0')}`;
  const partial15 = `541275${midDigits}`;
  const checkDigit = computeLuhnCheckDigit(partial15);
  const full16 = `${partial15}${checkDigit}`;

  const g1 = full16.slice(0, 4);
  const g2 = full16.slice(4, 8);
  const g3 = full16.slice(8, 12);
  const g4 = full16.slice(12, 16);

  const monthNum = (h3 % 12) + 1;
  const yearOffset = (Math.floor(h3 / 12) % 3) + 29; // 29, 30, or 31
  const expiryDate = `${String(monthNum).padStart(2, '0')}/${yearOffset}`;

  const cvvNum = ((h3 >>> 8) % 900) + 100; // 100 - 999
  const cvv = String(cvvNum);

  return {
    cardNumberRaw: full16,
    cardNumberFormatted: `${g1}  ${g2}  ${g3}  ${g4}`,
    cardNumberHidden: '••••  ••••  ••••  ••••',
    cardNumberLast4Masked: `••••  ••••  ••••  ${g4}`,
    last4: g4,
    expiryDate,
    cvv,
  };
}

import { UserProfile } from '../types';
import { getCountryByCode, getCountryByName, CountryData } from './countries';

/**
 * Canonical storage currency is CFA (XAF, Cameroon).
 * Conversion multipliers relative to 1 CFA for international display & input.
 */
const CFA_TO_CURRENCY_RATE: Record<string, number> = {
  XAF: 1,
  XOF: 1,
  NGN: 2.65,
  GHS: 0.025,
  EUR: 0.00152,
  USD: 0.00165,
  CAD: 0.00225,
  GBP: 0.0013,
  ZAR: 0.030
};

export function resolveUserCountry(userOrCountry?: Pick<UserProfile, 'countryCode' | 'nationality' | 'currency'> | CountryData | string | null): CountryData {
  if (!userOrCountry) return getCountryByCode('CM');
  if (typeof userOrCountry === 'string') {
    const byCode = getCountryByCode(userOrCountry);
    if (byCode.code.toLowerCase() === userOrCountry.toLowerCase()) return byCode;
    return getCountryByName(userOrCountry);
  }
  if ('towns' in userOrCountry) {
    return userOrCountry;
  }
  if (userOrCountry.countryCode) {
    return getCountryByCode(userOrCountry.countryCode);
  }
  if (userOrCountry.nationality) {
    return getCountryByName(userOrCountry.nationality);
  }
  return getCountryByCode('CM');
}

export function isCameroonUser(user?: Pick<UserProfile, 'countryCode' | 'nationality'> | null): boolean {
  if (!user) return true;
  if (user.countryCode) return user.countryCode.toUpperCase() === 'CM';
  if (user.nationality) return user.nationality.toLowerCase() === 'cameroon';
  return true;
}

export function getCurrencyMeta(userOrCountry?: Pick<UserProfile, 'countryCode' | 'nationality' | 'currency'> | CountryData | string | null) {
  const country = resolveUserCountry(userOrCountry);
  const currency = country.currency || 'XAF';
  const rate = CFA_TO_CURRENCY_RATE[currency] ?? 1;
  const label = currency === 'XAF' || currency === 'XOF' ? 'CFA' : country.currencySymbol;
  const isDecimal = currency === 'EUR' || currency === 'USD' || currency === 'CAD' || currency === 'GBP' || currency === 'GHS';
  return { country, currency, rate, label, isDecimal };
}

export function cfaToLocalAmount(
  cfaAmount: number,
  userOrCountry?: Pick<UserProfile, 'countryCode' | 'nationality' | 'currency'> | CountryData | string | null
): number {
  const { rate, isDecimal } = getCurrencyMeta(userOrCountry);
  const raw = (cfaAmount || 0) * rate;
  return isDecimal ? Math.round(raw * 100) / 100 : Math.round(raw);
}

export function localToCfaAmount(
  localAmount: number,
  userOrCountry?: Pick<UserProfile, 'countryCode' | 'nationality' | 'currency'> | CountryData | string | null
): number {
  const { rate } = getCurrencyMeta(userOrCountry);
  if (!rate) return Math.round(localAmount || 0);
  return Math.round((localAmount || 0) / rate);
}

export function formatMoney(
  cfaAmount: number,
  userOrCountry?: Pick<UserProfile, 'countryCode' | 'nationality' | 'currency'> | CountryData | string | null
): string {
  const { currency, label, isDecimal } = getCurrencyMeta(userOrCountry);
  const val = cfaToLocalAmount(cfaAmount, userOrCountry);
  const formatted = isDecimal
    ? val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : Math.round(val).toLocaleString();

  if (currency === 'XAF' || currency === 'XOF') {
    return `${formatted} CFA`;
  }
  return `${label}${formatted}`;
}

export function formatTimeAgo(isoDate?: string, lang: 'en' | 'fr' = 'en'): string {
  if (!isoDate) return lang === 'fr' ? "À l'instant" : 'Just now';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (isNaN(diffMs) || diffMs < 60000) return lang === 'fr' ? "À l'instant" : 'Just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return lang === 'fr' ? `il y a ${mins}m` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return lang === 'fr' ? `il y a ${hrs}h` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return lang === 'fr' ? `il y a ${days}j` : `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return lang === 'fr' ? `il y a ${weeks} sem.` : `${weeks}w ago`;
  return new Date(isoDate).toLocaleDateString(lang === 'fr' ? 'fr-FR' : [], {
    month: 'short',
    day: 'numeric'
  });
}

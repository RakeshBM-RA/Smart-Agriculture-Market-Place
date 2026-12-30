export const SUPPORTED_LOCALES = ['en'] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

export const LOCALE_STORAGE_KEY = 'sam_language';

export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
};

export const NLP_RESPONSE_LOCALE_STORAGE_KEY = 'sam_nlp_response_language';

export function isSupportedLocale(value: unknown): value is Locale {
  return value === 'en';
}

export function validateLocale(_value: unknown): Locale {
  return DEFAULT_LOCALE;
}

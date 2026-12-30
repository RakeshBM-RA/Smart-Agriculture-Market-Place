'use client';

import en from './en.json';
import { DEFAULT_LOCALE, type Locale, isSupportedLocale } from '@/lib/config/locales';

const DICTIONARY = en as Record<string, string>;

export type TranslationKey = keyof typeof en;

export function t(_lang: unknown, key: TranslationKey, params?: Record<string, string | number>): string {
  let value = DICTIONARY[key];

  if (value === undefined) {
    value = key as string;
  }

  if (params) {
    value = value.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => {
      const replacement = params[name];
      return replacement === undefined ? _match : String(replacement);
    });
    value = value.replace(/\{(\w+)\}/g, (_match, name: string) => {
      const replacement = params[name];
      return replacement === undefined ? _match : String(replacement);
    });
  }

  return value;
}

export function isSupportedLocaleString(value: unknown): value is Locale {
  return isSupportedLocale(value);
}

export { DEFAULT_LOCALE };

export function useTranslation() {
  return {
    language: DEFAULT_LOCALE as Locale,
    t: (key: TranslationKey, params?: Record<string, string | number>) => t(DEFAULT_LOCALE, key, params),
  };
}

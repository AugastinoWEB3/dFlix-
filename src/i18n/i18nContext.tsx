import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import {
  DEFAULT_LANGUAGE_CODE,
  getLanguageMeta,
  SUPPORTED_LANGUAGES,
  defaultContentTranslationAdapter,
  type ContentTranslationAdapter,
  type SupportedLanguage,
} from './languages';
import { enDict, TRANSLATIONS, type TranslationKey } from './translations';

const STORAGE_KEY = 'dflix_language';

interface I18nContextValue {
  language: string;
  languageMeta: SupportedLanguage;
  dir: 'ltr' | 'rtl';
  languages: SupportedLanguage[];
  setLanguage: (code: string) => void;
  t: (key: TranslationKey) => string;
  formatNumber: (value: number) => string;
  formatDate: (value: string | Date | { toDate?: () => Date } | null | undefined) => string;
  contentTranslator: ContentTranslationAdapter;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) {
        return saved;
      }
    } catch {
      // Ignore storage access restrictions
    }
    return DEFAULT_LANGUAGE_CODE;
  });

  const languageMeta = useMemo(() => getLanguageMeta(language), [language]);

  useEffect(() => {
    document.documentElement.lang = languageMeta.code;
    document.documentElement.dir = languageMeta.dir;
    try {
      localStorage.setItem(STORAGE_KEY, languageMeta.code);
    } catch {
      // Ignore storage write errors
    }
  }, [languageMeta]);

  const setLanguage = useCallback((code: string) => {
    const valid = SUPPORTED_LANGUAGES.find((l) => l.code === code);
    setLanguageState(valid ? valid.code : DEFAULT_LANGUAGE_CODE);
  }, []);

  const t = useCallback(
    (key: TranslationKey): string => {
      const dict = TRANSLATIONS[language];
      if (dict && dict[key]) return dict[key] as string;
      return enDict[key];
    },
    [language]
  );

  const formatNumber = useCallback(
    (value: number): string => {
      try {
        return new Intl.NumberFormat(languageMeta.locale).format(value || 0);
      } catch {
        return String(value || 0);
      }
    },
    [languageMeta.locale]
  );

  const formatDate = useCallback(
    (value: string | Date | { toDate?: () => Date } | null | undefined): string => {
      if (!value) return '';
      let date: Date;
      if (value instanceof Date) {
        date = value;
      } else if (typeof value === 'object' && typeof value.toDate === 'function') {
        date = value.toDate();
      } else if (typeof value === 'string') {
        date = new Date(value);
      } else {
        return '';
      }
      if (Number.isNaN(date.getTime())) return typeof value === 'string' ? value : '';
      try {
        return new Intl.DateTimeFormat(languageMeta.locale, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        }).format(date);
      } catch {
        return date.toISOString().slice(0, 10);
      }
    },
    [languageMeta.locale]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      languageMeta,
      dir: languageMeta.dir,
      languages: SUPPORTED_LANGUAGES,
      setLanguage,
      t,
      formatNumber,
      formatDate,
      contentTranslator: defaultContentTranslationAdapter,
    }),
    [language, languageMeta, setLanguage, t, formatNumber, formatDate]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}

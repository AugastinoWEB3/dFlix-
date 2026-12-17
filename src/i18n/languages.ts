export interface SupportedLanguage {
  code: string;
  name: string;
  nativeName: string;
  dir: 'ltr' | 'rtl';
  regionGroup: string;
  locale: string;
}

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr', regionGroup: 'Global', locale: 'en-US' },
  { code: 'zh-CN', name: 'Chinese (Simplified)', nativeName: '简体中文', dir: 'ltr', regionGroup: 'Asia', locale: 'zh-CN' },
  { code: 'zh-TW', name: 'Chinese (Traditional)', nativeName: '繁體中文', dir: 'ltr', regionGroup: 'Asia', locale: 'zh-TW' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', dir: 'rtl', regionGroup: 'Middle East & Africa', locale: 'ar-SA' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', dir: 'ltr', regionGroup: 'Asia', locale: 'hi-IN' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', dir: 'ltr', regionGroup: 'Europe', locale: 'de-DE' },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', dir: 'ltr', regionGroup: 'Africa', locale: 'sw-KE' },
  { code: 'fr', name: 'French', nativeName: 'Français', dir: 'ltr', regionGroup: 'Europe & Africa', locale: 'fr-FR' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', dir: 'ltr', regionGroup: 'Global', locale: 'pt-BR' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', dir: 'ltr', regionGroup: 'Asia', locale: 'ko-KR' },
  { code: 'ha', name: 'Hausa', nativeName: 'Hausa', dir: 'ltr', regionGroup: 'Nigeria', locale: 'ha-NG' },
  { code: 'yo', name: 'Yoruba', nativeName: 'Yorùbá', dir: 'ltr', regionGroup: 'Nigeria', locale: 'yo-NG' },
  { code: 'ig', name: 'Igbo', nativeName: 'Asụsụ Igbo', dir: 'ltr', regionGroup: 'Nigeria', locale: 'ig-NG' },
  { code: 'pcm', name: 'Nigerian Pidgin', nativeName: 'Naijá Pidgin', dir: 'ltr', regionGroup: 'Nigeria', locale: 'en-NG' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', dir: 'ltr', regionGroup: 'Asia', locale: 'ja-JP' },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', dir: 'ltr', regionGroup: 'Asia', locale: 'vi-VN' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', dir: 'ltr', regionGroup: 'Global', locale: 'es-ES' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', dir: 'ltr', regionGroup: 'Europe', locale: 'it-IT' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', dir: 'ltr', regionGroup: 'Europe & Asia', locale: 'ru-RU' },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', dir: 'ltr', regionGroup: 'Asia', locale: 'id-ID' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', dir: 'ltr', regionGroup: 'Europe & Asia', locale: 'tr-TR' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', dir: 'ltr', regionGroup: 'Asia', locale: 'bn-BD' },
  { code: 'th', name: 'Thai', nativeName: 'ไทย', dir: 'ltr', regionGroup: 'Asia', locale: 'th-TH' },
];

export const DEFAULT_LANGUAGE_CODE = 'en';

export function getLanguageMeta(code: string): SupportedLanguage {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) || SUPPORTED_LANGUAGES[0];
}

/**
 * Pluggable framework for future AI-powered content translation
 * (movie descriptions, news articles, episode synopses).
 * Remains strictly passive until an administrator configures a translation backend.
 */
export interface ContentTranslationAdapter {
  readonly id: string;
  readonly isConfigured: boolean;
  translateText(text: string, targetLanguage: string, sourceLanguage?: string): Promise<string>;
}

export const defaultContentTranslationAdapter: ContentTranslationAdapter = {
  id: 'passthrough_original',
  isConfigured: false,
  async translateText(text: string): Promise<string> {
    return text;
  },
};

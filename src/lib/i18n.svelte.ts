import { LOCALES, type Key, type Lang } from './locales.generated';

// Strings come from the web client's own locale files (see
// scripts/sync-locales.mjs), which also carry Russian and Romanian. The app is
// English unless a language was chosen explicitly (localStorage 'lang'); it does
// not follow the phone's language. A key missing in a language falls back to English.

function initial(): Lang {
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('lang') : null;
  return saved === 'ru' || saved === 'ro' ? saved : 'en';
}

class I18n {
  lang = $state<Lang>(initial());
}

export const i18n = new I18n();

/** Translate a key; reactive in templates because it reads the current language. */
export function t(key: Key): string {
  const dict = LOCALES[i18n.lang] as Partial<Record<Key, string>>;
  return dict[key] ?? LOCALES.en[key];
}

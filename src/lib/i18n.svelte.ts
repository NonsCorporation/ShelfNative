import { LOCALES, type Key, type Lang } from './locales.generated';

// The app speaks the web client's three languages (en/ru/ro), taken from the
// phone's language; strings come from the client's own locale files (see
// scripts/sync-locales.mjs). A key missing in a language falls back to English.

function detect(): Lang {
  const tag = (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en').toLowerCase();
  if (tag.startsWith('ru')) return 'ru';
  if (tag.startsWith('ro')) return 'ro';
  return 'en';
}

class I18n {
  lang = $state<Lang>(detect());
}

export const i18n = new I18n();

/** Translate a key; reactive in templates because it reads the current language. */
export function t(key: Key): string {
  const dict = LOCALES[i18n.lang] as Partial<Record<Key, string>>;
  return dict[key] ?? LOCALES.en[key];
}

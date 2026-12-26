import { en } from '@/lib/locales/en'
import { ru } from '@/lib/locales/ru'
import { ro } from '@/lib/locales/ro'
import { native } from '@/lib/locales/native'
import { save, saved } from './saved'

export type Language = 'en' | 'ru' | 'ro'
export type TFn = (key: string, vars?: Record<string, string | number>) => string

const words: Record<Language, Record<string, string>> = {
  en: { ...en, ...native.en },
  ru: { ...ru, ...native.ru },
  ro: { ...ro, ...native.ro },
}
const known = (v: unknown): v is Language => v === 'en' || v === 'ru' || v === 'ro'
const system = navigator.language.split('-')[0]

export const i18n = $state({ language: saved<Language>('language', known(system) ? system : 'en', known) })

export function setLanguage(l: Language) {
  i18n.language = l
  document.documentElement.lang = l
  save('language', l)
}
document.documentElement.lang = i18n.language

export const t: TFn = (key, vars) => {
  let s = words[i18n.language][key] ?? words.en[key]
  if (s === undefined) {
    if (import.meta.env.DEV) console.warn(`No words for "${key}"`)
    return key
  }
  if (vars) for (const [name, value] of Object.entries(vars)) s = s.replaceAll(`{${name}}`, String(value))
  return s
}
/** The words for `key`, or nothing where there are none (a tag or genre the app has no translation for). */
export const known_t = (key: string): string | undefined => words[i18n.language][key] ?? words.en[key]

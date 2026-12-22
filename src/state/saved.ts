/** A setting kept on this device. */
export function saved<T>(key: string, fallback: T, valid: (v: unknown) => boolean = (v) => typeof v === typeof fallback): T {
  try {
    const v = JSON.parse(localStorage.getItem(`shelf.${key}`) ?? 'null')
    return v !== null && valid(v) ? (v as T) : fallback
  } catch {
    return fallback
  }
}
export const save = (key: string, value: unknown) => localStorage.setItem(`shelf.${key}`, JSON.stringify(value))

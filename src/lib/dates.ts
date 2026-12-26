import { i18n } from '@/state/i18n.svelte'

// Days are "YYYY-MM-DD" in local time; moments are Unix seconds.
const two = (n: number) => String(n).padStart(2, '0')
export const day = (d: Date | number | string = new Date()): string => {
  const x = typeof d === 'number' ? new Date(d * 1000) : new Date(d)
  return Number.isNaN(x.getTime()) ? '' : `${x.getFullYear()}-${two(x.getMonth() + 1)}-${two(x.getDate())}`
}
export const today = () => day()

/** A day as a moment: today is now, any other day its noon, so it stays that day in every time zone near. */
export function dayToUnix(d: string): number {
  if (!d) return 0
  if (d === today()) return Math.floor(Date.now() / 1000)
  const [y, m, dd] = d.split('-').map(Number)
  return Math.floor(new Date(y, m - 1, dd, 12).getTime() / 1000)
}

/** "12 Mar 2026", and without the year when it is this one and `short`. */
export function showDate(d: string | number | undefined, short = false): string {
  if (!d) return ''
  const x = typeof d === 'number' ? new Date(d * 1000) : new Date(d)
  if (Number.isNaN(x.getTime())) return ''
  const year = short && x.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
  return x.toLocaleDateString(i18n.language, { year, month: 'short', day: 'numeric' }).replace(/\s*г\.$/, '')
}

/** "3 h ago", or the date once it is over a week. */
export function ago(at: number): string {
  const s = Date.now() / 1000 - at
  if (s > 7 * 86400) return showDate(at, true)
  const f = new Intl.RelativeTimeFormat(i18n.language, { numeric: 'auto', style: 'short' })
  if (s < 60) return f.format(0, 'minute')
  if (s < 3600) return f.format(-Math.floor(s / 60), 'minute')
  if (s < 86400) return f.format(-Math.floor(s / 3600), 'hour')
  return f.format(-Math.floor(s / 86400), 'day')
}

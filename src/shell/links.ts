import { openUrl } from '@/lib/native'
import { navigate } from '@/state/router.svelte'

const OURS = /^(www\.)?someshelf\.com$|^localhost$|^127\.0\.0\.1$/

/** The address inside the app that a link means, or null when it leads elsewhere. */
export function inside(href: string): string | null {
  if (/^\/(?!\/)/.test(href)) return href
  try {
    const url = new URL(href)
    // someshelf://b/<id>: what the browser calls the host is our first part.
    if (url.protocol === 'someshelf:') return `/${`${url.host}${url.pathname}`.replace(/^\/+|\/+$/g, '')}${url.search}`
    if (/^https?:$/.test(url.protocol) && OURS.test(url.hostname)) return url.pathname + url.search
  } catch {
    /* not an address */
  }
  return null
}

export function follow(href: string) {
  const to = inside(href)
  if (to) navigate(to)
  else if (/^(https?|mailto|tel):/i.test(href)) openUrl(href)
}

/** Every link in the app: ours opens here, others in the browser. */
export function onLinkClick(e: MouseEvent) {
  const a = (e.target as Element).closest?.('a[href]')
  if (!a || e.defaultPrevented) return
  e.preventDefault()
  if (e.button === 0 || e.button === 1) follow(a.getAttribute('href')!)
}

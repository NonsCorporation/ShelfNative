// Stands in for src/lib/native.ts in a browser (`npm run dev:web`), for working on the screens. Never shipped.
let renewing: Promise<boolean> | null = null
const renew = () => (renewing ??= fetch('/api/auth/refresh', { method: 'POST' }).then((r) => r.ok, () => false).finally(() => (renewing = null)))

export const isNative = false
export async function request(path: string, init: RequestInit = {}): Promise<{ response: Response; expired: boolean }> {
  let response = await fetch(path, init)
  if (response.status !== 401 || path.startsWith('/api/auth/')) return { response, expired: false }
  if (!(await renew())) return { response, expired: true }
  response = await fetch(path, init)
  return { response, expired: response.status === 401 }
}
export const picture = (url?: string | null) => url || undefined
export const openUrl = (url: string) => void window.open(url, '_blank', 'noopener')
export async function saveFile(name: string, blob: Blob) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
  a.click()
  return true
}
export const canGoogle = true
export const googleSignIn = async (_title: string) => {}
export type UpdateInfo = { currentVersion: string; version: string; notes: string; mode: 'in-app' | 'external'; downloadUrl: string | null; releaseUrl: string }
export const canUpdate = false
export const updateVersion = async () => ''
export const updateCheck = async (): Promise<UpdateInfo | null> => null
export const updateInstall = async (_update: UpdateInfo, _progress: (done: number, total: number | null) => void) => {}
export const onGoogleSignIn = async (_f: (r: { ok: boolean; error: string | null }) => void) => () => {}
export type Connection = { online: boolean; waiting: number; sent?: number }
export const onConnection = (_f: (c: Connection) => void) => {}
export async function chatLine(message: (json: string) => void, up: (on: boolean) => void) {
  const ws = new WebSocket(`ws://${location.host}/api/chat-socket`)
  ws.onopen = () => up(true)
  ws.onclose = () => up(false)
  ws.onmessage = (e) => message(e.data)
  return () => ws.close()
}
export const notify = async (_title: string, _body: string) => {}
export const setBadge = (_n: number) => {}
export const isFocused = () => document.visibilityState === 'visible'
/** A browser's own address picks the first screen, so a screenshot can start anywhere. */
export const onLink = async (f: (url: string) => void) => {
  if (location.pathname !== '/' || location.search) f(location.href)
}
export const onBack = (_f: () => void) => {}
export const win = { minimize() {}, toggleMaximize() {}, close() {}, isMaximized: async () => false, onResized(_f: () => void) {}, toggleFullscreen: async () => {} }

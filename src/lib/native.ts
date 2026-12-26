// Everything the page asks of the system. `vite --mode web` swaps this file for src/dev/native.ts.
import { convertFileSrc, invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { onBackButtonPress } from '@tauri-apps/api/app'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { getCurrent, onOpenUrl } from '@tauri-apps/plugin-deep-link'
import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification'
import { openUrl as open } from '@tauri-apps/plugin-opener'
import { isMobile } from './platform'
import { toBase64 } from './bytes'

export const isNative = true

type Head = { status: number; content_type: string; disposition: string; remembered: boolean; queued: boolean; expired: boolean }

/** A request to the server, through the Rust side. Throws, as `fetch` does, when the server cannot be reached. */
export async function request(path: string, init: RequestInit = {}): Promise<{ response: Response; expired: boolean }> {
  const headers = new Headers(init.headers)
  const call: Record<string, unknown> = { method: init.method ?? 'GET', path }
  if (typeof init.body === 'string') call.body = init.body
  else if (init.body) {
    // A form or a picture: let the browser lay it out, then hand over the bytes.
    const laidOut = new Response(init.body)
    call.bytes = await toBase64(await laidOut.blob())
    if (!headers.has('Content-Type')) headers.set('Content-Type', laidOut.headers.get('Content-Type') ?? '')
  }
  call.content_type = headers.get('Content-Type') || null
  const packed = await invoke<ArrayBuffer>('api', { call }).catch((e) => {
    throw new TypeError(String(e))
  })
  const size = new DataView(packed).getUint32(0)
  const head: Head = JSON.parse(new TextDecoder().decode(new Uint8Array(packed, 4, size)))
  const empty = head.status === 204 || head.status === 205 || head.status === 304
  const response = new Response(empty ? null : packed.slice(4 + size), {
    status: head.status,
    headers: { 'Content-Type': head.content_type, 'Content-Disposition': head.disposition },
  })
  return { response, expired: head.expired }
}

/** The address a picture is shown by: kept on the device after the first time. */
export const picture = (url?: string | null): string | undefined =>
  !url ? undefined : /^https?:/i.test(url) ? convertFileSrc(url, 'shelfimg') : url

export const openUrl = (url: string) => void open(url).catch(() => {})

/** Ask where to save it. False if they changed their mind. */
export const saveFile = async (name: string, blob: Blob): Promise<boolean> =>
  invoke('save_file', { name, bytes: await toBase64(blob) })

// A window of its own on a computer (google.rs), the account sheet on a phone (google_phone.rs).
export const canGoogle = true
export const googleSignIn = (title: string) => invoke<void>('google_sign_in', { title })
export const onGoogleSignIn = (f: (r: { ok: boolean; error: string | null }) => void) => listen<any>('google-sign-in', (e) => f(e.payload))

export type Connection = { online: boolean; waiting: number; sent?: number }
export const onConnection = (f: (c: Connection) => void) => void listen<Connection>('connection', (e) => f(e.payload))

/** The live line for messages. `up` says when it connects and drops. */
export async function chatLine(message: (json: string) => void, up: (on: boolean) => void): Promise<() => void> {
  const off = await Promise.all([
    listen<string>('chat', (e) => message(e.payload)),
    listen<{ up: boolean }>('chat-line', (e) => up(e.payload.up)),
  ])
  await invoke('chat_connect')
  return () => {
    off.forEach((f) => f())
    void invoke('chat_disconnect')
  }
}

export async function notify(title: string, body: string) {
  try {
    if ((await isPermissionGranted()) || (await requestPermission()) === 'granted') sendNotification({ title, body })
  } catch {
    /* no notifications on this system */
  }
}

/** The count on the app's icon (the dock, some launchers). */
export const setBadge = (n: number) => {
  if (!isMobile) getCurrentWindow().setBadgeCount(n || undefined).catch(() => {})
}

export const isFocused = () => document.visibilityState === 'visible' && document.hasFocus()

/** Links to the app: someshelf://… and, on a phone, the web version's own. */
export async function onLink(f: (url: string) => void) {
  const take = (link: string) => {
    // Google's answer to a sign-in that went through the phone's browser.
    if (isMobile && link.startsWith('someshelf://auth')) {
      const query = new URLSearchParams(link.split('?')[1])
      void invoke('google_finish', { code: query.get('code'), error: query.get('auth_error') }).catch(() => {})
    } else f(link)
  }
  const first = await getCurrent().catch(() => null)
  first?.forEach(take)
  await onOpenUrl((urls) => urls.forEach(take)).catch(() => {})
}

/** Android's back button or gesture. */
export const onBack = (f: () => void) => {
  if (isMobile) onBackButtonPress(f).catch(() => {})
}

export type UpdateInfo = {
  currentVersion: string
  version: string
  notes: string
  /** 'in-app' on a computer (download, install, restart); 'external' on a phone (opens the APK's download). */
  mode: 'in-app' | 'external'
  downloadUrl: string | null
  releaseUrl: string
}
export const canUpdate = true
export const updateVersion = () => invoke<string>('update_current_version')
export const updateCheck = () => invoke<UpdateInfo | null>('update_check')
export async function updateInstall(update: UpdateInfo, progress: (done: number, total: number | null) => void) {
  const off = await listen<{ downloaded: number; total: number | null }>('update-progress', (e) => progress(e.payload.downloaded, e.payload.total))
  try {
    await invoke('update_install', { downloadUrl: update.downloadUrl ?? update.releaseUrl })
  } finally {
    off()
  }
}

export const win = {
  minimize: () => void getCurrentWindow().minimize(),
  toggleMaximize: () => void getCurrentWindow().toggleMaximize(),
  close: () => void getCurrentWindow().close(),
  isMaximized: () => getCurrentWindow().isMaximized(),
  onResized: (f: () => void) => void getCurrentWindow().onResized(f),
  toggleFullscreen: async () => {
    const w = getCurrentWindow()
    await w.setFullscreen(!(await w.isFullscreen()))
  },
}

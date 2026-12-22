import { request } from '@/lib/native'

// Requests to the library server. They are made by the Rust side (src-tauri/src/api.rs), which holds the session, renews
// it, and answers from memory when there is no connection; here they look like `fetch`, so the services read as usual.

/** Links the app shares point at the web version. */
export const SITE_URL = 'https://someshelf.com'

let onSessionExpired: (() => void) | null = null
/** Called when the session is over for good. */
export function setOnSessionExpired(handler: (() => void) | null): void {
  onSessionExpired = handler
}

/** A request with the signed-in person's session. */
export async function authedFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const { response, expired } = await request(input, init)
  if (expired) onSessionExpired?.()
  return response
}

/** Signing in and up: a 401 there means a wrong password, not a session that ran out. */
export const authApi = async (path: string, init: RequestInit = {}): Promise<Response> => (await request(path, init)).response

/** Have the server keep a copy of a cover found elsewhere (librarians). */
export async function downloadCoverToB2(coverUrl: string): Promise<string> {
  const res = await authedFetch('/api/upload/library-cover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: coverUrl }),
  })
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
  if (!res.ok || !data.url) throw new Error(data.error ?? 'Failed to download cover')
  return data.url
}

import { authedFetch, setOnSessionExpired } from '@/lib/api'
import type { HorizonStatus } from '@/services/billingService'
import type { Visibility } from '@/lib/profile'
import { logoutRequest } from '@/services/authService'
import { app, type LoginReason } from './app.svelte'

export interface LibraryUser {
  id: number
  uuid?: string
  username: string
  email: string
  /** Whether deleting the account asks for a password (Google-only accounts have none). */
  has_password?: boolean
  name?: string
  role?: string
  avatar_url?: string
  first_name?: string
  last_name?: string
  bio?: string
  /** Banner colour ("F12312"), empty = automatic; and a banner picture. */
  banner_color?: string
  banner_url?: string
  horizon?: HorizonStatus
  location_country?: string
  location_city?: string
  bio_visibility?: Visibility
  location_visibility?: Visibility
  /** False until the welcome step after signing up is saved or skipped. */
  finished_introduction?: boolean
}

export const auth = $state({ user: null as LibraryUser | null, loading: true, /** The server could not be asked. */ unreachable: false })

export async function refreshUser() {
  try {
    const res = await authedFetch('/api/me')
    if (res.ok) auth.user = await res.json()
    else if (res.status === 401) auth.user = null
    auth.unreachable = !res.ok && res.status !== 401
  } catch {
    auth.unreachable = true
  }
  auth.loading = false
}

export async function logout() {
  await logoutRequest()
  auth.user = null
}

setOnSessionExpired(() => (auth.user = null))

/** For something that needs an account: true if there is one, else the sign-in window opens and says why. */
export function signedIn(reason?: LoginReason): boolean {
  if (auth.user) return true
  app.login = { reason }
  return false
}

// Updates to the app itself (src-tauri/src/updater.rs, docs/updates.md).
import { canUpdate, updateCheck, updateInstall, updateVersion, type UpdateInfo } from '@/lib/native'
import { save, saved } from './saved'

/** The Google Play build (.github/workflows/play.yml): the store updates it. */
export const fromStore = Boolean(import.meta.env.VITE_SHELF_STORE)

const DAY = 24 * 60 * 60 * 1000
const text = (v: unknown): v is string => typeof v === 'string'
const number = (v: unknown): v is number => typeof v === 'number'

export const updates = $state({
  current: '',
  available: null as UpdateInfo | null,
  checking: false,
  installing: false,
  /** Download progress, 0..100, when the size is known. */
  progress: null as number | null,
  /** A check by hand found nothing newer. */
  upToDate: false,
  dismissed: false,
  error: '',
})

const message = (e: unknown) => (typeof e === 'string' ? e : e instanceof Error ? e.message : String(e))

export async function loadVersion() {
  if (canUpdate && !updates.current) updates.current = await updateVersion().catch(() => '')
}

/** Looks for a newer release. `silent` is for the check at startup, where errors stay quiet. */
export async function checkForUpdates({ silent = false } = {}) {
  if (!canUpdate || fromStore || updates.checking || updates.installing) return
  updates.checking = true
  if (!silent) {
    updates.error = ''
    updates.upToDate = false
  }
  try {
    await loadVersion()
    const found = await updateCheck()
    updates.available = found
    if (found) {
      updates.dismissed = silent && saved('update.dismissed', '', text) === found.version
      updates.upToDate = false
    } else {
      // Only "nothing new" is remembered for a day: a waiting update is offered again at the next start.
      save('update.checked', Date.now())
      if (!silent) updates.upToDate = true
    }
  } catch (e) {
    if (!silent) updates.error = message(e)
  } finally {
    updates.checking = false
  }
}

/** At startup: at most once a day while there is nothing new. */
export async function autoCheckForUpdates() {
  // A development build is signed differently from the released one, so it could not install it.
  if (import.meta.env.DEV || Date.now() - saved('update.checked', 0, number) < DAY) return
  await checkForUpdates({ silent: true })
}

/** On a computer installs and restarts; on a phone opens the download. */
export async function installUpdate() {
  const update = updates.available
  if (!update || updates.installing) return
  updates.installing = true
  updates.progress = null
  updates.error = ''
  try {
    await updateInstall(update, (done, total) => (updates.progress = total ? Math.min(100, Math.round((done / total) * 100)) : null))
  } catch (e) {
    updates.error = message(e)
  } finally {
    updates.installing = false
  }
}

/** Hides the banner for this version until it is looked for by hand. */
export function dismissUpdate() {
  updates.dismissed = true
  if (updates.available) save('update.dismissed', updates.available.version)
}

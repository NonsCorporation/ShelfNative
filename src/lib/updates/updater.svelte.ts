// The page's side of updates (src-tauri/src/updater.rs, docs/updates.md).
import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

/** The Google Play build (.github/workflows/play.yml): the store updates it. */
export const fromStore = Boolean(import.meta.env.VITE_SHELF_STORE);

export interface UpdateInfo {
  currentVersion: string;
  version: string;
  notes: string;
  /** 'in-app' on a computer (download, install, restart); 'external' on Android (opens the APK's download). */
  mode: 'in-app' | 'external';
  downloadUrl: string | null;
  releaseUrl: string;
}

const LAST_CHECK_KEY = 'someshelf:update:lastCheck';
const DISMISSED_KEY = 'someshelf:update:dismissed';
const AUTO_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

export const updater = $state({
  currentVersion: '',
  available: null as UpdateInfo | null,
  checking: false,
  installing: false,
  /** Download progress, 0..100, when the size is known. */
  progress: null as number | null,
  /** A check by hand found nothing newer. */
  upToDate: false,
  dismissed: false,
  error: '',
});

const message = (e: unknown) => (typeof e === 'string' ? e : e instanceof Error ? e.message : String(e));

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered, then.
  }
}

export async function loadCurrentVersion() {
  if (updater.currentVersion) return;
  try {
    updater.currentVersion = await invoke<string>('update_current_version');
  } catch {
    // A plain browser, without Tauri.
  }
}

/** Looks for a newer release. `silent` is for the check at startup, where errors stay quiet. */
export async function checkForUpdates({ silent = false } = {}) {
  if (fromStore || updater.checking || updater.installing) return;
  updater.checking = true;
  if (!silent) {
    updater.error = '';
    updater.upToDate = false;
  }
  try {
    await loadCurrentVersion();
    const info = await invoke<UpdateInfo | null>('update_check');
    updater.available = info;
    if (info) {
      updater.dismissed = silent && read(DISMISSED_KEY) === info.version;
      updater.upToDate = false;
    } else {
      // Only "nothing new" is remembered for a day: a waiting update is offered again at the next start.
      write(LAST_CHECK_KEY, String(Date.now()));
      if (!silent) updater.upToDate = true;
    }
  } catch (e) {
    if (!silent) updater.error = message(e);
  } finally {
    updater.checking = false;
  }
}

/** At startup: at most once a day while there is nothing new. */
export async function autoCheckForUpdates() {
  // A development build is signed differently from the released one, so it could not install it.
  if (import.meta.env.DEV) return;
  if (Date.now() - Number(read(LAST_CHECK_KEY) || 0) < AUTO_CHECK_INTERVAL_MS) return;
  await checkForUpdates({ silent: true });
}

/** On a computer installs and restarts; on a phone opens the download. */
export async function installUpdate() {
  const update = updater.available;
  if (!update || updater.installing) return;
  updater.installing = true;
  updater.progress = null;
  updater.error = '';

  let unlisten: UnlistenFn | null = null;
  try {
    if (update.mode === 'in-app') {
      unlisten = await listen<{ downloaded: number; total: number | null }>('update-progress', ({ payload }) => {
        const { downloaded, total } = payload;
        updater.progress = total ? Math.min(100, Math.round((downloaded / total) * 100)) : null;
      });
    }
    await invoke('update_install', { downloadUrl: update.downloadUrl ?? update.releaseUrl });
  } catch (e) {
    updater.error = message(e);
  } finally {
    unlisten?.();
    updater.installing = false;
  }
}

/** Hides the banner for this version until it is looked for by hand. */
export function dismissUpdate() {
  updater.dismissed = true;
  if (updater.available) write(DISMISSED_KEY, updater.available.version);
}

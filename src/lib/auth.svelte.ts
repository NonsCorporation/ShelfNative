import { invoke } from '@tauri-apps/api/core';
import { getCurrent, onOpenUrl } from '@tauri-apps/plugin-deep-link';
import { openUrl } from '@tauri-apps/plugin-opener';
import { api, setOnSessionExpired } from './api';
import { t } from './i18n.svelte';

// Mirrors the web client's AuthContext/authService against the same backend,
// which is its own identity provider. Password flows set the session cookies in
// Rust's jar directly; Google runs in the system browser and returns through the
// someshelf://auth deep link (see src-tauri/src/lib.rs).

/** Shape of GET /api/me. */
export interface LibraryUser {
  id: number;
  uuid?: string;
  username: string;
  email: string;
  name?: string;
  first_name?: string;
  last_name?: string;
  bio?: string;
  location_country?: string;
  location_city?: string;
  avatar_url?: string;
}

export type AuthResult = { ok: true } | { ok: false; error: string };

async function post(path: string, body?: unknown): Promise<AuthResult> {
  try {
    const res = await api.post<{ error?: string }>(path, body);
    if (res.ok) return { ok: true };
    const error = typeof res.body === 'object' && typeof res.body?.error === 'string' ? res.body.error : '';
    return { ok: false, error: error || 'Something went wrong. Please try again.' };
  } catch {
    return { ok: false, error: 'Could not reach the server. Please try again.' };
  }
}

// ?auth_error=<code> from the server's Google callback, as the web client words it.
function googleError(code: string): string {
  switch (code) {
    case 'google_unverified':
      return t('authErrGoogleUnverified');
    case 'banned':
      return t('authErrBanned');
    case 'deleted':
      return t('authErrDeleted');
    default:
      return t('authErrGoogle');
  }
}

class Auth {
  user = $state<LibraryUser | null>(null);
  /** True until the first /api/me check finishes. */
  loading = $state(true);
  /** A Google sign-in code is being exchanged. */
  exchanging = $state(false);
  /** Why a Google sign-in didn't complete, for the sign-in screen. */
  googleError = $state('');

  // The same deep link can arrive through getCurrent() and onOpenUrl(); a code is
  // single-use, so redeem each only once.
  #seen = new Set<string>();

  async init() {
    setOnSessionExpired(() => {
      this.user = null;
    });
    await this.#listen();
    if (!this.user) await this.refreshUser();
    this.loading = false;
  }

  async refreshUser() {
    try {
      const res = await api.get<LibraryUser>('/api/me');
      this.user = res.ok ? res.body : null;
    } catch {
      this.user = null;
    }
  }

  async #listen() {
    const handle = (urls: string[] | null) => {
      for (const raw of urls ?? []) {
        if (this.#seen.has(raw)) continue;
        this.#seen.add(raw);
        void this.#handleLink(raw);
      }
    };
    try {
      handle(await getCurrent());
      await onOpenUrl(handle);
    } catch (e) {
      console.error('deep links unavailable', e);
    }
  }

  async #handleLink(raw: string) {
    let params: URLSearchParams;
    try {
      params = new URL(raw).searchParams;
    } catch {
      return;
    }
    const failure = params.get('auth_error');
    const code = params.get('code');
    if (failure) {
      this.googleError = googleError(failure);
    } else if (code) {
      this.exchanging = true;
      try {
        const res = await invoke<{ status: number }>('google_finish', { code });
        if (res.status >= 200 && res.status < 300) {
          this.googleError = '';
          await this.refreshUser();
        } else {
          this.googleError = t('authErrGoogle');
        }
      } catch {
        this.googleError = t('authErrGoogle');
      } finally {
        this.exchanging = false;
      }
    }
  }

  /**
   * Google sign-in. First the system account sheet (Credential Manager, like other
   * native apps); if that isn't available on this device or isn't set up yet, the
   * browser route.
   */
  async google() {
    this.googleError = '';
    this.exchanging = true;
    try {
      const r = await invoke<{ outcome: string; code?: string; detail?: string }>('google_native');
      if (r.outcome === 'signedIn') {
        await this.refreshUser();
        return;
      }
      if (r.outcome === 'cancelled') return;
      if (r.outcome === 'failed') {
        this.googleError = googleError(r.code ?? '');
        return;
      }
      console.warn('native Google sheet unavailable, using the browser:', r.detail);
    } catch (e) {
      console.warn('native Google sign-in failed, using the browser:', e);
    } finally {
      this.exchanging = false;
    }
    await this.#googleInBrowser();
  }

  async #googleInBrowser() {
    try {
      await openUrl(await invoke<string>('google_start'));
    } catch {
      this.googleError = t('authErrGoogle');
    }
  }

  // Password flows — same endpoints and payloads as the web client's authService.
  async login(emailOrUsername: string, password: string): Promise<AuthResult> {
    const res = await post('/api/auth/login', { email_or_username: emailOrUsername, password });
    if (res.ok) await this.refreshUser();
    return res;
  }
  signup = (email: string, password: string, name: string, surname: string) =>
    post('/api/auth/signup', { email, password, name, surname });
  async confirmSignup(code: string): Promise<AuthResult> {
    const res = await post('/api/auth/signup/confirm', { code });
    if (res.ok) await this.refreshUser();
    return res;
  }
  resendConfirmation = (email: string) => post('/api/auth/signup/resend', { email });
  forgotPassword = (email: string) => post('/api/auth/password/forgot', { email });
  resetPassword = (code: string, password: string) => post('/api/auth/password/reset', { code, password });

  async logout() {
    try {
      await post('/api/auth/logout');
    } finally {
      await invoke('clear_session');
      this.user = null;
    }
  }
}

export const auth = new Auth();

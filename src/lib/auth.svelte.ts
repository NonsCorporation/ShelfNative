import { invoke } from '@tauri-apps/api/core';
import { getCurrent, onOpenUrl } from '@tauri-apps/plugin-deep-link';
import { openUrl } from '@tauri-apps/plugin-opener';
import { nons } from './api';

// Shelf has no login form or user table of its own. Signing in opens nons's
// hosted login page in the system browser (Google rejects embedded WebViews,
// and the app never touches a password). When that page finishes it redirects
// to `shelfnative://?rt=<one-time refresh token>`; we exchange that token for
// real session cookies via /api/auth/mobile-session — a request made by the
// app itself, so the Set-Cookie lands in the app's own cookie jar.

const REDIRECT_URI = 'shelfnative://';

export interface User {
  id: string;
  email: string;
  username: string;
  name: string;
  avatar?: string;
}

interface RawUser {
  id?: number | string;
  email?: string;
  username?: string;
  name?: string;
  surname?: string;
  profile_picture?: string | null;
}

function mapUser(d: RawUser): User {
  return {
    id: String(d.id ?? ''),
    email: d.email ?? '',
    username: d.username ?? '',
    name: [d.name, d.surname].filter(Boolean).join(' ') || d.username || '',
    avatar: d.profile_picture ?? undefined,
  };
}

class Auth {
  user = $state<User | null>(null);
  /** True until the first /me check finishes. */
  loading = $state(true);
  signingIn = $state(false);
  error = $state<string | null>(null);

  // A refresh token is single-use, and the same deep link can arrive through
  // both getCurrent() and onOpenUrl(): redeem each token once.
  #redeemed = new Set<string>();

  async init() {
    await this.#listen();
    if (!this.user) this.user = await this.#fetchMe();
    this.loading = false;
  }

  async #fetchMe(): Promise<User | null> {
    try {
      const res = await nons.get<RawUser>('/api/auth/me');
      return res.ok ? mapUser(res.body) : null;
    } catch {
      return null;
    }
  }

  async #listen() {
    const handle = (urls: string[] | null) => {
      for (const raw of urls ?? []) {
        try {
          const rt = new URL(raw).searchParams.get('rt');
          if (rt) void this.#redeem(rt);
        } catch {
          /* not a URL we understand */
        }
      }
    };
    try {
      handle(await getCurrent());
      await onOpenUrl(handle);
    } catch (e) {
      console.error('deep link unavailable', e);
    }
  }

  async #redeem(token: string) {
    if (this.#redeemed.has(token)) return;
    this.#redeemed.add(token);
    this.signingIn = true;
    try {
      const res = await nons.post<{ error?: string; user?: RawUser }>('/api/auth/mobile-session', {
        refresh_token: token,
      });
      if (!res.ok) {
        this.#redeemed.delete(token);
        this.error = res.body?.error || 'Sign-in failed';
        return;
      }
      this.user = (await this.#fetchMe()) ?? (res.body.user ? mapUser(res.body.user) : null);
      this.error = null;
    } catch {
      this.#redeemed.delete(token);
      this.error = 'Network error';
    } finally {
      this.signingIn = false;
    }
  }

  async login() {
    this.error = null;
    try {
      const { loginUrl } = await invoke<{ loginUrl: string }>('config');
      await openUrl(`${loginUrl}?redirect=${encodeURIComponent(REDIRECT_URI)}`);
    } catch {
      this.error = "Couldn't open the sign-in page";
    }
  }

  async logout() {
    try {
      await nons.post('/api/auth/logout');
    } finally {
      await invoke('clear_session');
      this.user = null;
    }
  }
}

export const auth = new Auth();

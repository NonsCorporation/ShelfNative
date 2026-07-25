import * as Device from 'expo-device';
import { Platform } from 'react-native';

// shelf-native has no login or user table of its own: identity is entirely
// owned by nons-server (the sole IdP for every nons service, see
// nons-server/README.md). Auth rides HttpOnly cookies (access_token /
// refresh_token) scoped to nons-server's domain; React Native's fetch is
// backed by native networking (NSURLSession / OkHttp) with its own
// per-app cookie jar, so every request just needs `credentials: 'include'`
// and the session rides along automatically — same mechanism nons-native
// uses, and the same cookie the web clients get via COOKIE_DOMAIN=.nonsapp.com.
//
// Two backends are involved:
// - NONS_API_URL: nons-server — owns /api/auth/* (login, signup, Google
//   OAuth, refresh, logout). This is the only place shelf-native logs in.
// - LIBRARY_API_URL: nons-library-server — this app's actual data backend.
//   It has NO auth endpoints of its own; it validates the same access_token
//   via JWKS. We just attach the shared cookie to requests here too.

// "localhost" resolves to the device/emulator itself, not your dev machine.
// The Android emulator special-cases 10.0.2.2 as an alias back to the host's
// localhost; a physical device has no such alias and needs your machine's LAN
// IP set explicitly via EXPO_PUBLIC_NONS_API_URL / EXPO_PUBLIC_LIBRARY_API_URL.
function resolveBaseUrl(configured: string | undefined, port: number): string {
  if (configured) return configured;
  if (Platform.OS === 'android' && !Device.isDevice) {
    return `http://10.0.2.2:${port}`;
  }
  return `http://localhost:${port}`;
}

export const NONS_API_URL = resolveBaseUrl(process.env.EXPO_PUBLIC_NONS_API_URL, 8080);
export const LIBRARY_API_URL = resolveBaseUrl(process.env.EXPO_PUBLIC_LIBRARY_API_URL, 8081);

// nons-platform-client (id.nonsapp.com) — the dedicated sign-in app, same one
// nons-library bounces signed-out users to. shelf-native has no login form of
// its own: it opens this in a system browser tab (see auth-context.tsx) the
// same way it opens Google's consent screen, and gets handed a one-time token
// back through a deep link once the browser-side login completes.
export const NONS_LOGIN_URL = resolveBaseUrl(process.env.EXPO_PUBLIC_NONS_LOGIN_URL, 5174);

// nons-client (nonsapp.com) — the main social app. Distinct from
// NONS_LOGIN_URL: that's where signed-out users go to authenticate, this is
// where signed-in users go for things like editing their profile.
export const NONS_APP_URL = resolveBaseUrl(process.env.EXPO_PUBLIC_NONS_APP_URL, 3000);

// Deduped across concurrent 401s — several screens can hit an expired token
// at once, and without this they'd each fire their own /api/auth/refresh
// simultaneously.
let refreshPromise: Promise<boolean> | null = null;

// Only nons-server (the IdP) can mint a fresh access_token, regardless of
// which backend the expired request was aimed at.
function refreshAccessToken(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch(`${NONS_API_URL}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

async function withAuth(url: string, init: RequestInit = {}): Promise<Response> {
  const opts: RequestInit = { credentials: 'include', ...init };

  const response = await fetch(url, opts);
  if (response.status !== 401) return response;

  const refreshed = await refreshAccessToken();
  if (!refreshed) return response;

  return fetch(url, opts);
}

// nonsFetch calls the identity provider (nons-server) with the shared
// session cookie, transparently renewing it on expiry.
export function nonsFetch(input: string, init?: RequestInit): Promise<Response> {
  return withAuth(`${NONS_API_URL}${input}`, init);
}

// libraryFetch calls this app's own backend (nons-library-server) with the
// same shared cookie — it never talks auth to nons-server itself, only
// validates the token it's handed.
export function libraryFetch(input: string, init?: RequestInit): Promise<Response> {
  return withAuth(`${LIBRARY_API_URL}${input}`, init);
}

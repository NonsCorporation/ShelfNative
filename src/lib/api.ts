import { invoke } from '@tauri-apps/api/core';

// Every request goes through Rust (src-tauri/src/lib.rs), which owns the
// session cookie jar and renews an expired access token on a 401.

export interface ApiResult<T = unknown> {
  status: number;
  ok: boolean;
  body: T;
}

// Called when a request is still 401 after Rust's refresh-and-retry: the
// session is gone for good, so the app should fall back to the sign-in screen.
let onSessionExpired: (() => void) | null = null;
export function setOnSessionExpired(handler: (() => void) | null): void {
  onSessionExpired = handler;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  const res = await invoke<{ status: number; body: T }>('api', { method, path, body: body ?? null });
  // /api/auth/* answers 401 for a wrong password; that's not an expired session.
  if (res.status === 401 && !path.startsWith('/api/auth/')) onSessionExpired?.();
  return { status: res.status, ok: res.status >= 200 && res.status < 300, body: res.body };
}

export const api = {
  get: <T = unknown>(path: string) => call<T>('GET', path),
  post: <T = unknown>(path: string, body?: unknown) => call<T>('POST', path, body),
  put: <T = unknown>(path: string, body?: unknown) => call<T>('PUT', path, body),
  del: <T = unknown>(path: string) => call<T>('DELETE', path),
};

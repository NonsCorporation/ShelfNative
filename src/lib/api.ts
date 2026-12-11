import { invoke } from '@tauri-apps/api/core';

// Every request goes through Rust (src-tauri/src/lib.rs), which owns the
// session cookie jar and renews an expired access token on a 401.
export type Target = 'nons' | 'library';

export interface ApiResult<T = unknown> {
  status: number;
  ok: boolean;
  body: T;
}

async function call<T>(target: Target, method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  const res = await invoke<{ status: number; body: T }>('api', { target, method, path, body: body ?? null });
  return { status: res.status, ok: res.status >= 200 && res.status < 300, body: res.body };
}

const client = (target: Target) => ({
  get: <T = unknown>(path: string) => call<T>(target, 'GET', path),
  post: <T = unknown>(path: string, body?: unknown) => call<T>(target, 'POST', path, body),
  put: <T = unknown>(path: string, body?: unknown) => call<T>(target, 'PUT', path, body),
  del: <T = unknown>(path: string) => call<T>(target, 'DELETE', path),
});

/** nons-server: the identity provider (/api/auth/*, profiles). */
export const nons = client('nons');
/** nons-library-server: shelves, ratings, the catalog. */
export const library = client('library');

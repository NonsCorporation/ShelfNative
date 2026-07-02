import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { NONS_API_URL } from '@/lib/api';

// Required by expo-web-browser so a web popup auth session resolves; a no-op
// on native. Must run once at module load, before any WebBrowser call.
WebBrowser.maybeCompleteAuthSession();

// Android lets the user pick any Custom-Tabs-capable browser as their
// default, and openAuthSessionAsync honors that choice. Non-Chrome Custom
// Tabs implementations have shown real compatibility gaps with this exact
// redirect-cookie flow, so prefer Chrome when it's installed, without
// forcing it as the user's system default. (Mirrors nons-native.)
async function preferredGoogleAuthBrowserPackage(): Promise<string | undefined> {
  if (Platform.OS !== 'android') return undefined;
  try {
    const { browserPackages } = await WebBrowser.getCustomTabsSupportingBrowsersAsync();
    return browserPackages.includes('com.android.chrome') ? 'com.android.chrome' : undefined;
  } catch {
    return undefined;
  }
}

export interface User {
  id: string;
  email: string;
  username: string;
  firstName?: string;
  lastName?: string;
  avatar?: string;
  role?: string;
  createdAt?: string;
}

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: string | null;
}

interface Result {
  success: boolean;
  error?: string;
}

interface AuthContextType extends AuthState {
  loginWithEmail: (emailOrUsername: string, password: string) => Promise<Result>;
  loginWithGoogle: () => Promise<Result>;
  signupWithEmail: (email: string, password: string, name?: string, surname?: string) => Promise<Result>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function mapUser(data: any): User {
  return {
    id: data?.id?.toString(),
    email: data?.email,
    username: data?.username,
    firstName: data?.name,
    lastName: data?.surname,
    avatar: data?.profile_picture ?? undefined,
    role: data?.role,
    createdAt: data?.created_at ? new Date(data.created_at * 1000).toISOString() : undefined,
  };
}

// shelf-native has no signup/login endpoints of its own — every identity
// operation here talks directly to nons-server (NONS_API_URL), the sole IdP
// shared across every nons service. A successful call sets the shared
// access_token/refresh_token cookies in this app's own cookie jar; from then
// on nons-library-server accepts the same cookie without shelf-native ever
// handling a password. See src/lib/api.ts for the two-backend split.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    isLoading: true,
    isAuthenticated: false,
    error: null,
  });

  const fetchCurrentUser = useCallback(async (): Promise<User | null> => {
    try {
      const response = await fetch(`${NONS_API_URL}/api/auth/me`, {
        method: 'GET',
        credentials: 'include',
      });

      if (response.ok) {
        return mapUser(await response.json());
      }

      if (response.status === 401) {
        const refreshResponse = await fetch(`${NONS_API_URL}/api/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });

        if (refreshResponse.ok) {
          const retryResponse = await fetch(`${NONS_API_URL}/api/auth/me`, {
            method: 'GET',
            credentials: 'include',
          });
          if (retryResponse.ok) {
            return mapUser(await retryResponse.json());
          }
        }
      }

      return null;
    } catch (error) {
      console.error('Failed to fetch current user:', error);
      return null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const user = await fetchCurrentUser();
      if (cancelled) return;
      setState({ user, isLoading: false, isAuthenticated: !!user, error: null });
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchCurrentUser]);

  const loginWithEmail = useCallback(
    async (emailOrUsername: string, password: string): Promise<Result> => {
      try {
        const response = await fetch(`${NONS_API_URL}/api/auth/login`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email_or_username: emailOrUsername, password }),
        });

        const data = await response.json();

        if (response.ok) {
          // The login response only carries id/email/username; pull the full
          // profile (name, avatar) from /me so the UI can show it.
          const full = await fetchCurrentUser();
          setState((prev) => ({ ...prev, user: full ?? mapUser(data.user), isAuthenticated: true, error: null }));
          return { success: true };
        }

        return { success: false, error: data.error || 'Login failed' };
      } catch {
        return { success: false, error: 'Network error' };
      }
    },
    [fetchCurrentUser]
  );

  // Exchanges the one-time refresh token from the OAuth deep link for real
  // session cookies (via /api/auth/mobile-session) and loads the full profile.
  // Idempotent: the same token can arrive through two channels — the
  // openAuthSessionAsync return value AND the global Linking listener below —
  // and a refresh token is single-use (rotated on exchange), so we must only
  // redeem each one once. The synchronous has()/add() guard dedupes them.
  const redeemedTokens = useRef<Set<string>>(new Set());
  const completeGoogleSession = useCallback(
    async (refreshToken: string): Promise<Result> => {
      if (redeemedTokens.current.has(refreshToken)) return { success: true };
      redeemedTokens.current.add(refreshToken);
      try {
        const response = await fetch(`${NONS_API_URL}/api/auth/mobile-session`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });

        const data = await response.json();

        if (!response.ok) {
          redeemedTokens.current.delete(refreshToken); // allow a fresh attempt
          return { success: false, error: data.error || 'Google sign-in failed' };
        }

        const full = await fetchCurrentUser();
        setState((prev) => ({ ...prev, user: full ?? mapUser(data.user), isAuthenticated: true, error: null }));
        // Close the auth tab if it's still lingering (e.g. when the deep link
        // reopened the app rather than being caught by openAuthSessionAsync).
        try {
          WebBrowser.dismissAuthSession();
        } catch {}
        return { success: true };
      } catch {
        redeemedTokens.current.delete(refreshToken);
        return { success: false, error: 'Network error' };
      }
    },
    [fetchCurrentUser]
  );

  // Catch the OAuth deep-link redirect from any entry point: a warm 'url'
  // event, a cold start (getInitialURL), or the reload Expo Go sometimes does
  // when returning via an exp:// link. Redeeming here (not just from
  // openAuthSessionAsync's return) is what makes the flow survive that reload.
  useEffect(() => {
    const handleUrl = (url: string | null) => {
      if (!url) return;
      const { queryParams } = Linking.parse(url);
      const rt = queryParams?.rt;
      if (typeof rt === 'string') completeGoogleSession(rt);
    };
    Linking.getInitialURL()
      .then(handleUrl)
      .catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    return () => sub.remove();
  }, [completeGoogleSession]);

  // Google sign-in has to open the consent screen in a secure system browser
  // (SFSafariViewController / Custom Tabs via WebBrowser.openAuthSessionAsync)
  // rather than an in-app WebView — Google rejects WebView user agents. That
  // system browser has its own cookie jar, isolated from the app's networking
  // stack, so nons-server can't just set auth cookies during the OAuth
  // round-trip like it does for web. Instead it redirects back to a deep link
  // carrying a one-time refresh token (`?rt=...`), which we immediately
  // exchange via /api/auth/mobile-session — a normal same-origin fetch from
  // the app, so *that* response's Set-Cookie lands in the app's own cookie
  // jar, same as email/password login.
  const loginWithGoogle = useCallback(async (): Promise<Result> => {
    try {
      // Redirect back to the app root, not a made-up path: returning via a
      // deep link reopens the app through Expo Router, and any path without a
      // matching screen renders the "unmatched route" error. The root always
      // resolves. Under Expo Go this is Expo's exp:// dev-proxy URL (reliably
      // handed back to the running project); in a standalone/dev-client build
      // it's this app's own "shelfnative" scheme. nons-server trusts both.
      const redirectUri = Linking.createURL('');
      const authUrl = `${NONS_API_URL}/api/auth/google/login?redirect=${encodeURIComponent(redirectUri)}`;
      const browserPackage = await preferredGoogleAuthBrowserPackage();

      const result = await WebBrowser.openAuthSessionAsync(
        authUrl,
        redirectUri,
        browserPackage ? { browserPackage } : undefined
      );

      // Happy path: the tab handed the redirect URL straight back to us. If it
      // didn't (cancel, dismiss, or an Expo Go reload), the global Linking
      // listener still redeems the token, so a non-success here isn't fatal.
      if (result.type === 'success' && result.url) {
        const { queryParams } = Linking.parse(result.url);
        const refreshToken = queryParams?.rt;
        if (typeof refreshToken === 'string') {
          return completeGoogleSession(refreshToken);
        }
      }

      return { success: false };
    } catch {
      return { success: false, error: 'Network error' };
    }
  }, [completeGoogleSession]);

  const signupWithEmail = useCallback(
    async (email: string, password: string, name?: string, surname?: string): Promise<Result> => {
      try {
        const response = await fetch(`${NONS_API_URL}/api/auth/signup`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, name, surname }),
        });

        const data = await response.json();

        if (response.ok) {
          return { success: true };
        }

        return { success: false, error: data.error || 'Signup failed' };
      } catch {
        return { success: false, error: 'Network error' };
      }
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await fetch(`${NONS_API_URL}/api/auth/logout`, { method: 'POST', credentials: 'include' });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setState({ user: null, isLoading: false, isAuthenticated: false, error: null });
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const user = await fetchCurrentUser();
    setState((prev) => ({ ...prev, user, isAuthenticated: !!user }));
  }, [fetchCurrentUser]);

  const clearError = useCallback(() => setState((prev) => ({ ...prev, error: null })), []);

  return (
    <AuthContext.Provider
      value={{ ...state, loginWithEmail, loginWithGoogle, signupWithEmail, logout, refreshUser, clearError }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

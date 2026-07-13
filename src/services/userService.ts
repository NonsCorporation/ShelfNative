import { nonsFetch } from '@/lib/api';

// Port of nons-library's src/services/userService.ts: resolves a public
// profile by username via nons-server (the identity provider). The numeric
// `id` returned is the shared SSO user id — the same id nons-library-server
// keys shelves/ratings/challenges by, so it's how the /u/[id] profile screen
// fetches a user's library after resolving their identity here.

export interface PublicProfile {
  id: number;
  name: string;
  username: string;
  avatarUrl?: string;
}

// nons-server GET /api/user/profile/:username (UserPublicProfileResponse).
interface ProfileResponse {
  id: number;
  name?: string;
  surname?: string;
  username: string;
  profile_picture?: string;
  avatar_url?: string;
}

export async function fetchPublicProfile(username: string): Promise<PublicProfile | null> {
  try {
    const res = await nonsFetch(`/api/user/profile/${encodeURIComponent(username)}`);
    if (!res.ok) return null;
    const p: ProfileResponse = await res.json();
    return {
      id: p.id,
      name: [p.name, p.surname].filter(Boolean).join(' ') || p.username,
      username: p.username,
      avatarUrl: p.avatar_url || p.profile_picture || undefined,
    };
  } catch {
    return null;
  }
}

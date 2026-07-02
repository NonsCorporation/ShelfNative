import type { SymbolViewProps } from 'expo-symbols';

import type { MediaType } from '@/lib/media';

// Matches nons-library-server's activity_service.Event JSON shape exactly
// (the wire "type" is feedVerb()'d server-side: Go's "shelved" kind becomes
// "added" here — everything else passes through unchanged).
export type ActivityType = 'added' | 'started' | 'progress' | 'finished' | 'dnf' | 'rated' | 'reviewed';

export interface ActivityMedia {
  id: number;
  uuid: string;
  type: MediaType;
  title: string;
  author?: string;
  director?: string;
  year?: number;
  description?: string;
  cover_url?: string;
}

export interface ActivityEvent {
  user_id: number;
  post_id: number;
  type: ActivityType;
  value?: number; // rating, 1..10 (five-star display at half-star steps)
  progress_pct?: number;
  page?: number;
  note?: string;
  at: number; // unix seconds
  media?: ActivityMedia;
}

// Mirrors nons-library's ActivityCard.tsx VERB_KEY + en.ts strings verbatim —
// same sentence template everywhere: "{name} {verb} {mediaTitle}".
export const ACTIVITY_VERB: Record<ActivityType, string> = {
  rated: 'rated',
  finished: 'finished',
  started: 'started',
  added: 'added',
  reviewed: 'reviewed',
  progress: 'made progress on',
  dnf: 'gave up on',
};

// Mirrors nons-library's ActivityCard.tsx progress badge text
// (":112-116" — "Page {page}" and/or "{pct}%", joined with " · ").
export function progressBadgeText(event: ActivityEvent): string | null {
  const parts = [event.page ? `Page ${event.page}` : null, event.progress_pct ? `${event.progress_pct}%` : null].filter(
    Boolean
  );
  return parts.length ? parts.join(' · ') : null;
}

// Coarse "Xm/h/d ago" — matches the informal relative timestamps used
// throughout nons-library's activity/feed UI.
export function relativeTime(unixSeconds: number): string {
  const diffSeconds = Date.now() / 1000 - unixSeconds;
  if (diffSeconds < 60) return 'just now';
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m ago`;
  if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h ago`;
  if (diffSeconds < 604800) return `${Math.floor(diffSeconds / 86400)}d ago`;
  return new Date(unixSeconds * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// Five-star display at half-star steps from a 0-10 rating value — mirrors
// nons-library's ActivityCard.tsx Stars component (":32-49") exactly:
// starValue = (i+1)*2; full if value >= starValue; half if value === starValue-1.
export type StarState = 'full' | 'half' | 'empty';

export function starStates(value: number): StarState[] {
  return [0, 1, 2, 3, 4].map((i) => {
    const starValue = (i + 1) * 2;
    if (value >= starValue) return 'full';
    if (value === starValue - 1) return 'half';
    return 'empty';
  });
}

// expo-symbols has no fill/weight toggle on Android (confirmed: "star" is the
// outline glyph there too), so full/half/empty are three distinct codepoints,
// not one glyph with a parameter — same "star_rate" family used for the
// rating badges elsewhere in the app.
export const STAR_ICON: Record<StarState, SymbolViewProps['name']> = {
  full: { ios: 'star.fill', android: 'star_rate', web: 'star_rate' },
  half: { ios: 'star.leadinghalf.filled', android: 'star_rate_half', web: 'star_rate_half' },
  empty: { ios: 'star', android: 'star', web: 'star' },
};

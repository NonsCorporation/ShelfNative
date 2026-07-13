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


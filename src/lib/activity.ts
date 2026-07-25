import type { MediaType } from '@/lib/media';

// Matches nons-library-server's activity_service.Event JSON shape exactly
// (the wire "type" is feedVerb()'d server-side: Go's "shelved" kind becomes
// "added" here — everything else passes through unchanged).
export type ActivityType = 'added' | 'started' | 'progress' | 'finished' | 'dnf' | 'rated' | 'reviewed' | 'challenge_joined';

// The joined challenge's info, as enriched server-side onto a
// 'challenge_joined' event — mirrors nons-library-server's ActivityEvent
// wire shape (challenge_model.Challenge fields it bothers to send, not the
// full row). `media` is never set for this event type; use this instead.
export interface ActivityChallenge {
  uuid: string;
  title: string;
  official: boolean;
  period: '' | 'yearly' | 'monthly';
  start_date: number;
  media_type?: MediaType;
}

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
  // Only set when type === 'challenge_joined'.
  challenge?: ActivityChallenge;
  goal?: number; // the joiner's numeric target, for goal-style challenges
  // Set when this event is a group member's like/comment on someone else's
  // post rather than that post's own author posting it — mirrors
  // nons-library-server's ActivityEvent.reaction wire field.
  reaction?: { actor_id: number; type: 'like' | 'comment' };
}

// Mirrors nons-library's ActivityCard.tsx VERB_KEY + en.ts strings verbatim —
// same sentence template everywhere: "{name} {verb} {mediaTitle}".
// 'challenge_joined' is never read from here — like web's VERB_KEY, this
// entry only satisfies the exhaustive Record type; ChallengeActivityCard
// renders its own fixed "joined" header instead (see that component).
export const ACTIVITY_VERB: Record<ActivityType, string> = {
  rated: 'rated',
  finished: 'finished',
  started: 'started',
  added: 'added',
  reviewed: 'reviewed',
  progress: 'made progress on',
  dnf: 'gave up on',
  challenge_joined: 'joined',
};

// Mirrors nons-library's ActivityCard.tsx progress badge text
// (":112-116" — "Page {page}" and/or "{pct}%", joined with " · ").
export function progressBadgeText(event: ActivityEvent): string | null {
  const parts = [event.page ? `Page ${event.page}` : null, event.progress_pct ? `${event.progress_pct}%` : null].filter(
    Boolean
  );
  return parts.length ? parts.join(' · ') : null;
}

// "2026 Reading Challenge" for the official yearly goal, else the
// challenge's own title. Port of nons-library's ChallengeActivityCard title
// logic (lib/challenge.ts challengeTitle, applied to the feed event's
// trimmed challenge payload rather than a full Challenge row).
export function challengeEventTitle(challenge: ActivityChallenge): string {
  if (challenge.official && challenge.period === 'yearly') {
    const year = new Date(challenge.start_date * 1000).getUTCFullYear();
    return `${year} Reading Challenge`;
  }
  return challenge.title;
}

export const CHALLENGE_GOAL_UNIT: Record<MediaType, string> = { book: 'books', movie: 'films', series: 'series' };

// "Goal · 10 books" — only when the joiner set a numeric goal. Port of
// nons-library's ChallengeActivityCard goalText (feedGoalFilms/Series/Books).
export function challengeEventGoalText(event: ActivityEvent): string | null {
  if (!event.goal || !event.challenge?.media_type) return null;
  return `Goal · ${event.goal} ${CHALLENGE_GOAL_UNIT[event.challenge.media_type]}`;
}

// Drives the "<Name> liked this" / "<Name> commented on this" banner shown
// atop a post, above its own author row — surfaced when the actor is someone
// the viewer knows (a friend or the viewer themselves) who reacted to that
// (someone else's) post. Port of nons-library's UserReactionPayload.
export interface ReactionPayload {
  type: 'like' | 'comment';
  actorId: number;
  actorName: string;
  actorUsername: string;
  actorAvatar?: string;
}

// Resolves a wire event's reaction against a map of known users (friends plus
// the viewer themselves) into a display-ready ReactionPayload. undefined when
// there's no reaction, or the actor can't be resolved. Port of
// nons-library's activityService.ts toReactionPayload.
export function resolveReactionPayload(
  event: ActivityEvent,
  actors: Map<number, { username: string; name: string; avatar?: string }>
): ReactionPayload | undefined {
  if (!event.reaction) return undefined;
  const actor = actors.get(event.reaction.actor_id);
  if (!actor) return undefined;
  return {
    type: event.reaction.type,
    actorId: event.reaction.actor_id,
    actorName: actor.name || actor.username,
    actorUsername: actor.username,
    actorAvatar: actor.avatar,
  };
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


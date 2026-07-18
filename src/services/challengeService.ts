import { libraryFetch } from '@/lib/api';
import { MediaType } from '@/lib/media';

// Client for nons-library-server's challenge module: community reading/
// watching goals any signed-in user can join, with live per-participant
// progress. Port of nons-library's src/services/challengeService.ts, pared
// down to what the feed's "Reading challenge" widget needs — no create/edit/
// delete (there's no challenge-authoring screen on native), no per-user
// listing (that's the profile page's job on web, not built here).

export type ChallengePeriod = '' | 'yearly' | 'monthly';

/** A challenge's scope condition (genre/person/tag/year/list) — server-
 *  resolved `label` for list/person conditions. Port of nons-library's
 *  types.ts ChallengeCondition. */
export type ChallengeCondition = {
  field: 'genre' | 'person_uuid' | 'tag_id' | 'year' | 'list_id';
  op: 'eq' | 'gte' | 'lte' | 'contains';
  value: string;
  label?: string;
  href?: string;
};

/** A participant preview entry, up to 12 per challenge — powers the avatar
 *  stack. Server-filled on read. */
export type ChallengeParticipantPreview = {
  id: number;
  name: string;
  avatar_url?: string;
};

export type Challenge = {
  id: number;
  uuid: string;
  title: string;
  description: string;
  created_by: number;
  creator_name?: string;
  media_type: '' | MediaType;
  /** What counts toward the goal — 'finished' for the reading challenge. */
  metric: 'finished' | 'added' | 'rated';
  private: boolean;
  official: boolean;
  period: ChallengePeriod;
  target_count: number | null;
  start_date: number;
  end_date: number;
  conditions: ChallengeCondition[];
  created_at: number;
  participants: number;
  participant_preview: ChallengeParticipantPreview[];
  joined: boolean;
  /** Only present when `joined`. */
  progress?: number;
  target?: number;
  completed_at?: number;
};

/** Shape the create/edit form produces — mirrors nons-library's
 *  CreateChallengeInput (camelCase; mapped to the snake_case wire body in
 *  createChallenge/updateChallenge). */
export type CreateChallengeInput = {
  title: string;
  description?: string;
  mediaType: '' | MediaType;
  private: boolean;
  /** null ⇒ "complete everything matching" (no fixed number). */
  targetCount: number | null;
  startDate: number;
  endDate: number;
  conditions: ChallengeCondition[];
};

async function listChallenges(): Promise<Challenge[]> {
  const res = await libraryFetch('/api/challenges');
  if (!res.ok) return [];
  const data = await res.json();
  return (data.challenges ?? []) as Challenge[];
}

/** A single challenge by numeric id OR uuid (the server's `:id` route
 *  resolves both) — powers the detail screen. Returns null when missing.
 *  Port of nons-library's challengeService.getChallenge. */
async function getChallenge(idOrUuid: string | number): Promise<Challenge | null> {
  const res = await libraryFetch(`/api/challenges/${idOrUuid}`);
  if (!res.ok) return null;
  return (await res.json()) as Challenge;
}

// camelCase input → the snake_case body the server expects. Shared by
// create + update (both take the same full-replace shape).
function toChallengeBody(input: CreateChallengeInput) {
  return {
    title: input.title,
    description: input.description ?? '',
    media_type: input.mediaType,
    private: input.private,
    target_count: input.targetCount,
    start_date: input.startDate,
    end_date: input.endDate,
    conditions: input.conditions.map((c) => ({ field: c.field, op: c.op, value: c.value })),
  };
}

/** Creates a challenge (the server auto-joins the creator). Port of
 *  nons-library's challengeService.createChallenge. */
async function createChallenge(input: CreateChallengeInput): Promise<Challenge> {
  const res = await libraryFetch('/api/challenges', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(toChallengeBody(input)),
  });
  if (!res.ok) throw new Error((await challengeError(res)) || 'Failed to create challenge');
  return (await res.json()) as Challenge;
}

/** Full-replace update of a challenge the caller owns. Port of
 *  nons-library's challengeService.updateChallenge. */
async function updateChallenge(id: number, input: CreateChallengeInput): Promise<Challenge> {
  const res = await libraryFetch(`/api/challenges/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(toChallengeBody(input)),
  });
  if (!res.ok) throw new Error((await challengeError(res)) || 'Failed to update challenge');
  return (await res.json()) as Challenge;
}

async function deleteChallenge(id: number): Promise<void> {
  const res = await libraryFetch(`/api/challenges/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete challenge');
}

// Pulls the server's `{ error }`/`{ message }` string out of a failed
// response so the create/edit form can surface e.g. "target count must be
// positive" rather than a generic failure. Best-effort — falls back to null.
async function challengeError(res: Response): Promise<string | null> {
  try {
    const data = await res.json();
    return data?.error ?? data?.message ?? null;
  } catch {
    return null;
  }
}

/** The challenges a user has joined, with progress computed for that user —
 *  powers the profile page's Challenges section. Port of nons-library's
 *  challengeService.listUserChallenges. */
async function listUserChallenges(userId: number): Promise<Challenge[]> {
  const res = await libraryFetch(`/api/users/${userId}/challenges`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.challenges ?? []) as Challenge[];
}

async function joinChallenge(id: number): Promise<Challenge> {
  const res = await libraryFetch(`/api/challenges/${id}/join`, { method: 'POST' });
  if (!res.ok) throw new Error('Failed to join challenge');
  return (await res.json()) as Challenge;
}

async function leaveChallenge(id: number): Promise<void> {
  const res = await libraryFetch(`/api/challenges/${id}/join`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to leave challenge');
}

/** Sets (or joins-and-sets, if not already a participant — the server does
 *  that implicitly) the caller's personal goal for a period challenge, e.g.
 *  "read 20 books this year". Port of nons-library's
 *  challengeService.setChallengeGoal. */
async function setChallengeGoal(id: number, targetCount: number): Promise<Challenge> {
  const res = await libraryFetch(`/api/challenges/${id}/goal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ target_count: targetCount }),
  });
  if (!res.ok) throw new Error('Failed to set challenge goal');
  return (await res.json()) as Challenge;
}

export const challengeService = {
  listChallenges,
  getChallenge,
  listUserChallenges,
  createChallenge,
  updateChallenge,
  deleteChallenge,
  joinChallenge,
  leaveChallenge,
  setChallengeGoal,
};

/** "2026 Reading Challenge" for the official yearly goal, else the challenge's
 *  own title. Port of nons-library's lib/challenge.ts challengeTitle. */
export function challengeTitle(challenge: Challenge): string {
  return challenge.official && challenge.period === 'yearly'
    ? `${challengeYear(challenge)} Reading Challenge`
    : challenge.title;
}

/** Media-type display word ("Book"/"Film"/"Series"). Port of nons-library's
 *  lib/challenge.ts typeWord. */
export function typeWord(type: MediaType): string {
  return type === 'book' ? 'Book' : type === 'series' ? 'Series' : 'Film';
}

/** "60" for a fixed target, or "everything matching" for a null target_count.
 *  Port of nons-library's lib/challenge.ts goalLabel. */
export function goalLabel(challenge: Challenge): string {
  return challenge.target_count != null ? String(challenge.target_count) : 'everything matching';
}

/** True for a per-participant goal challenge (each reader sets their own
 *  number), e.g. the official yearly reading challenge. */
export function isGoalChallenge(challenge: Challenge): boolean {
  return challenge.period !== '';
}

/** A challenge condition → its display text. Port of nons-library's
 *  lib/challenge.ts conditionText, without the `t()` translation layer. */
export function conditionText(cond: ChallengeCondition): string {
  switch (cond.field) {
    case 'list_id':
      return `From: ${cond.label || cond.value}`;
    case 'person_uuid':
      return cond.label || cond.value;
    case 'genre':
      return `Genre: ${cond.label || cond.value}`;
    case 'year':
      if (cond.op === 'gte') return `${cond.value}+`;
      if (cond.op === 'lte') return `To ${cond.value}`;
      return cond.label || cond.value;
    default:
      return cond.label || cond.value;
  }
}

/** The year an official period challenge covers, from its start date. */
export function challengeYear(challenge: Challenge): number {
  return new Date(challenge.start_date * 1000).getUTCFullYear();
}

/** The shared official reading challenge for a given calendar year — matched
 *  on official + yearly period, not on creator (it's system-owned). Mirrors
 *  nons-library's lib/challenge.ts isYearlyReadingGoal. */
export function isYearlyReadingGoal(challenge: Challenge, year: number): boolean {
  return challenge.official && challenge.period === 'yearly' && challengeYear(challenge) === year;
}

import { libraryFetch } from '@/lib/api';
import { MediaType } from '@/lib/media';

// Client for nons-library-server's challenge module: community reading/
// watching goals any signed-in user can join, with live per-participant
// progress. Port of nons-library's src/services/challengeService.ts, pared
// down to what the feed's "Reading challenge" widget needs — no create/edit/
// delete (there's no challenge-authoring screen on native), no per-user
// listing (that's the profile page's job on web, not built here).

export type ChallengePeriod = '' | 'yearly' | 'monthly';

export type Challenge = {
  id: number;
  uuid: string;
  title: string;
  description?: string;
  created_by: number;
  creator_name?: string;
  media_type: '' | MediaType;
  private: boolean;
  official: boolean;
  period: ChallengePeriod;
  target_count: number | null;
  start_date: number;
  end_date: number;
  created_at: number;
  participants: number;
  joined: boolean;
  /** Only present when `joined`. */
  progress?: number;
  target?: number;
  completed_at?: number;
};

async function listChallenges(): Promise<Challenge[]> {
  const res = await libraryFetch('/api/challenges');
  if (!res.ok) return [];
  const data = await res.json();
  return (data.challenges ?? []) as Challenge[];
}

async function joinChallenge(id: number): Promise<Challenge> {
  const res = await libraryFetch(`/api/challenges/${id}/join`, { method: 'POST' });
  if (!res.ok) throw new Error('Failed to join challenge');
  return (await res.json()) as Challenge;
}

export const challengeService = {
  listChallenges,
  joinChallenge,
};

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

import { libraryFetch, nonsFetch } from './api';

// Community ratings & reviews for a catalog item, computed server-side from
// all users' ratings. Mirrors nons-library's reviewService.ts exactly (same
// wire shape, same /api/media/:id/reviews endpoint on nons-library-server) so
// the "Community"/"Friends" sections on the media page read identically to web.

export type ReviewSort = 'newest' | 'oldest' | 'high' | 'low';

export interface CommunityReview {
  userId: number;
  username?: string;
  name?: string;
  avatarUrl?: string;
  /** 1..10, or 0 for a review with no score. */
  value: number;
  review?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ReviewsPage {
  items: CommunityReview[];
  /** Entries matching the current filter, for pagination. */
  total: number;
  /** Mean score over scored ratings, 1..10 (0 when none). */
  average: number;
  /** Number of scored ratings. */
  count: number;
}

interface WireReview {
  user_id: number;
  username?: string;
  name?: string;
  avatar_url?: string;
  value: number;
  review?: string;
  created_at: number;
  updated_at: number;
}

interface WirePage {
  items?: WireReview[];
  total?: number;
  average?: number;
  count?: number;
}

const EMPTY_PAGE: ReviewsPage = { items: [], total: 0, average: 0, count: 0 };

export interface ReviewQuery {
  sort?: ReviewSort;
  withReview?: boolean;
  page?: number;
  perPage?: number;
  /** When set, only return reviews from these user IDs (friends filter). */
  userIds?: number[];
}

// Fetch a page of community reviews + the aggregate score. `mediaId` is the
// numeric catalog id. Never throws — failures resolve to an empty page.
export async function getReviews(mediaId: number | string, q: ReviewQuery = {}): Promise<ReviewsPage> {
  const perPage = q.perPage ?? 10;
  const params = new URLSearchParams({
    sort: q.sort ?? 'newest',
    limit: String(perPage),
    offset: String((q.page ?? 0) * perPage),
  });
  if (q.withReview) params.set('with_review', '1');
  if (q.userIds && q.userIds.length > 0) params.set('user_ids', q.userIds.join(','));
  try {
    const res = await libraryFetch(`/api/media/${mediaId}/reviews?${params}`);
    if (!res.ok) return EMPTY_PAGE;
    const data: WirePage = await res.json();
    return {
      items: (data.items ?? []).map((r) => ({
        userId: r.user_id,
        username: r.username || undefined,
        name: r.name || undefined,
        avatarUrl: r.avatar_url || undefined,
        value: r.value,
        review: r.review || undefined,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
      total: data.total ?? 0,
      average: data.average ?? 0,
      count: data.count ?? 0,
    };
  } catch {
    return EMPTY_PAGE;
  }
}

interface Friendship {
  requester_id: number;
  addressee_id: number;
}

// Friend ids (including the viewer themselves, matching nons-library's
// getFriendUsers which seeds the map with `me` before adding friendships) —
// used to filter getReviews() down to "people you follow" for the Friends
// section. Never throws — falls back to just the viewer's own id.
export async function getFriendIds(myId: number): Promise<number[]> {
  const ids = new Set<number>([myId]);
  try {
    const res = await nonsFetch('/api/friendships/friends?limit=50');
    if (!res.ok) return [...ids];
    const data = await res.json();
    const friendships: Friendship[] = data.friendships ?? [];
    for (const f of friendships) {
      ids.add(f.requester_id === myId ? f.addressee_id : f.requester_id);
    }
  } catch {
    // network error — fall back to just the viewer
  }
  return [...ids];
}

// Matches nons-library's lib/user.ts PALETTE + hash exactly, so a reviewer
// without an avatar gets the same colored-initial fallback on both platforms.
const PALETTE = ['#6768ab', '#c2557a', '#3e8e7e', '#b8843b', '#5b6cc0', '#8a5bc0', '#c05b5b', '#3e8ec0'];

export function colorFor(handle: string): string {
  let h = 0;
  for (let i = 0; i < handle.length; i++) h = (h * 31 + handle.charCodeAt(i)) | 0;
  return PALETTE[Math.abs(h) % PALETTE.length];
}

import { api } from '$lib/api';
import type { MediaType } from '$lib/media';

// A feed event as GET /api/activity/for-you and /api/activity/post/:id return it.
export interface FeedEvent {
  post_id: number;
  post_uuid?: string;
  user_id: number;
  type: string;
  value?: number;
  note?: string;
  progress_pct?: number;
  page?: number;
  total_pages?: number;
  at: number;
  official?: boolean;
  media?: { id: number; uuid?: string; type: MediaType; title: string; author?: string; year?: number; cover_url?: string };
  author?: { username: string; name: string; avatar_url?: string };
  reaction?: unknown;
}

/** Events the app can render: media posts and standalone text posts. */
export const renderable = (e: FeedEvent) => !!(e.media || (e.type === 'post' && e.note));

export interface LikeInfo {
  liked: boolean;
  count: number;
}

/** Likes for a page of posts: two batch requests however many posts. */
export async function loadLikes(postIds: number[]): Promise<Map<number, LikeInfo>> {
  const out = new Map<number, LikeInfo>();
  if (postIds.length === 0) return out;
  const [counts, status] = await Promise.all([
    api.post<{ counts?: Record<string, number> }>('/api/feed/like-counts', { post_ids: postIds }),
    api.post<{ liked?: Record<string, boolean> }>('/api/feed/like-status', { post_ids: postIds }),
  ]);
  for (const id of postIds) {
    out.set(id, {
      liked: Boolean(status.ok && status.body.liked?.[String(id)]),
      count: (counts.ok && counts.body.counts?.[String(id)]) || 0,
    });
  }
  return out;
}

export async function setLike(postId: number, on: boolean): Promise<boolean> {
  const res = on ? await api.put(`/api/feed/posts/${postId}/like`) : await api.del(`/api/feed/posts/${postId}/like`);
  return res.ok;
}

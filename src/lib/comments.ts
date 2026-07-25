import { libraryFetch } from '@/lib/api';

// Comments hang off a stored feed post (one per shared activity event) — see
// ActivityEvent.post_id in lib/activity.ts. Port of nons-library's
// commentService.ts, feed-post half only (no review-comment thread here;
// shelf-native has no media-page review section yet).

export interface CommentAuthor {
  id: number;
  username: string;
  name: string;
  avatar_url?: string;
}

export interface FeedComment {
  id: number;
  parent_id: number | null;
  body: string;
  created_at: number;
  author: CommentAuthor;
}

// All comments (and replies) on a feed post, oldest first.
export async function getComments(postId: number): Promise<FeedComment[]> {
  const res = await libraryFetch(`/api/feed/comments?post_id=${postId}`);
  if (!res.ok) return [];
  return ((await res.json()).items ?? []) as FeedComment[];
}

// Post a comment, or a reply when parentId is given. Returns the saved
// comment with its author resolved.
export async function addComment(postId: number, body: string, parentId?: number): Promise<FeedComment> {
  const res = await libraryFetch('/api/feed/comments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ post_id: postId, parent_id: parentId ?? null, body }),
  });
  if (!res.ok) throw new Error('Failed to post comment');
  return (await res.json()) as FeedComment;
}

// Delete the caller's own comment (and any replies beneath it, server-side).
export async function deleteComment(id: number): Promise<void> {
  await libraryFetch(`/api/feed/comments/${id}`, { method: 'DELETE' });
}

// Batch comment counts for a list of post ids, keyed by post id (as a string).
export async function getCommentCounts(postIds: number[]): Promise<Record<string, number>> {
  if (postIds.length === 0) return {};
  const res = await libraryFetch('/api/feed/comment-counts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ post_ids: postIds }),
  });
  if (!res.ok) return {};
  return ((await res.json()).counts ?? {}) as Record<string, number>;
}

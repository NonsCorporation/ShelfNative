import { libraryFetch } from '@/lib/api';

// Feed-post likes. Port of nons-library's postLikeService.ts, feed-post half
// only. Add/remove are separate idempotent calls (PUT/DELETE), not a single
// toggle endpoint — mirrors the server's like_handler.

export async function getLikeStatus(postId: number): Promise<{ liked: boolean; count: number }> {
  const res = await libraryFetch(`/api/feed/posts/${postId}/like`);
  if (!res.ok) return { liked: false, count: 0 };
  return res.json();
}

export async function addLike(postId: number): Promise<void> {
  await libraryFetch(`/api/feed/posts/${postId}/like`, { method: 'PUT' });
}

export async function removeLike(postId: number): Promise<void> {
  await libraryFetch(`/api/feed/posts/${postId}/like`, { method: 'DELETE' });
}

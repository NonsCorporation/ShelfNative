import { libraryFetch } from '@/lib/api';

// Client for nons-library-server's collection module — private, undescribed
// groupings a user makes of their own shelf. Port of nons-library's
// src/services/collectionService.ts, using libraryFetch's cookie+refresh
// handling instead of web's authedFetch.

export interface Collection {
  id: number;
  name: string;
  /** The containing collection's id, or null for a top-level collection. */
  parent_id: number | null;
  count: number;
  created_at: number;
}

async function listCollections(): Promise<Collection[]> {
  const res = await libraryFetch('/api/collections');
  if (!res.ok) return [];
  const data = await res.json();
  return (data.collections ?? []) as Collection[];
}

// Another user's collections, for the read-only /u/[id]/library view. Served
// by the same collection module (GET /api/users/:userId/collections) and
// gated by their shelf privacy setting — a private library answers 403, which
// degrades here to "no collections" rather than an error, since the shelf
// fetch alongside it reports that case already.
async function listUserCollections(userId: number): Promise<Collection[]> {
  const res = await libraryFetch(`/api/users/${userId}/collections`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.collections ?? []) as Collection[];
}

async function createCollection(name: string, parentId?: number | null): Promise<Collection> {
  const res = await libraryFetch('/api/collections', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, parent_id: parentId ?? null }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Failed to create collection');
  }
  const data = await res.json();
  return data.collection as Collection;
}

// Reparents a collection — nests it under parentId, or moves it to top-level
// when parentId is null. Rejected server-side if it would create a cycle.
async function moveCollection(id: number, parentId: number | null): Promise<void> {
  const res = await libraryFetch(`/api/collections/${id}/parent`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ parent_id: parentId }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Failed to move collection');
  }
}

async function renameCollection(id: number, name: string): Promise<void> {
  const res = await libraryFetch(`/api/collections/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Failed to rename collection');
  }
}

async function deleteCollection(id: number): Promise<void> {
  const res = await libraryFetch(`/api/collections/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete collection');
}

async function getItemCollections(mediaId: number | string): Promise<number[]> {
  const res = await libraryFetch(`/api/shelf/${Number(mediaId)}/collections`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.collection_ids ?? []) as number[];
}

async function setItemCollections(mediaId: number | string, collectionIds: number[]): Promise<void> {
  await libraryFetch(`/api/shelf/${Number(mediaId)}/collections`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ collection_ids: collectionIds }),
  });
}

export const collectionService = {
  listCollections,
  listUserCollections,
  createCollection,
  moveCollection,
  renameCollection,
  deleteCollection,
  getItemCollections,
  setItemCollections,
};

import { libraryFetch } from '@/lib/api';

// Client for nons-library-server's collection module — private, undescribed
// groupings a user makes of their own shelf. Port of nons-library's
// src/services/collectionService.ts, using libraryFetch's cookie+refresh
// handling instead of web's authedFetch.

export interface Collection {
  id: number;
  name: string;
  count: number;
  created_at: number;
}

async function listCollections(): Promise<Collection[]> {
  const res = await libraryFetch('/api/collections');
  if (!res.ok) return [];
  const data = await res.json();
  return (data.collections ?? []) as Collection[];
}

async function createCollection(name: string): Promise<Collection> {
  const res = await libraryFetch('/api/collections', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Failed to create collection');
  }
  const data = await res.json();
  return data.collection as Collection;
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
  createCollection,
  renameCollection,
  deleteCollection,
  getItemCollections,
  setItemCollections,
};

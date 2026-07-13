import { libraryFetch } from '@/lib/api';
import { MediaType } from '@/lib/media';

// Client for nons-library-server's list module: Goodreads-style curated
// lists (title + description, with an optional per-item note) — a separate
// feature from Collections (see collectionService.ts). Port of
// nons-library's src/services/listService.ts, minus discoverLists/
// CuratedListDiscoverEntry (only used by the web Discover rail, out of
// scope here).

export type CuratedList = {
  id: number;
  /** Stable public id — lists are publicly viewable at /list/<uuid>. */
  uuid: string;
  user_id: number;
  title: string;
  description?: string;
  count: number;
  created_at: number;
  updated_at: number;
  /** Owner byline — only populated on a single-list fetch, not the listing. */
  owner_username?: string;
  owner_name?: string;
  owner_avatar_url?: string;
};

/** Slim work shape embedded in a list item — enough for a row + link. */
export type MediaSummary = {
  id: number;
  uuid?: string;
  type: MediaType;
  title: string;
  author?: string;
  director?: string;
  year?: number;
  cover_url?: string;
};

export type CuratedListItem = {
  media_id: number;
  /** Optional per-item note — e.g. why this item belongs on the list. */
  description?: string;
  created_at: number;
  media?: MediaSummary;
};

export type CuratedListDetail = CuratedList & {
  items: CuratedListItem[];
};

async function jsonOrThrow(res: Response): Promise<unknown> {
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch {
      // keep status message
    }
    throw new Error(msg);
  }
  return res.json();
}

async function listLists(): Promise<CuratedList[]> {
  const res = await libraryFetch('/api/lists');
  if (!res.ok) return [];
  const data = await res.json();
  return (data.lists ?? []) as CuratedList[];
}

/** Lists are public reads — idOrUuid may be either the numeric id or the
 *  public uuid, both accepted by the same backend endpoint. */
async function getList(idOrUuid: string): Promise<CuratedListDetail | null> {
  const res = await libraryFetch(`/api/lists/${idOrUuid}`);
  if (!res.ok) return null;
  const data = await res.json();
  return data.list as CuratedListDetail;
}

async function createList(title: string, description?: string): Promise<CuratedList> {
  const data = (await jsonOrThrow(
    await libraryFetch('/api/lists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description }),
    })
  )) as { list: CuratedList };
  return data.list;
}

async function updateList(id: number, title: string, description?: string): Promise<void> {
  await jsonOrThrow(
    await libraryFetch(`/api/lists/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description }),
    })
  );
}

async function deleteList(id: number): Promise<void> {
  const res = await libraryFetch(`/api/lists/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete list');
}

async function getItemLists(mediaId: number | string): Promise<number[]> {
  const res = await libraryFetch(`/api/shelf/${Number(mediaId)}/lists`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.list_ids ?? []) as number[];
}

/** Adds a media item to a list (or updates its note if already present). */
async function addListItem(listId: number, mediaId: number | string, description?: string): Promise<void> {
  await jsonOrThrow(
    await libraryFetch(`/api/lists/${listId}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ media_id: Number(mediaId), description }),
    })
  );
}

async function removeListItem(listId: number, mediaId: number): Promise<void> {
  await jsonOrThrow(await libraryFetch(`/api/lists/${listId}/items/${mediaId}`, { method: 'DELETE' }));
}

export const listService = {
  listLists,
  getList,
  createList,
  updateList,
  deleteList,
  getItemLists,
  addListItem,
  removeListItem,
};

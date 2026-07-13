import { libraryFetch } from '@/lib/api';

// Client for nons-library-server's tag module — mirrors nons-library's
// tagService.ts: a normalized, crowdsourced taxonomy (group -> facet -> tag,
// e.g. pacing/mood/genre/content-warnings) collected from users on the
// "already finished" flow (see FinishSheet) and aggregated server-side once
// enough users agree.

export type TagTaxonomyTag = {
  id: number;
  key: string;
  label: string;
};

export type TagTaxonomyFacet = {
  key: string;
  label: string;
  color: string;
  // Whether this facet's picker allows more than one selection (moods,
  // genres) vs. exactly one (pacing, audience).
  multi: boolean;
  tags: TagTaxonomyTag[];
};

export type TagTaxonomyGroup = {
  key: string;
  label: string;
  facets: TagTaxonomyFacet[];
};

type TaxonomyResponse = { groups?: TagTaxonomyGroup[] };
type MyVotesResponse = { tag_ids?: number[] };

// The taxonomy is static reference data — fetched once and reused for the
// lifetime of the app instead of re-fetching it every time the sheet opens.
let taxonomyCache: Promise<TagTaxonomyGroup[]> | null = null;

/** The full tag tree (groups -> facets -> tags) the finish sheet renders as its picker. */
export async function getTaxonomy(): Promise<TagTaxonomyGroup[]> {
  if (!taxonomyCache) {
    taxonomyCache = libraryFetch('/api/tags/taxonomy')
      .then((res) => (res.ok ? (res.json() as Promise<TaxonomyResponse>) : { groups: [] }))
      .then((data) => data.groups ?? [])
      .catch(() => []);
  }
  return taxonomyCache;
}

/** The signed-in user's own tag picks for a media item, to pre-select the picker. */
export async function getMyVotes(mediaId: number): Promise<number[]> {
  const res = await libraryFetch(`/api/media/${mediaId}/tags/mine`);
  if (!res.ok) return [];
  const data = (await res.json()) as MyVotesResponse;
  return data.tag_ids ?? [];
}

/** Replaces the signed-in user's tag picks for a media item. */
export async function setMyVotes(mediaId: number, tagIds: number[]): Promise<void> {
  await libraryFetch(`/api/media/${mediaId}/tags`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tag_ids: tagIds }),
  });
}

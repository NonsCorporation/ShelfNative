import { libraryFetch } from '@/lib/api';
import type { MediaType } from '@/lib/media';

// Mirrors nons-library's award types (src/types.ts) and awardService.ts —
// read-only subset only, since librarian curation (add/import/remove) is a
// web-only workflow shelf-native doesn't expose.

export type AwardSubject = 'media' | 'person';
export type AwardStatus = 'winner' | 'nominee';

/** One award that touches a page — either the page's own award, or (e.g. a
 *  movie also showing its Best Actor win) a cross-linked award whose true
 *  subject is the other type. The trophy icon is derived from `body_key` in
 *  the frontend (see AwardIcon), not carried in the data. */
export type AppliedAward = {
  id: number;
  year: number;
  status: AwardStatus;
  category_name: string;
  body_name: string;
  body_key: string;
  color: string;
  subject_type: AwardSubject;
  subject_uuid?: string;
  subject_name?: string;
  media_type?: MediaType;
  linked_media_uuid?: string;
  linked_media_title?: string;
  linked_person_uuid?: string;
  linked_person_name?: string;
};

/** A media item's awards. `mediaId` is the numeric id or public uuid. */
export async function getMediaAwards(mediaId: string): Promise<AppliedAward[]> {
  const res = await libraryFetch(`/api/media/${mediaId}/awards`);
  if (!res.ok) return [];
  const data = (await res.json()) as { awards?: AppliedAward[] };
  return data.awards ?? [];
}

/** A person's awards (their own wins/nominations, e.g. Best Actor). */
export async function getPersonAwards(personUuid: string): Promise<AppliedAward[]> {
  const res = await libraryFetch(`/api/people/${personUuid}/awards`);
  if (!res.ok) return [];
  const data = (await res.json()) as { awards?: AppliedAward[] };
  return data.awards ?? [];
}

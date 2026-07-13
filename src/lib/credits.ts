import { libraryFetch } from '@/lib/api';

// Mirrors nons-library's credits types (src/lib/mediaMap.ts) — cast & crew
// for a media item, each person carrying a stable uuid (used to link to
// their /p/<uuid> page on web; shelf-native has no person-profile screen
// yet, so these just render as plain chips here).
export interface CreditPerson {
  uuid: string;
  name: string;
  photo_url?: string;
}

export interface MediaCredits {
  cast: { person: CreditPerson; character?: string }[];
  directors: { person: CreditPerson }[];
  writers: { person: CreditPerson }[];
  authors: { person: CreditPerson }[];
  translators: { person: CreditPerson }[];
}

export async function getMediaCredits(mediaId: string): Promise<MediaCredits | null> {
  const res = await libraryFetch(`/api/media/${mediaId}/credits`);
  if (!res.ok) return null;
  const data = await res.json();
  // The server omits empty role arrays rather than sending `[]`, so default
  // each one — otherwise CastCrewSection's `.length`/`.map` calls on a
  // missing field throw instead of just treating that role as empty.
  return {
    cast: data.cast ?? [],
    directors: data.directors ?? [],
    writers: data.writers ?? [],
    authors: data.authors ?? [],
    translators: data.translators ?? [],
  };
}

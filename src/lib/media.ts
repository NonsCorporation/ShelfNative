export type MediaType = 'book' | 'movie' | 'series';
export type ShelfStatus = 'wishlist' | 'active' | 'done' | 'dnf';

// Same colors as the web client's STATUS_COLOR, so a status reads the same everywhere.
export const STATUS_COLOR: Record<ShelfStatus, string> = {
  wishlist: '#6768ab',
  active: '#f5a623',
  done: '#3ec98a',
  dnf: '#647da3',
};

export const STATUSES: ShelfStatus[] = ['wishlist', 'active', 'done', 'dnf'];

export function statusLabel(status: ShelfStatus, type: MediaType): string {
  const book = type === 'book';
  switch (status) {
    case 'wishlist':
      return book ? 'Want to read' : 'Want to watch';
    case 'active':
      return book ? 'Reading' : 'Watching';
    case 'done':
      return book ? 'Read' : 'Watched';
    case 'dnf':
      return 'Did not finish';
  }
}

export interface Media {
  id: number;
  uuid?: string;
  type: MediaType;
  title: string;
  author?: string;
  director?: string;
  year?: number;
  cover_url?: string;
}

/** A shelf entry may pin a specific edition whose cover/title replace the work's. */
export interface ShelfItem {
  id: number;
  media_id: number;
  status: ShelfStatus;
  created_at: number;
  media: Media;
  edition?: { id: number; title?: string; cover_url?: string };
}

export function creatorLine(m: Media): string {
  const creator = m.type === 'book' ? m.author : m.director;
  return [creator, m.year ? String(m.year) : null].filter(Boolean).join(' · ');
}

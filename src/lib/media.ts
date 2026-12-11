import { t } from './i18n.svelte';

export type MediaType = 'book' | 'movie' | 'series';
export type ShelfStatus = 'wishlist' | 'active' | 'done' | 'dnf';

export const STATUS_ORDER: ShelfStatus[] = ['wishlist', 'active', 'done', 'dnf'];

// The web client's STATUS_COLOR, so a status reads the same everywhere.
export const STATUS_COLOR: Record<ShelfStatus, string> = {
  wishlist: '#6768ab',
  active: '#f5a623',
  done: '#3ec98a',
  dnf: '#647da3',
};

/** Shelf tab names (the web client's SHELF_META keys). */
export function shelfTabLabel(status: ShelfStatus): string {
  switch (status) {
    case 'wishlist':
      return t('shelfWishlist');
    case 'active':
      return t('shelfActive');
    case 'done':
      return t('shelfDone');
    case 'dnf':
      return t('shelfDNF');
  }
}

/** Type-aware label for one item's status (book vs film phrasing). */
export function statusLabel(type: MediaType, status: ShelfStatus): string {
  const book = type === 'book';
  switch (status) {
    case 'wishlist':
      return book ? t('wantToRead') : t('wantToWatch');
    case 'active':
      return book ? t('reading') : t('watching');
    case 'done':
      return book ? t('read') : t('watched');
    case 'dnf':
      return t('didNotFinish');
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
  description?: string;
  genres?: { id: number; name: string; slug: string }[];
  maker_uuid?: string;
  pages?: number;
  duration_min?: number;
}

/** Where a title lives in the app (the server resolves a uuid or a numeric id). */
export const mediaHref = (m: { id: number; uuid?: string }) => `/m/${m.uuid || m.id}`;

/** A shelf entry may pin a specific edition whose cover/title replace the work's. */
export interface ShelfItem {
  id?: number;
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

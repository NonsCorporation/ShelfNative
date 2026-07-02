import type { SymbolViewProps } from 'expo-symbols';

export type MediaType = 'book' | 'movie' | 'series';
export type ShelfStatus = 'wishlist' | 'active' | 'done' | 'dnf';

// Matches nons-library's STATUS_COLOR (src/lib/shelf.ts) so a status reads the
// same color on web and here.
export const STATUS_COLOR: Record<ShelfStatus, string> = {
  wishlist: '#6768ab',
  active: '#f5a623',
  done: '#3ec98a',
  dnf: '#647da3',
};

// nons-library's --color-nonsprimary (globals.css) — used for star ratings
// (StarsSelector.tsx renders filled stars in this color).
export const NONS_PRIMARY = '#6768ab';

// Same per-platform symbol name per media type (book/movie/series), used for
// the corner badge on each cover. Android/web names verified against the
// installed expo-symbols Material catalog; iOS uses the standard SF Symbols.
export const TYPE_SYMBOL: Record<MediaType, SymbolViewProps['name']> = {
  book: { ios: 'book.closed', android: 'menu_book', web: 'menu_book' },
  movie: { ios: 'film', android: 'movie', web: 'movie' },
  series: { ios: 'tv', android: 'tv', web: 'tv' },
};

// Mirrors nons-library's status labels (src/lib/shelf.ts statusLabel), split
// by media type since "reading" only makes sense for books — movies/series
// get "watching" instead.
export function statusLabel(status: ShelfStatus, type: MediaType): string {
  const isBook = type === 'book';
  switch (status) {
    case 'wishlist':
      return isBook ? 'Want to read' : 'Want to watch';
    case 'active':
      return isBook ? 'Reading' : 'Watching';
    case 'done':
      return isBook ? 'Read' : 'Watched';
    case 'dnf':
      return 'Did not finish';
  }
}

// Books credit an author, movies/series a director — nons-library's Media
// model carries both fields but only one is ever populated per type.
export function creatorLine(media: { type: MediaType; author?: string; director?: string; year?: number }): string | null {
  const creator = media.type === 'book' ? media.author : media.director;
  const parts = [creator, media.year ? String(media.year) : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

// Mirrors nons-library's ShelfStatusBar.tsx local statusOptions labels — a
// slightly different, more "actionable" wording ("Already read") than the
// compact statusLabel() above ("Read"). Used by the media detail page's
// status pill/sheet and the activity card's "your shelf" quick-glance button.
export function shelfOptionLabel(status: ShelfStatus, isBook: boolean): string {
  switch (status) {
    case 'wishlist':
      return isBook ? 'Want to read' : 'Want to watch';
    case 'active':
      return isBook ? 'Reading' : 'Watching';
    case 'done':
      return isBook ? 'Already read' : 'Already watched';
    case 'dnf':
      return 'Did not finish';
  }
}

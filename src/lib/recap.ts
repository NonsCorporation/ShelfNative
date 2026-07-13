// Port of nons-library's src/lib/recap.ts: turn a set of finished items into
// period statistics for the statistics dashboard and the shareable "story"
// cards. Pure functions over LibraryItem[] — no network. Unlike the web
// version (which parses ISO date strings), finishedAt here is already a unix
// second, matching nons-library-server's shelf response.
import type { MediaType } from './media';

/** Inclusive-start, exclusive-end window in unix seconds. */
export type Period = { from: number; to: number };

export interface RecapMediaItem {
  id: number;
  type: MediaType;
  title: string;
  author?: string;
  coverUrl?: string;
  makerUuid?: string;
  rating?: number;
  review?: string;
  pages?: number;
  finishedAt?: number;
}

export type AuthorCount = {
  name: string;
  count: number;
  makerUuid?: string;
};

export type Recap = {
  from: number;
  to: number;
  /** Items finished within the period, sorted by finish date ascending. */
  items: RecapMediaItem[];
  counts: { total: number; books: number; movies: number; series: number };
  pages: number;
  minutes: number;
  avgRating: number;
  ratedCount: number;
  /** Rating histogram, indexed 1..10 (index 0 unused). */
  ratingCounts: number[];
  reviewCount: number;
  /** Highest-rated finished items, best first (max 5). */
  topRated: RecapMediaItem[];
  /** Most-read authors within the period, most first (books only, or all if no books). */
  authors: AuthorCount[];
};

// Rough time estimate: ~1.5 min per book page (~40 pages/hour); films/series
// use a genre-agnostic average since we don't have runtime data here.
function estMinutes(i: RecapMediaItem): number {
  if (i.type === 'book') return Math.round((i.pages || 0) * 1.5);
  return i.type === 'series' ? 45 : 115;
}

/** Finished items within [p.from, p.to), sorted by finish date ascending. */
export function finishedIn(all: RecapMediaItem[], p: Period): RecapMediaItem[] {
  return all
    .filter((i) => typeof i.finishedAt === 'number' && i.finishedAt >= p.from && i.finishedAt < p.to)
    .sort((a, b) => a.finishedAt! - b.finishedAt!);
}

export function buildRecap(all: RecapMediaItem[], p: Period): Recap {
  const items = finishedIn(all, p);
  const of = (type: MediaType) => items.filter((i) => i.type === type);

  const rated = items.filter((i) => typeof i.rating === 'number' && i.rating! > 0);
  const ratingCounts = Array(11).fill(0) as number[];
  rated.forEach((i) => ratingCounts[i.rating!]++);

  // Most-read authors: books first (what "most read author" conventionally
  // means); fall back to every finished item's byline if the period has no books.
  const authorPool = of('book').length ? of('book') : items;
  const authorMap = new Map<string, AuthorCount>();
  for (const i of authorPool) {
    const name = (i.author || '').trim();
    if (!name) continue;
    const a = authorMap.get(name) || { name, count: 0, makerUuid: i.makerUuid };
    a.count++;
    if (!a.makerUuid && i.makerUuid) a.makerUuid = i.makerUuid;
    authorMap.set(name, a);
  }
  const authors = [...authorMap.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const books = of('book');

  return {
    from: p.from,
    to: p.to,
    items,
    counts: { total: items.length, books: books.length, movies: of('movie').length, series: of('series').length },
    pages: books.reduce((s, i) => s + (i.pages || 0), 0),
    minutes: items.reduce((s, i) => s + estMinutes(i), 0),
    avgRating: rated.length ? rated.reduce((s, i) => s + (i.rating || 0), 0) / rated.length / 2 : 0,
    ratedCount: rated.length,
    ratingCounts,
    reviewCount: items.filter((i) => i.review && i.review.trim()).length,
    topRated: [...rated].sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 5),
    authors,
  };
}

/** "3,120" -> grouped thousands. */
export function fmtInt(n: number): string {
  return n.toLocaleString('en-US');
}

/** Minutes -> "42h" or "1d 6h" for compact display. */
export function fmtDuration(min: number): string {
  const h = Math.round(min / 60);
  if (h < 48) return `${h}h`;
  const d = Math.floor(h / 24);
  return `${d}d ${h % 24}h`;
}

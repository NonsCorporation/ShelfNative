import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecapStories } from '@/components/recap-stories';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import { CreditPerson, getMediaCredits } from '@/lib/credits';
import { MediaType, NONS_PRIMARY, TYPE_SYMBOL } from '@/lib/media';
import { buildRecap, fmtDuration, fmtInt, Period, RecapMediaItem } from '@/lib/recap';

const CHEVRON_LEFT_ICON = { ios: 'chevron.left' as const, android: 'chevron_left' as const, web: 'chevron_left' as const };
const CHEVRON_RIGHT_ICON = { ios: 'chevron.right' as const, android: 'chevron_right' as const, web: 'chevron_right' as const };
const CHECK_ICON = { ios: 'checkmark.circle' as const, android: 'check_circle' as const, web: 'check_circle' as const };
const BOOK_ICON = { ios: 'book.closed' as const, android: 'menu_book' as const, web: 'menu_book' as const };
const FILM_ICON = { ios: 'film' as const, android: 'movie' as const, web: 'movie' as const };
const TV_ICON = { ios: 'tv' as const, android: 'tv' as const, web: 'tv' as const };
const STAR_ICON = { ios: 'star.fill' as const, android: 'star_rate' as const, web: 'star_rate' as const };
const LIBRARY_ICON = { ios: 'books.vertical' as const, android: 'auto_stories' as const, web: 'auto_stories' as const };
const HEART_ICON = { ios: 'heart.fill' as const, android: 'favorite' as const, web: 'favorite' as const };
const CHAT_ICON = { ios: 'bubble.left' as const, android: 'chat_bubble_outline' as const, web: 'chat_bubble_outline' as const };
const TIME_ICON = { ios: 'clock' as const, android: 'schedule' as const, web: 'schedule' as const };
const SPARKLES_ICON = { ios: 'sparkles' as const, android: 'auto_awesome' as const, web: 'auto_awesome' as const };
const PERSON_ICON = { ios: 'person' as const, android: 'person' as const, web: 'person' as const };
const PEOPLE_ICON = { ios: 'person.2' as const, android: 'people_outline' as const, web: 'people_outline' as const };

// Per-type accent, matching nons-library's Statistics.tsx (book amber, film
// indigo, series teal) — deliberately not the shelf-status STATUS_COLOR palette.
const TYPE_COLOR: Record<MediaType, string> = { book: '#e0a458', movie: '#7c8cff', series: '#4fd1c5' };

type ShelfStatus = 'wishlist' | 'active' | 'done' | 'dnf';
type Axis = 'all' | MediaType;
// Recap period selection: single month, span of months, whole year, or any range.
type PMode = 'month' | 'months' | 'year' | 'custom';
type YM = { y: number; m: number };

interface Media {
  id: number;
  type: MediaType;
  title: string;
  author?: string;
  director?: string;
  year?: number;
  cover_url?: string;
  pages?: number;
  maker_uuid?: string;
}

interface Edition {
  cover_url?: string;
  title?: string;
  pages?: number;
}

interface ShelfEntry {
  id: number;
  media_id: number;
  status: ShelfStatus;
  media?: Media;
  edition?: Edition;
  finished_at?: number;
}

interface RatingEntry {
  media_id: number;
  value: number;
  review?: string;
}

interface CalEvent {
  type: string;
  at: number;
  media?: { type: MediaType };
}

// Mirrors nons-library's MediaItem shape closely enough to feed both the
// summary stats and buildRecap() from lib/recap.ts.
interface LibraryItem extends RecapMediaItem {
  status: ShelfStatus;
  favorite: boolean;
}

// A smooth red -> green hue for a 1..10 rating, matching nons-library's starColor.
function starColor(r: number): string {
  return `hsl(${Math.round(((r - 1) / 9) * 120)}, 62%, 52%)`;
}

// Port of nons-library's src/screens/Statistics.tsx, trimmed to the core
// numbers/charts (summary cards, finished-by-month, ratings donut, averages +
// shelf composition). The "Recap" period picker + story-card generator is a
// separate, much larger feature (canvas image export) and isn't ported here.
// Lives in the tab bar as its own tab (nons-library's bottom nav has one too),
// so unlike the other pushed screens this has no back button.
export default function StatisticsScreen() {
  const theme = useTheme();
  const { user } = useAuth();
  const userName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username;

  const [shelf, setShelf] = useState<ShelfEntry[] | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<number>>(new Set());
  const [ratings, setRatings] = useState<Map<number, RatingEntry>>(new Map());
  const [events, setEvents] = useState<CalEvent[]>([]);

  const [year, setYear] = useState(new Date().getFullYear());
  const [axis, setAxis] = useState<Axis>('all');
  const [ratingTypes, setRatingTypes] = useState<Set<MediaType>>(new Set(['book', 'movie', 'series']));

  // Recap period: a single month, a span of months, a whole year, or any
  // custom date range. Each resolves to a [from, to) unix window.
  const now0 = new Date();
  const [pmode, setPmode] = useState<PMode>('month');
  const [pMonth, setPMonth] = useState<YM>({ y: now0.getFullYear(), m: now0.getMonth() });
  const [pFrom, setPFrom] = useState<YM>({ y: now0.getFullYear(), m: 0 });
  const [pTo, setPTo] = useState<YM>({ y: now0.getFullYear(), m: now0.getMonth() });
  const [pYear, setPYear] = useState(now0.getFullYear());
  const [cFrom, setCFrom] = useState(() => new Date(now0.getFullYear(), 0, 1).toISOString().slice(0, 10));
  const [cTo, setCTo] = useState(() => now0.toISOString().slice(0, 10));
  const [recapOpen, setRecapOpen] = useState(false);
  const [recapType, setRecapType] = useState<Axis>('all');
  const [topAuthorPhoto, setTopAuthorPhoto] = useState<string | undefined>(undefined);
  // Cast of each finished film/series, fetched lazily from /credits and cached
  // by media id so paging through periods only fetches titles not seen yet.
  const [castByMedia, setCastByMedia] = useState<Record<number, CreditPerson[]>>({});

  useEffect(() => {
    (async () => {
      const now = new Date();
      const from = Math.floor(new Date(now.getFullYear() - 5, 0, 1).getTime() / 1000);
      const to = Math.floor(new Date(now.getFullYear() + 1, 0, 1).getTime() / 1000);
      const [shelfRes, favRes, ratRes, calRes] = await Promise.all([
        libraryFetch('/api/shelf'),
        libraryFetch('/api/favorites'),
        libraryFetch('/api/ratings'),
        libraryFetch(`/api/calendar?from=${from}&to=${to}`),
      ]);
      // Parsed up front so the commit below is one synchronous transition —
      // an `await` inside startTransition drops everything after it back to
      // default (blocking) priority.
      const shelfItems = shelfRes.ok ? ((await shelfRes.json()).items ?? []) : null;
      const favItems: { media_id: number }[] | null = favRes.ok ? ((await favRes.json()).items ?? []) : null;
      const ratItems: RatingEntry[] | null = ratRes.ok ? ((await ratRes.json()).items ?? []) : null;
      const calEvents = calRes.ok ? ((await calRes.json()).events ?? []) : null;

      // Setting `shelf` kicks off this screen's chart aggregations (the
      // useMemos below), which is a long synchronous render. As a transition
      // React can interrupt it to service a tab press, instead of leaving the
      // tab bar unresponsive until the stats finish computing.
      startTransition(() => {
        if (shelfItems) setShelf(shelfItems);
        if (favItems) setFavoriteIds(new Set(favItems.map((i) => i.media_id)));
        if (ratItems) setRatings(new Map(ratItems.map((r) => [r.media_id, r])));
        if (calEvents) setEvents(calEvents);
      });
    })();
  }, []);

  const items: LibraryItem[] = useMemo(() => {
    if (!shelf) return [];
    return shelf
      .filter((e): e is ShelfEntry & { media: Media } => !!e.media)
      .map((e) => ({
        id: e.media_id,
        type: e.media.type,
        title: e.edition?.title || e.media.title,
        author: e.media.type === 'book' ? e.media.author : e.media.director,
        coverUrl: e.edition?.cover_url || e.media.cover_url,
        makerUuid: e.media.maker_uuid,
        status: e.status,
        favorite: favoriteIds.has(e.media_id),
        rating: ratings.get(e.media_id)?.value,
        review: ratings.get(e.media_id)?.review,
        pages: e.edition?.pages || e.media.pages,
        finishedAt: e.finished_at || undefined,
      }));
  }, [shelf, favoriteIds, ratings]);

  const totals = useMemo(() => {
    const rated = items.filter((i) => typeof i.rating === 'number' && i.rating > 0);
    const done = (type?: MediaType) => items.filter((i) => i.status === 'done' && (!type || i.type === type)).length;
    return {
      finished: done(),
      books: done('book'),
      films: done('movie'),
      series: done('series'),
      reading: items.filter((i) => i.status === 'active').length,
      wishlist: items.filter((i) => i.status === 'wishlist').length,
      favorites: items.filter((i) => i.favorite).length,
      reviews: items.filter((i) => i.review && i.review.trim()).length,
      ratedCount: rated.length,
      total: items.length,
      avg: rated.length ? rated.reduce((s, i) => s + (i.rating || 0), 0) / rated.length / 2 : 0,
      pages: items.filter((i) => i.type === 'book' && i.status === 'done').reduce((s, i) => s + (i.pages || 0), 0),
    };
  }, [items]);

  const ratingStats = useMemo(() => {
    const sel = items.filter((i) => ratingTypes.has(i.type) && typeof i.rating === 'number' && i.rating! > 0);
    const counts = Array(11).fill(0) as number[];
    sel.forEach((i) => counts[i.rating!]++);
    const avg = sel.length ? sel.reduce((s, i) => s + (i.rating || 0), 0) / sel.length / 2 : 0;
    return { counts, ratedCount: sel.length, avg };
  }, [items, ratingTypes]);

  const toggleRatingType = (k: MediaType) =>
    setRatingTypes((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  // Bounds (in calendar years) for the month/year pickers, from items that
  // have ever been finished, plus the current year.
  const yearsRange = useMemo(() => {
    const ys = items.map((i) => (i.finishedAt ? new Date(i.finishedAt * 1000).getFullYear() : NaN)).filter((y) => !Number.isNaN(y));
    const cur = new Date().getFullYear();
    return { min: ys.length ? Math.min(...ys, cur) : cur - 5, max: cur };
  }, [items]);

  // Resolve the selected recap period to a { from, to (unix seconds), label } window.
  const period: Period & { label: string } = useMemo(() => {
    const startOf = (y: number, m: number) => Math.floor(new Date(y, m, 1).getTime() / 1000);
    const mLabel = (y: number, m: number, opts: Intl.DateTimeFormatOptions) => new Date(y, m, 1).toLocaleString('en-US', opts);
    if (pmode === 'months') {
      let [a, b] = [pFrom, pTo];
      if (a.y * 12 + a.m > b.y * 12 + b.m) [a, b] = [b, a];
      return {
        from: startOf(a.y, a.m),
        to: startOf(b.y, b.m + 1),
        label: `${mLabel(a.y, a.m, { month: 'short', year: 'numeric' })} – ${mLabel(b.y, b.m, { month: 'short', year: 'numeric' })}`,
      };
    }
    if (pmode === 'year') return { from: startOf(pYear, 0), to: startOf(pYear + 1, 0), label: String(pYear) };
    if (pmode === 'custom') {
      const fromD = new Date(cFrom + 'T00:00:00');
      const toD = new Date(cTo + 'T00:00:00');
      const df: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
      return {
        from: Math.floor(fromD.getTime() / 1000),
        to: Math.floor(toD.getTime() / 1000) + 86400,
        label: `${fromD.toLocaleDateString('en-US', df)} – ${toD.toLocaleDateString('en-US', df)}`,
      };
    }
    return { from: startOf(pMonth.y, pMonth.m), to: startOf(pMonth.y, pMonth.m + 1), label: mLabel(pMonth.y, pMonth.m, { month: 'long', year: 'numeric' }) };
  }, [pmode, pMonth, pFrom, pTo, pYear, cFrom, cTo]);

  const recapItems = useMemo(() => (recapType === 'all' ? items : items.filter((i) => i.type === recapType)), [items, recapType]);
  const recap = useMemo(() => buildRecap(recapItems, period), [recapItems, period]);

  const typeName = (a: Axis) => (a === 'book' ? 'Books' : a === 'movie' ? 'Movies' : a === 'series' ? 'Series' : 'All');
  const recapLabel = recapType === 'all' ? period.label : `${period.label} · ${typeName(recapType)}`;

  // Cast of each finished film/series, fetched lazily from /credits and cached
  // by media id so paging through periods only fetches titles not seen yet.
  // Port of nons-library Statistics.tsx's credits effect (minus the
  // denormalized item.actors instant-fallback, which the shelf response here
  // doesn't carry — avatars/names stream in once credits load).
  const castInflight = useRef<Set<number>>(new Set());
  useEffect(() => {
    const ids = recap.items
      .filter((i) => i.type !== 'book')
      .map((i) => i.id)
      .filter((id) => castByMedia[id] === undefined && !castInflight.current.has(id));
    if (ids.length === 0) return;
    let cancelled = false;
    ids.forEach((id) => castInflight.current.add(id));
    (async () => {
      const CONCURRENCY = 6;
      for (let k = 0; k < ids.length && !cancelled; k += CONCURRENCY) {
        const batch = ids.slice(k, k + CONCURRENCY);
        const results = await Promise.all(
          batch.map(async (id): Promise<[number, CreditPerson[]]> => {
            try {
              const credits = await getMediaCredits(String(id));
              return [id, credits ? credits.cast.map((c) => c.person) : []];
            } catch {
              return [id, []];
            } finally {
              castInflight.current.delete(id);
            }
          })
        );
        if (!cancelled) setCastByMedia((prev) => ({ ...prev, ...Object.fromEntries(results) }));
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recap.items]);

  // Most-watched actors across the period's finished films & series: one tally
  // per title an actor appears in, keyed by person uuid (carrying their photo).
  // Port of nons-library Statistics.tsx's topActors.
  const topActors = useMemo(() => {
    type Actor = { uuid: string; name: string; photo?: string; count: number; works: RecapMediaItem[] };
    const map = new Map<string, Actor>();
    for (const i of recap.items) {
      if (i.type === 'book') continue;
      const people = castByMedia[i.id];
      if (!people) continue;
      for (const p of people) {
        const a = map.get(p.uuid) || { uuid: p.uuid, name: p.name, photo: p.photo_url, count: 0, works: [] };
        a.count++;
        a.works.push(i);
        if (!a.photo && p.photo_url) a.photo = p.photo_url;
        map.set(p.uuid, a);
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [recap.items, castByMedia]);

  // Covers of what was finished, tiled to fill a 12-tile backdrop grid for the
  // hero band (Wrapped/Year-in-Review style) — repeats if fewer than 12 so a
  // light month still reads as a full mosaic.
  const coverTiles = useMemo(() => {
    const urls = recap.items.map((i) => i.coverUrl).filter((u): u is string => !!u);
    if (urls.length === 0) return [];
    return Array.from({ length: 12 }, (_, i) => urls[i % urls.length]);
  }, [recap.items]);

  // A tiny peek of 3 covers on the export button, so it reads as "here's what
  // you'll get" rather than a bare label.
  const exportPreview = useMemo(
    () => recap.items.map((i) => i.coverUrl).filter((u): u is string => !!u).slice(0, 3),
    [recap.items]
  );

  // "What you finished" grouped by month when the period spans more than one
  // calendar month (year / custom range) — a single-month recap stays flat, a
  // longer one reads like a reading log. Port of web's finishedGroups.
  const finishedGroups = useMemo(() => {
    const groups: { key: string; label: string; items: RecapMediaItem[] }[] = [];
    for (const i of recap.items) {
      const d = i.finishedAt ? new Date(i.finishedAt * 1000) : null;
      const key = d ? `${d.getFullYear()}-${d.getMonth()}` : 'unknown';
      let group = groups.find((g) => g.key === key);
      if (!group) {
        group = { key, label: d ? d.toLocaleString('en-US', { month: 'long', year: 'numeric' }) : '', items: [] };
        groups.push(group);
      }
      group.items.push(i);
    }
    return groups;
  }, [recap.items]);

  // Fetch the top author's photo whenever the recap's leading author changes.
  const topAuthorUuid = recap.authors[0]?.makerUuid;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTopAuthorPhoto(undefined);
    if (!topAuthorUuid) return;
    let cancelled = false;
    libraryFetch(`/api/people/${topAuthorUuid}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled) setTopAuthorPhoto(d?.person?.photo_url || undefined);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [topAuthorUuid]);

  const monthYearLabel = (v: YM) => new Date(v.y, v.m, 1).toLocaleString('en-US', { month: 'short', year: 'numeric' });

  const finished = useMemo(() => events.filter((e) => e.type === 'finished' && e.media), [events]);

  const monthly = useMemo(() => {
    const books = Array(12).fill(0) as number[];
    const films = Array(12).fill(0) as number[];
    const series = Array(12).fill(0) as number[];
    finished.forEach((e) => {
      const d = new Date(e.at * 1000);
      if (d.getFullYear() !== year) return;
      const m = d.getMonth();
      if (e.media!.type === 'book') books[m]++;
      else if (e.media!.type === 'series') series[m]++;
      else films[m]++;
    });
    return { books, films, series };
  }, [finished, year]);

  const plotted = useMemo(() => {
    if (axis === 'book') return monthly.books;
    if (axis === 'movie') return monthly.films;
    if (axis === 'series') return monthly.series;
    return monthly.books.map((b, i) => b + monthly.films[i] + monthly.series[i]);
  }, [axis, monthly]);

  const yearFinished = plotted.reduce((s, v) => s + v, 0);

  const { minYear, maxYear, perYearAvg } = useMemo(() => {
    const years = finished.map((e) => new Date(e.at * 1000).getFullYear());
    const cur = new Date().getFullYear();
    const min = years.length ? Math.min(...years, cur) : cur;
    const span = Math.max(1, cur - min + 1);
    return { minYear: min, maxYear: cur, perYearAvg: finished.length / span };
  }, [finished]);

  const monthLabel = (m: number) => new Date(2020, m, 1).toLocaleString('en-US', { month: 'short' });
  const axisColor = axis === 'all' ? NONS_PRIMARY : TYPE_COLOR[axis];

  const cards = [
    { icon: CHECK_ICON, label: 'Finished', value: totals.finished, color: theme.text },
    { icon: BOOK_ICON, label: 'Books', value: totals.books, color: TYPE_COLOR.book },
    { icon: FILM_ICON, label: 'Movies', value: totals.films, color: TYPE_COLOR.movie },
    { icon: TV_ICON, label: 'Series', value: totals.series, color: TYPE_COLOR.series },
    { icon: STAR_ICON, label: 'Avg rating', value: totals.avg ? totals.avg.toFixed(2) : '—', color: '#f5a623' },
    { icon: LIBRARY_ICON, label: 'Pages', value: totals.pages.toLocaleString('en-US'), color: theme.text },
    { icon: HEART_ICON, label: 'Favorites', value: totals.favorites, color: '#c2557a' },
    { icon: CHAT_ICON, label: 'Reviews', value: totals.reviews, color: theme.text },
  ];

  const axisOptions: { key: Axis; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'book', label: 'Books' },
    { key: 'movie', label: 'Movies' },
    { key: 'series', label: 'Series' },
  ];

  const ratingTypeOptions: { key: MediaType; label: string; icon: SymbolViewProps['name'] }[] = [
    { key: 'book', label: 'Books', icon: BOOK_ICON },
    { key: 'movie', label: 'Movies', icon: FILM_ICON },
    { key: 'series', label: 'Series', icon: TV_ICON },
  ];

  const modeTabs: { key: PMode; label: string }[] = [
    { key: 'month', label: 'Month' },
    { key: 'months', label: 'Months' },
    { key: 'year', label: 'Year' },
    { key: 'custom', label: 'Custom' },
  ];

  // Secondary recap numbers, shown as compact chips beside the hero count.
  // Per-type counts only when all types are in scope; pages only when books
  // are. Port of web's recapChips.
  const recapChips: { icon: SymbolViewProps['name']; value: string | number; label: string; color: string }[] = [
    ...(recapType === 'all'
      ? [
          { icon: BOOK_ICON, value: recap.counts.books, label: 'Books', color: TYPE_COLOR.book },
          { icon: FILM_ICON, value: recap.counts.movies, label: 'Movies', color: TYPE_COLOR.movie },
          { icon: TV_ICON, value: recap.counts.series, label: 'Series', color: TYPE_COLOR.series },
        ]
      : []),
    ...(recapType === 'all' || recapType === 'book'
      ? [{ icon: LIBRARY_ICON, value: fmtInt(recap.pages), label: 'Pages', color: '#c2557a' }]
      : []),
    ...(recap.minutes
      ? [{ icon: TIME_ICON, value: fmtDuration(recap.minutes), label: 'Time spent', color: '#4fd1c5' }]
      : []),
  ].filter((c) => c.value !== 0);

  const loading = shelf === null;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.titleRow}>
          <ThemedText type="subtitle" style={styles.title}>
            Statistics
          </ThemedText>
        </View>

        {loading ? (
          <View style={styles.centered}>
            <ThemedText themeColor="textSecondary">Loading…</ThemedText>
          </View>
        ) : (
          <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: BottomTabInset + Spacing.three }]}>
            {/* Recap — pick any period, see a breakdown, generate story cards */}
            <ThemedView type="backgroundElement" style={styles.section}>
              <View style={styles.recapHeaderRow}>
                <View>
                  <ThemedText type="smallBold">Recap</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {recapLabel}
                  </ThemedText>
                </View>
                <Pressable
                  onPress={() => setRecapOpen(true)}
                  disabled={recap.counts.total === 0}
                  style={[styles.recapCreateButton, recap.counts.total === 0 && { opacity: 0.4 }]}>
                  {exportPreview.length > 0 ? (
                    <View style={styles.exportPreview}>
                      {exportPreview.map((src, i) => (
                        <Image
                          key={i}
                          source={{ uri: src }}
                          style={[
                            styles.exportPreviewCover,
                            {
                              marginLeft: i === 0 ? 0 : -8,
                              transform: [{ rotate: `${(i - (exportPreview.length - 1) / 2) * 8}deg` }],
                              zIndex: i,
                            },
                          ]}
                          contentFit="cover"
                        />
                      ))}
                    </View>
                  ) : (
                    <SymbolView name={SPARKLES_ICON} tintColor="#ffffff" size={14} />
                  )}
                  <Text style={styles.recapCreateButtonText}>Create story cards</Text>
                </Pressable>
              </View>

              <View style={[styles.segmentGroup, { backgroundColor: theme.backgroundSelected }]}>
                {modeTabs.map((o) => (
                  <Pressable
                    key={o.key}
                    onPress={() => setPmode(o.key)}
                    style={[styles.segmentButton, { flex: 1, alignItems: 'center' }, pmode === o.key && { backgroundColor: theme.backgroundElement }]}>
                    <ThemedText type="small" style={{ fontWeight: pmode === o.key ? '700' : '500' }}>
                      {o.label}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>

              <View style={styles.controlsRow}>
                {pmode === 'month' && (
                  <MonthStepper
                    value={pMonth}
                    onChange={setPMonth}
                    label={monthYearLabel(pMonth)}
                    borderColor={theme.backgroundSelected}
                    iconColor={theme.textSecondary}
                    textColor={theme.text}
                  />
                )}
                {pmode === 'months' && (
                  <>
                    <MonthStepper value={pFrom} onChange={setPFrom} label={monthYearLabel(pFrom)} borderColor={theme.backgroundSelected} iconColor={theme.textSecondary} textColor={theme.text} />
                    <ThemedText themeColor="textSecondary">–</ThemedText>
                    <MonthStepper value={pTo} onChange={setPTo} label={monthYearLabel(pTo)} borderColor={theme.backgroundSelected} iconColor={theme.textSecondary} textColor={theme.text} />
                  </>
                )}
                {pmode === 'year' && (
                  <View style={[styles.yearNav, { borderColor: theme.backgroundSelected }]}>
                    <Pressable onPress={() => setPYear((y) => Math.max(yearsRange.min, y - 1))} disabled={pYear <= yearsRange.min} hitSlop={8}>
                      <SymbolView name={CHEVRON_LEFT_ICON} tintColor={pYear <= yearsRange.min ? theme.backgroundSelected : theme.textSecondary} size={16} />
                    </Pressable>
                    <ThemedText type="smallBold" style={styles.yearText}>
                      {pYear}
                    </ThemedText>
                    <Pressable onPress={() => setPYear((y) => Math.min(yearsRange.max, y + 1))} disabled={pYear >= yearsRange.max} hitSlop={8}>
                      <SymbolView name={CHEVRON_RIGHT_ICON} tintColor={pYear >= yearsRange.max ? theme.backgroundSelected : theme.textSecondary} size={16} />
                    </Pressable>
                  </View>
                )}
                {pmode === 'custom' && (
                  <>
                    <TextInput
                      value={cFrom}
                      onChangeText={setCFrom}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={theme.textSecondary}
                      style={[styles.dateInput, { borderColor: theme.backgroundSelected, color: theme.text }]}
                    />
                    <ThemedText themeColor="textSecondary">–</ThemedText>
                    <TextInput
                      value={cTo}
                      onChangeText={setCTo}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={theme.textSecondary}
                      style={[styles.dateInput, { borderColor: theme.backgroundSelected, color: theme.text }]}
                    />
                  </>
                )}

                <View style={[styles.segmentGroup, { backgroundColor: theme.backgroundSelected, marginLeft: 'auto' }]}>
                  {axisOptions.map((o) => (
                    <Pressable
                      key={o.key}
                      onPress={() => setRecapType(o.key)}
                      style={[
                        styles.segmentButton,
                        recapType === o.key && (o.key === 'all' ? { backgroundColor: theme.backgroundElement } : { backgroundColor: TYPE_COLOR[o.key as MediaType] }),
                      ]}>
                      <Text style={{ fontSize: 12, fontWeight: recapType === o.key ? '700' : '500', color: recapType === o.key && o.key !== 'all' ? '#ffffff' : theme.text }}>
                        {o.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {/* Hero band — Wrapped/Year-in-Review style: a mosaic of the
                  period's own covers behind the headline count, always dark so
                  it reads the same regardless of the app's theme. */}
              <View style={styles.hero}>
                {coverTiles.length > 0 && (
                  <View style={styles.heroMosaic}>
                    {coverTiles.map((src, i) => (
                      <Image key={i} source={{ uri: src }} style={styles.heroTile} contentFit="cover" />
                    ))}
                  </View>
                )}
                <View style={styles.heroScrim} />
                <View style={styles.heroContent}>
                  {recap.counts.total === 0 ? (
                    <Text style={styles.heroEmpty}>Nothing finished in this period.</Text>
                  ) : (
                    <>
                      <View style={styles.heroCountRow}>
                        <Text style={styles.heroCount}>{recap.counts.total}</Text>
                        <Text style={styles.heroCountLabel}>Finished</Text>
                      </View>
                      {recapChips.length > 0 && (
                        <View style={styles.heroChips}>
                          {recapChips.map((c) => (
                            <View key={c.label} style={styles.heroChip}>
                              <SymbolView name={c.icon} tintColor={c.color} size={13} />
                              <Text style={styles.heroChipValue}>{c.value}</Text>
                              <Text style={styles.heroChipLabel}>{c.label}</Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </>
                  )}
                </View>
              </View>

              {recap.counts.total > 0 && (
                <View style={{ gap: Spacing.four }}>
                  {/* Most-read author */}
                  {recap.authors.length > 0 && (
                    <View>
                      <View style={styles.recapSubheaderRow}>
                        <SymbolView name={PERSON_ICON} tintColor={theme.textSecondary} size={13} />
                        <ThemedText type="small" themeColor="textSecondary" style={styles.recapSubheaderText}>
                          MOST-READ AUTHOR
                        </ThemedText>
                      </View>
                      <View style={styles.authorRowWrap}>
                        <AuthorChip
                          uuid={topAuthorUuid}
                          name={recap.authors[0].name}
                          count={recap.authors[0].count}
                          photo={topAuthorPhoto}
                          theme={theme}
                        />
                        <View style={styles.authorSecondary}>
                          {recap.authors.slice(1, 4).map((a) =>
                            a.makerUuid ? (
                              <Link key={a.name} href={{ pathname: '/p/[uuid]', params: { uuid: a.makerUuid } }} asChild>
                                <Pressable>
                                  <Text style={[styles.authorSecondaryText, { color: theme.textSecondary }]}>
                                    {a.name} · {a.count}
                                  </Text>
                                </Pressable>
                              </Link>
                            ) : (
                              <Text key={a.name} style={[styles.authorSecondaryText, { color: theme.textSecondary }]}>
                                {a.name} · {a.count}
                              </Text>
                            )
                          )}
                        </View>
                      </View>
                    </View>
                  )}

                  {/* Cover grid of what was finished, grouped by month when the
                      period covers more than one — a shelf, not a spreadsheet. */}
                  <View>
                    <View style={styles.recapSubheaderRow}>
                      <ThemedText type="small" themeColor="textSecondary" style={styles.recapSubheaderText}>
                        WHAT YOU FINISHED
                      </ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        · {recap.items.length}
                      </ThemedText>
                    </View>
                    <View style={{ gap: Spacing.three }}>
                      {finishedGroups.map((group) => (
                        <View key={group.key}>
                          {finishedGroups.length > 1 && (
                            <ThemedText type="small" themeColor="textSecondary" style={styles.finishedGroupLabel}>
                              {group.label}
                            </ThemedText>
                          )}
                          <View style={styles.finishedGrid}>
                            {group.items.map((i) => (
                              <Link key={i.id} href={{ pathname: '/media/[id]', params: { id: String(i.id) } }} asChild>
                                <Pressable style={styles.finishedCard}>
                                  <View style={[styles.finishedCoverWrap, { backgroundColor: theme.backgroundSelected }]}>
                                    <FinishedCover item={i} />
                                    <View style={styles.finishedTypeBadge}>
                                      <SymbolView name={TYPE_SYMBOL[i.type]} tintColor="#ffffff" size={9} />
                                    </View>
                                    {typeof i.rating === 'number' && i.rating > 0 && (
                                      <View style={styles.finishedRatingBadge}>
                                        <SymbolView name={STAR_ICON} tintColor="#f5a623" size={8} />
                                        <Text style={styles.finishedRatingText}>{(i.rating / 2).toFixed(1)}</Text>
                                      </View>
                                    )}
                                  </View>
                                  <ThemedText type="small" numberOfLines={1} style={styles.finishedCardTitle}>
                                    {i.title}
                                  </ThemedText>
                                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.finishedCardMeta}>
                                    {i.finishedAt ? new Date(i.finishedAt * 1000).toLocaleDateString('en-US', { day: 'numeric', month: 'short' }) : i.author}
                                  </ThemedText>
                                </Pressable>
                              </Link>
                            ))}
                          </View>
                        </View>
                      ))}
                    </View>
                  </View>
                </View>
              )}
            </ThemedView>

            {/* Most-watched actors — cast tallied across the films & series
                finished in the recap period above, so it follows the same
                period selector. Hidden when the recap is narrowed to books
                (no cast). Port of nons-library Statistics.tsx. */}
            {recapType !== 'book' && recap.counts.total > 0 && (
              <ThemedView type="backgroundElement" style={styles.section}>
                <View>
                  <View style={styles.sectionTitleRow}>
                    <SymbolView name={PEOPLE_ICON} tintColor={theme.textSecondary} size={16} />
                    <ThemedText type="smallBold">Most-watched actors</ThemedText>
                  </View>
                  <ThemedText type="small" themeColor="textSecondary">
                    {recapLabel}
                  </ThemedText>
                </View>
                {topActors.length === 0 ? (
                  <ThemedText type="small" themeColor="textSecondary" style={styles.emptyText}>
                    No actors yet.
                  </ThemedText>
                ) : (
                  <View style={{ gap: Spacing.two }}>
                    {topActors.slice(0, 12).map((a) => (
                      <ActorRow key={a.uuid} actor={a} theme={theme} />
                    ))}
                  </View>
                )}
              </ThemedView>
            )}

            {/* Summary cards */}
            <View style={styles.cardsGrid}>
              {cards.map((c) => (
                <ThemedView key={c.label} type="backgroundElement" style={styles.card}>
                  <SymbolView name={c.icon} tintColor={c.color} size={18} />
                  <ThemedText style={styles.cardValue}>{c.value}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.cardLabel}>
                    {c.label}
                  </ThemedText>
                </ThemedView>
              ))}
            </View>

            {/* Finished by month */}
            <ThemedView type="backgroundElement" style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <ThemedText type="smallBold">Finished by month</ThemedText>
              </View>

              <View style={styles.controlsRow}>
                <View style={[styles.segmentGroup, { backgroundColor: theme.backgroundSelected }]}>
                  {axisOptions.map((o) => (
                    <Pressable
                      key={o.key}
                      onPress={() => setAxis(o.key)}
                      style={[styles.segmentButton, axis === o.key && { backgroundColor: theme.backgroundElement }]}>
                      <ThemedText type="small" style={{ fontWeight: axis === o.key ? '700' : '500' }}>
                        {o.label}
                      </ThemedText>
                    </Pressable>
                  ))}
                </View>
                <View style={[styles.yearNav, { borderColor: theme.backgroundSelected }]}>
                  <Pressable onPress={() => setYear((y) => Math.max(minYear, y - 1))} disabled={year <= minYear} hitSlop={8}>
                    <SymbolView name={CHEVRON_LEFT_ICON} tintColor={year <= minYear ? theme.backgroundSelected : theme.textSecondary} size={16} />
                  </Pressable>
                  <ThemedText type="smallBold" style={styles.yearText}>
                    {year}
                  </ThemedText>
                  <Pressable onPress={() => setYear((y) => Math.min(maxYear, y + 1))} disabled={year >= maxYear} hitSlop={8}>
                    <SymbolView name={CHEVRON_RIGHT_ICON} tintColor={year >= maxYear ? theme.backgroundSelected : theme.textSecondary} size={16} />
                  </Pressable>
                </View>
              </View>

              <BarChart values={plotted} labels={[...Array(12)].map((_, m) => monthLabel(m))} color={axisColor} background={theme.backgroundSelected} textColor={theme.textSecondary} />

              <ThemedText type="small" themeColor="textSecondary" style={styles.monthlyFooter}>
                {yearFinished} finished in {year} · {(yearFinished / 12).toFixed(1)}/month avg
              </ThemedText>
            </ThemedView>

            {/* Ratings breakdown */}
            <ThemedView type="backgroundElement" style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <ThemedText type="smallBold">Ratings</ThemedText>
              </View>
              <View style={styles.ratingTypeRow}>
                {ratingTypeOptions.map(({ key, label, icon }) => {
                  const on = ratingTypes.has(key);
                  return (
                    <Pressable
                      key={key}
                      onPress={() => toggleRatingType(key)}
                      style={[
                        styles.ratingTypeChip,
                        { borderColor: theme.backgroundSelected },
                        on && { backgroundColor: TYPE_COLOR[key], borderColor: TYPE_COLOR[key] },
                      ]}>
                      <SymbolView name={icon} tintColor={on ? '#ffffff' : theme.textSecondary} size={12} />
                      <Text style={[styles.ratingTypeChipText, { color: on ? '#ffffff' : theme.textSecondary }]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {ratingStats.ratedCount === 0 ? (
                <ThemedText type="small" themeColor="textSecondary" style={styles.emptyText}>
                  No ratings yet.
                </ThemedText>
              ) : (
                <View style={styles.ratingsRow}>
                  <RatingDonut buckets={ratingStats.counts} centerValue={ratingStats.avg.toFixed(2)} centerLabel="avg" trackColor={theme.backgroundSelected} textColor={theme.text} subTextColor={theme.textSecondary} />
                  <View style={styles.ratingsList}>
                    {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((r) => {
                      const count = ratingStats.counts[r];
                      if (!count) return null;
                      const pct = Math.round((count / ratingStats.ratedCount) * 100);
                      return (
                        <View key={r} style={styles.ratingRow}>
                          <View style={styles.ratingRowLabel}>
                            <SymbolView name={STAR_ICON} tintColor={starColor(r)} size={11} />
                            <Text style={[styles.ratingRowLabelText, { color: theme.text }]}>{(r / 2).toFixed(1)}</Text>
                          </View>
                          <View style={[styles.ratingBarTrack, { backgroundColor: theme.backgroundSelected }]}>
                            <View style={[styles.ratingBarFill, { width: `${pct}%`, backgroundColor: starColor(r) }]} />
                          </View>
                          <Text style={[styles.ratingRowCount, { color: theme.textSecondary }]}>
                            {count}/{ratingStats.ratedCount}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              )}
            </ThemedView>

            {/* Averages + shelf composition */}
            <ThemedView type="backgroundElement" style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <ThemedText type="smallBold">Averages</ThemedText>
              </View>
              <View style={styles.averagesGrid}>
                <Average value={(yearFinished / 12).toFixed(1)} label={`per month, ${year}`} background={theme.backgroundSelected} textColor={theme.text} subTextColor={theme.textSecondary} />
                <Average value={perYearAvg.toFixed(1)} label="per year" background={theme.backgroundSelected} textColor={theme.text} subTextColor={theme.textSecondary} />
                <Average value={totals.avg ? totals.avg.toFixed(2) : '—'} label="avg rating (all)" background={theme.backgroundSelected} textColor={theme.text} subTextColor={theme.textSecondary} />
                <Average
                  value={totals.ratedCount ? `${Math.round((totals.ratedCount / Math.max(1, totals.total)) * 100)}%` : '—'}
                  label="rated share"
                  background={theme.backgroundSelected}
                  textColor={theme.text}
                  subTextColor={theme.textSecondary}
                />
              </View>

              <View style={[styles.shelfBarWrap, { borderTopColor: theme.backgroundSelected }]}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.shelfBarLabel}>
                  SHELVES
                </ThemedText>
                <ShelfBar wishlist={totals.wishlist} reading={totals.reading} done={totals.finished} trackColor={theme.backgroundSelected} textColor={theme.textSecondary} />
              </View>
            </ThemedView>
          </ScrollView>
        )}
      </SafeAreaView>

      <RecapStories open={recapOpen} onClose={() => setRecapOpen(false)} recap={recap} label={recapLabel} userName={userName} authorPhotoUrl={topAuthorPhoto} />
    </ThemedView>
  );
}

function MonthStepper({
  value,
  onChange,
  label,
  borderColor,
  iconColor,
  textColor,
}: {
  value: YM;
  onChange: (v: YM) => void;
  label: string;
  borderColor: string;
  iconColor: string;
  textColor: string;
}) {
  const step = (delta: number) => {
    const total = value.y * 12 + value.m + delta;
    onChange({ y: Math.floor(total / 12), m: ((total % 12) + 12) % 12 });
  };
  return (
    <View style={[monthStepperStyles.wrap, { borderColor }]}>
      <Pressable onPress={() => step(-1)} hitSlop={8}>
        <SymbolView name={CHEVRON_LEFT_ICON} tintColor={iconColor} size={14} />
      </Pressable>
      <Text style={[monthStepperStyles.label, { color: textColor }]}>{label}</Text>
      <Pressable onPress={() => step(1)} hitSlop={8}>
        <SymbolView name={CHEVRON_RIGHT_ICON} tintColor={iconColor} size={14} />
      </Pressable>
    </View>
  );
}

const monthStepperStyles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    minWidth: 84,
    textAlign: 'center',
  },
});

// Deterministic hue from a string, so an item with no cover always gets the
// same generated placeholder color. Port of nons-library Statistics.tsx hashHue.
function hashHue(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % 360;
}

// A finished item's cover for the grid: falls back to a generated color field
// (from title+author) with the title when there's no image or it fails to
// load, so the shelf never shows an empty box. Port of web's FinishedCover.
function FinishedCover({ item }: { item: RecapMediaItem }) {
  // Keyed by media id in the grid, so this instance only ever renders one item
  // — no reset effect needed when the cover url changes (web needs one because
  // its list can reuse the node; here it can't).
  const [broken, setBroken] = useState(!item.coverUrl);
  if (broken) {
    return (
      <View
        style={[
          StyleSheet.absoluteFill,
          styles.finishedFallback,
          { backgroundColor: `hsl(${hashHue(`${item.title || ''}${item.author || ''}`)}, 22%, 16%)` },
        ]}>
        <Text numberOfLines={4} style={styles.finishedFallbackTitle}>
          {item.title}
        </Text>
      </View>
    );
  }
  return (
    <Image source={{ uri: item.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" onError={() => setBroken(true)} />
  );
}

// The recap's most-read author (primary chip): links to /p/<uuid> when known.
function AuthorChip({
  uuid,
  name,
  count,
  photo,
  theme,
}: {
  uuid?: string;
  name: string;
  count: number;
  photo?: string;
  theme: ReturnType<typeof useTheme>;
}) {
  const inner = (
    <>
      <View style={[styles.authorPhoto, { backgroundColor: theme.background }]}>
        {photo ? (
          <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <SymbolView name={PERSON_ICON} tintColor={theme.textSecondary} size={18} />
        )}
      </View>
      <View style={styles.authorPrimaryText}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {count} finished
        </ThemedText>
      </View>
    </>
  );
  if (uuid) {
    return (
      <Link href={{ pathname: '/p/[uuid]', params: { uuid } }} asChild>
        <Pressable style={styles.authorPrimary}>{inner}</Pressable>
      </Link>
    );
  }
  return <View style={styles.authorPrimary}>{inner}</View>;
}

// One most-watched actor: avatar + name + count, with a fanned deck of up to 5
// of the covers they appeared in this period (a "+m" badge when there are more).
// Port of web's topActors list item.
function ActorRow({
  actor,
  theme,
}: {
  actor: { uuid: string; name: string; photo?: string; count: number; works: RecapMediaItem[] };
  theme: ReturnType<typeof useTheme>;
}) {
  const shown = actor.works.slice(0, 5);
  const extra = actor.works.length - shown.length;
  return (
    <Link href={{ pathname: '/p/[uuid]', params: { uuid: actor.uuid } }} asChild>
      <Pressable style={StyleSheet.flatten([styles.actorRow, { backgroundColor: theme.backgroundSelected }])}>
        <View style={[styles.actorPhoto, { backgroundColor: theme.background }]}>
          {actor.photo ? (
            <Image source={{ uri: actor.photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <SymbolView name={PERSON_ICON} tintColor={theme.textSecondary} size={16} />
          )}
        </View>
        <View style={styles.actorBody}>
          <ThemedText type="small" numberOfLines={1} style={styles.actorName}>
            {actor.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {actor.count} {actor.count === 1 ? 'title' : 'titles'}
          </ThemedText>
        </View>
        <View style={styles.actorWorks}>
          {shown.map((w, i) => (
            <View
              key={w.id}
              style={[
                styles.actorWorkCover,
                {
                  marginLeft: i === 0 ? 0 : -10,
                  transform: [{ rotate: `${(i - (shown.length - 1) / 2) * 8}deg` }],
                  zIndex: i,
                  backgroundColor: theme.background,
                },
              ]}>
              {w.coverUrl ? <Image source={{ uri: w.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
              {i === shown.length - 1 && extra > 0 && (
                <View style={styles.actorWorkMore}>
                  <Text style={styles.actorWorkMoreText}>+{extra}</Text>
                </View>
              )}
            </View>
          ))}
        </View>
      </Pressable>
    </Link>
  );
}

function BarChart({
  values,
  labels,
  color,
  background,
  textColor,
}: {
  values: number[];
  labels: string[];
  color: string;
  background: string;
  textColor: string;
}) {
  const max = Math.max(1, ...values);
  return (
    <View style={barChartStyles.row}>
      {values.map((v, i) => (
        <View key={i} style={barChartStyles.col}>
          <View style={barChartStyles.barTrack}>
            <View
              style={[
                barChartStyles.bar,
                {
                  height: v ? `${Math.max((v / max) * 100, 6)}%` : 2,
                  backgroundColor: v ? color : background,
                },
              ]}
            />
          </View>
          <Text style={[barChartStyles.label, { color: textColor }]}>{labels[i]}</Text>
        </View>
      ))}
    </View>
  );
}

const barChartStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 120,
    gap: 4,
  },
  col: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  barTrack: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '100%',
    borderRadius: 3,
    minHeight: 2,
  },
  label: {
    fontSize: 9,
    textTransform: 'uppercase',
  },
});

const DONUT_SIZE = 140;
const DONUT_RADIUS = 42;

function RatingDonut({
  buckets,
  centerValue,
  centerLabel,
  trackColor,
  textColor,
  subTextColor,
}: {
  buckets: number[];
  centerValue: string;
  centerLabel: string;
  trackColor: string;
  textColor: string;
  subTextColor: string;
}) {
  const segments = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((r) => ({ r, value: buckets[r] })).filter((s) => s.value > 0);
  const total = segments.reduce((s, x) => s + x.value, 0);
  const C = 2 * Math.PI * DONUT_RADIUS;
  let offset = 0;

  return (
    <View style={{ width: DONUT_SIZE, height: DONUT_SIZE }}>
      <Svg width={DONUT_SIZE} height={DONUT_SIZE} viewBox="0 0 100 100" style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={50} cy={50} r={DONUT_RADIUS} fill="none" stroke={trackColor} strokeWidth={12} />
        {total > 0 &&
          segments.map((seg) => {
            const len = (seg.value / total) * C;
            const el = (
              <Circle
                key={seg.r}
                cx={50}
                cy={50}
                r={DONUT_RADIUS}
                fill="none"
                stroke={starColor(seg.r)}
                strokeWidth={12}
                strokeDasharray={`${len} ${C - len}`}
                strokeDashoffset={-offset}
              />
            );
            offset += len;
            return el;
          })}
      </Svg>
      <View style={StyleSheet.absoluteFill}>
        <View style={donutStyles.center}>
          <Text style={[donutStyles.value, { color: textColor }]}>{centerValue}</Text>
          <Text style={[donutStyles.label, { color: subTextColor }]}>{centerLabel}</Text>
        </View>
      </View>
    </View>
  );
}

const donutStyles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    fontSize: 22,
    fontWeight: '700',
  },
  label: {
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
});

function Average({
  value,
  label,
  background,
  textColor,
  subTextColor,
}: {
  value: string;
  label: string;
  background: string;
  textColor: string;
  subTextColor: string;
}) {
  return (
    <View style={[averageStyles.tile, { backgroundColor: background }]}>
      <Text style={[averageStyles.value, { color: textColor }]}>{value}</Text>
      <Text style={[averageStyles.label, { color: subTextColor }]}>{label}</Text>
    </View>
  );
}

const averageStyles = StyleSheet.create({
  tile: {
    flexBasis: '48%',
    borderRadius: Spacing.two,
    padding: Spacing.two + 2,
    gap: 2,
  },
  value: {
    fontSize: 18,
    fontWeight: '700',
  },
  label: {
    fontSize: 11,
  },
});

function ShelfBar({
  wishlist,
  reading,
  done,
  trackColor,
  textColor,
}: {
  wishlist: number;
  reading: number;
  done: number;
  trackColor: string;
  textColor: string;
}) {
  const total = Math.max(1, wishlist + reading + done);
  const segs = [
    { v: done, c: '#3ec98a', label: 'Finished' },
    { v: reading, c: '#f5a623', label: 'In progress' },
    { v: wishlist, c: '#6768ab', label: 'Wishlist' },
  ].filter((s) => s.v > 0);

  return (
    <View>
      <View style={[shelfBarStyles.track, { backgroundColor: trackColor }]}>
        {segs.map((s) => (
          <View key={s.label} style={{ width: `${(s.v / total) * 100}%`, backgroundColor: s.c }} />
        ))}
      </View>
      <View style={shelfBarStyles.legend}>
        {segs.map((s) => (
          <View key={s.label} style={shelfBarStyles.legendItem}>
            <View style={[shelfBarStyles.legendDot, { backgroundColor: s.c }]} />
            <Text style={{ fontSize: 12, color: textColor }}>
              {s.label} <Text style={{ fontWeight: '700' }}>{s.v}</Text>
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const shelfBarStyles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
    marginTop: Spacing.two,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
  },
  title: {
    fontSize: 22,
    lineHeight: 26,
  },
  scrollContent: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
  cardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  card: {
    flexBasis: '48%',
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  cardValue: {
    fontSize: 22,
    fontWeight: '700',
  },
  cardLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    fontSize: 10,
  },
  section: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  controlsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  segmentGroup: {
    flexDirection: 'row',
    borderRadius: Spacing.three,
    padding: 3,
    gap: 2,
  },
  segmentButton: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: Spacing.two,
  },
  yearNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  yearText: {
    minWidth: 40,
    textAlign: 'center',
  },
  monthlyFooter: {
    marginTop: -Spacing.one,
  },
  recapHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  recapCreateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: NONS_PRIMARY,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  recapCreateButtonText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  dateInput: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one + 2,
    fontSize: 12,
    minWidth: 96,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  exportPreview: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  exportPreviewCover: {
    width: 16,
    height: 22,
    borderRadius: 2,
  },
  // Hero band — deliberately a fixed dark surface (not a theme token) so the
  // Wrapped-style cover mosaic reads the same in light and dark, matching web.
  hero: {
    borderRadius: Spacing.three,
    overflow: 'hidden',
    backgroundColor: '#15131f',
    minHeight: 132,
    justifyContent: 'center',
  },
  heroMosaic: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    opacity: 0.4,
  },
  heroTile: {
    width: '16.666%',
    aspectRatio: 1,
  },
  heroScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(21,19,31,0.6)',
  },
  heroContent: {
    padding: Spacing.four,
    gap: Spacing.three,
  },
  heroEmpty: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
  },
  heroCountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.two,
  },
  heroCount: {
    color: '#ffffff',
    fontSize: 52,
    fontWeight: '800',
    lineHeight: 54,
  },
  heroCountLabel: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  heroChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  heroChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: Spacing.four,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingVertical: 5,
    paddingLeft: Spacing.two,
    paddingRight: Spacing.two + 2,
  },
  heroChipValue: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  heroChipLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
  },
  recapSubheaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginBottom: Spacing.two,
  },
  recapSubheaderText: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  authorRowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.three,
  },
  authorPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  authorPrimaryText: {
    minWidth: 0,
  },
  authorPhoto: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  authorSecondary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.three,
    flexShrink: 1,
  },
  authorSecondaryText: {
    fontSize: 12,
  },
  finishedGroupLabel: {
    fontWeight: '700',
    marginBottom: Spacing.two,
  },
  finishedGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  finishedCard: {
    width: '22%',
    gap: 4,
  },
  finishedCoverWrap: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: Spacing.one,
    overflow: 'hidden',
  },
  finishedTypeBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishedRatingBadge: {
    position: 'absolute',
    bottom: 3,
    left: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderRadius: Spacing.four,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  finishedRatingText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '700',
  },
  finishedFallback: {
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  finishedFallbackTitle: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '800',
    textAlign: 'center',
  },
  finishedCardTitle: {
    fontSize: 11,
    lineHeight: 14,
  },
  finishedCardMeta: {
    fontSize: 10,
  },
  actorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.two,
    padding: Spacing.two,
  },
  actorPhoto: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  actorBody: {
    flex: 1,
    minWidth: 0,
  },
  actorName: {
    fontWeight: '600',
  },
  actorWorks: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 6,
  },
  actorWorkCover: {
    width: 20,
    height: 28,
    borderRadius: 2,
    overflow: 'hidden',
  },
  actorWorkMore: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actorWorkMoreText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '700',
  },
  ratingTypeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  ratingTypeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
  },
  ratingTypeChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyText: {
    paddingVertical: Spacing.four,
    textAlign: 'center',
  },
  ratingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    flexWrap: 'wrap',
  },
  ratingsList: {
    flex: 1,
    minWidth: 180,
    gap: Spacing.one + 2,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  ratingRowLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    width: 30,
  },
  ratingRowLabelText: {
    fontSize: 11,
    fontWeight: '700',
  },
  ratingBarTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  ratingBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  ratingRowCount: {
    fontSize: 10,
    width: 44,
    textAlign: 'right',
  },
  averagesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  shelfBarWrap: {
    borderTopWidth: 1,
    paddingTop: Spacing.three,
  },
  shelfBarLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.two,
  },
});

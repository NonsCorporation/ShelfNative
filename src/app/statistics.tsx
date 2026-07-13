import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import { MediaType, NONS_PRIMARY, TYPE_SYMBOL } from '@/lib/media';

const BACK_ICON = { ios: 'chevron.left' as const, android: 'arrow_back' as const, web: 'arrow_back' as const };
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

// Per-type accent, matching nons-library's Statistics.tsx (book amber, film
// indigo, series teal) — deliberately not the shelf-status STATUS_COLOR palette.
const TYPE_COLOR: Record<MediaType, string> = { book: '#e0a458', movie: '#7c8cff', series: '#4fd1c5' };

type ShelfStatus = 'wishlist' | 'active' | 'done' | 'dnf';
type Axis = 'all' | MediaType;

interface Media {
  id: number;
  type: MediaType;
  title: string;
  author?: string;
  director?: string;
  year?: number;
  cover_url?: string;
  pages?: number;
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

interface StatItem {
  media_id: number;
  type: MediaType;
  status: ShelfStatus;
  favorite: boolean;
  rating?: number;
  review?: string;
  pages?: number;
}

// A smooth red -> green hue for a 1..10 rating, matching nons-library's starColor.
function starColor(r: number): string {
  return `hsl(${Math.round(((r - 1) / 9) * 120)}, 62%, 52%)`;
}

// Port of nons-library's src/screens/Statistics.tsx, trimmed to the core
// numbers/charts (summary cards, finished-by-month, ratings donut, averages +
// shelf composition). The "Recap" period picker + story-card generator is a
// separate, much larger feature (canvas image export) and isn't ported here.
export default function StatisticsScreen() {
  const router = useRouter();
  const theme = useTheme();

  const [shelf, setShelf] = useState<ShelfEntry[] | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<number>>(new Set());
  const [ratings, setRatings] = useState<Map<number, RatingEntry>>(new Map());
  const [events, setEvents] = useState<CalEvent[]>([]);

  const [year, setYear] = useState(new Date().getFullYear());
  const [axis, setAxis] = useState<Axis>('all');
  const [ratingTypes, setRatingTypes] = useState<Set<MediaType>>(new Set(['book', 'movie', 'series']));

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
      if (shelfRes.ok) setShelf((await shelfRes.json()).items ?? []);
      if (favRes.ok) {
        const items: { media_id: number }[] = (await favRes.json()).items ?? [];
        setFavoriteIds(new Set(items.map((i) => i.media_id)));
      }
      if (ratRes.ok) {
        const items: RatingEntry[] = (await ratRes.json()).items ?? [];
        setRatings(new Map(items.map((r) => [r.media_id, r])));
      }
      if (calRes.ok) setEvents((await calRes.json()).events ?? []);
    })();
  }, []);

  const items: StatItem[] = useMemo(() => {
    if (!shelf) return [];
    return shelf
      .filter((e): e is ShelfEntry & { media: Media } => !!e.media)
      .map((e) => ({
        media_id: e.media_id,
        type: e.media.type,
        status: e.status,
        favorite: favoriteIds.has(e.media_id),
        rating: ratings.get(e.media_id)?.value,
        review: ratings.get(e.media_id)?.review,
        pages: e.edition?.pages || e.media.pages,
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

  const loading = shelf === null;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.titleRow}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <SymbolView name={BACK_ICON} tintColor={theme.text} size={20} />
          </Pressable>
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
    </ThemedView>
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

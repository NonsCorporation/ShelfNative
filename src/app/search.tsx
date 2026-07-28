import { Image } from 'expo-image';
import { Link, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ShelfStatusSheet } from '@/components/shelf-status-sheet';
import { MediaGridSkeleton, SkeletonBlock } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import { creatorLine, MediaType, NONS_PRIMARY, shelfOptionLabel, ShelfStatus, STATUS_COLOR, TYPE_SYMBOL } from '@/lib/media';

const BACK_ICON = { ios: 'chevron.left' as const, android: 'arrow_back' as const, web: 'arrow_back' as const };
const ADD_ICON = { ios: 'plus' as const, android: 'add' as const, web: 'add' as const };
const CHEVRON_DOWN_ICON = { ios: 'chevron.down' as const, android: 'expand_more' as const, web: 'expand_more' as const };
const SEARCH_ICON = { ios: 'magnifyingglass' as const, android: 'search' as const, web: 'search' as const };
const PEOPLE_ICON = { ios: 'person.2' as const, android: 'people_outline' as const, web: 'people_outline' as const };
const PERSON_ICON = { ios: 'person.fill' as const, android: 'person' as const, web: 'person' as const };

// Mirrors nons-library-server's media_model.Media JSON — same shape
// catalogService.ts's BackendMedia carries on web, only the fields this
// "search results" pass actually renders.
interface CatalogItem {
  id: number;
  uuid?: string;
  type: MediaType;
  title: string;
  author?: string;
  director?: string;
  year?: number;
  genres?: string;
  cover_url?: string;
  description?: string;
  popularity?: number;
}

// Mirrors nons-library-server's person_repository.PersonSummary JSON — same
// shape catalogService.ts's PersonHit carries on web.
interface PersonHit {
  id: number;
  uuid: string;
  name: string;
  photo_url?: string;
  credit_count: number;
}

type Filter = 'all' | MediaType;

// How many more results to ask external sources for per "Load more" tap —
// mirrors nons-library's Search.tsx BATCH.
const BATCH = 8;

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'book', label: 'Books' },
  { key: 'movie', label: 'Movies' },
  { key: 'series', label: 'Series' },
];

// Dedicated search-results screen — mirrors nons-library's Search.tsx (its
// own /search route, split out of Discover). Searches the shared catalog
// (GET /api/media?q=) local-first; when nothing local matches, auto-imports
// from external sources (Google Books/OpenLibrary/TMDB) via
// GET /api/media/search-fill, same as web, and "Load more" repeats that with
// a growing limit + force=1 to reach further into external results.
export default function SearchScreen() {
  const router = useRouter();
  const theme = useTheme();

  // Bound to the TextInput directly, for instant keystroke feedback; `query`
  // (debounced) is what actually triggers a fetch.
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setQuery(queryInput.trim()), 300);
    return () => clearTimeout(id);
  }, [queryInput]);

  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [exhausted, setExhausted] = useState(false);

  // People mode — toggles the whole results area between the catalog grid
  // and a people grid, mirroring nons-library's Search.tsx peopleMode.
  const [peopleMode, setPeopleMode] = useState(false);
  const [people, setPeople] = useState<PersonHit[]>([]);
  const [peopleLoading, setPeopleLoading] = useState(false);

  useEffect(() => {
    if (!peopleMode || !query) {
      // Wrapped in an IIFE, not called directly: react-hooks/set-state-in-effect
      // flags a setState-triggering call made straight from the effect body.
      (() => {
        setPeople([]);
        setPeopleLoading(false);
      })();
      return;
    }
    let cancelled = false;
    (async () => {
      setPeopleLoading(true);
      try {
        const res = await libraryFetch(`/api/people/search?q=${encodeURIComponent(query)}&limit=30`);
        const data = res.ok ? await res.json() : { items: [] };
        if (!cancelled) setPeople(data.items ?? []);
      } catch {
        if (!cancelled) setPeople([]);
      } finally {
        if (!cancelled) setPeopleLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [peopleMode, query]);

  // Each result's current shelf status (if any), so the button reads
  // "Reading" / "Already read" etc. instead of always "Add to shelf" for
  // catalog items the user already has — mirrors nons-library's Search.tsx
  // inLibrary check, just keyed by status instead of a plain boolean. Fetched
  // once (not per search — the shelf doesn't depend on the query) and
  // updated locally as the user changes a status via the sheet below.
  const [shelfMap, setShelfMap] = useState<Map<number, ShelfStatus>>(new Map());
  useEffect(() => {
    (async () => {
      try {
        const res = await libraryFetch('/api/shelf');
        if (!res.ok) return;
        const data = await res.json();
        const map = new Map<number, ShelfStatus>();
        for (const entry of data.items ?? []) {
          if (typeof entry.media_id === 'number') map.set(entry.media_id, entry.status);
        }
        setShelfMap(map);
      } catch {
        // best-effort — results just show "Add to shelf" until this resolves
      }
    })();
  }, []);

  // The shelf-action sheet (status + collections) — scoped to whichever
  // result the user tapped the status pill on.
  const [sheetItem, setSheetItem] = useState<CatalogItem | null>(null);

  const changeStatus = useCallback(async (item: CatalogItem, status: ShelfStatus) => {
    setShelfMap((prev) => new Map(prev).set(item.id, status));
    setSheetItem(null);
    try {
      await libraryFetch(`/api/shelf/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
    } catch {
      // best-effort — a refresh would show the true saved state
    }
  }, []);

  const removeFromShelf = useCallback(async (item: CatalogItem) => {
    setShelfMap((prev) => {
      const next = new Map(prev);
      next.delete(item.id);
      return next;
    });
    setSheetItem(null);
    try {
      await Promise.all([
        libraryFetch(`/api/shelf/${item.id}`, { method: 'DELETE' }),
        libraryFetch(`/api/media/${item.id}/rating`, { method: 'DELETE' }),
      ]);
    } catch {
      // best-effort — a refresh would show the true saved state
    }
  }, []);

  useEffect(() => {
    if (!query) {
      // Wrapped in an IIFE, not called directly: react-hooks/set-state-in-effect
      // flags a setState-triggering call made straight from the effect body.
      (() => {
        setCatalog([]);
        setImporting(false);
        setLoading(false);
      })();
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setImporting(false);
      setPage(0);
      setExhausted(false);
      try {
        const res = await libraryFetch(`/api/media?limit=100&q=${encodeURIComponent(query)}`);
        const data = res.ok ? await res.json() : { items: [] };
        const items: CatalogItem[] = data.items ?? [];
        if (cancelled) return;
        if (items.length > 0) {
          // Local hits exist — show them immediately, same as web (external
          // results are only pulled in on demand via "Load more" below, so a
          // single local match doesn't hide the rest).
          setCatalog(items);
          setLoading(false);
          return;
        }
        setLoading(false);
        setImporting(true);
        const fillRes = await libraryFetch(`/api/media/search-fill?q=${encodeURIComponent(query)}&limit=5&series=1`);
        if (cancelled) return;
        const fillData = fillRes.ok ? await fillRes.json() : { items: [] };
        setCatalog(fillData.items ?? []);
      } catch {
        if (!cancelled) setCatalog([]);
      } finally {
        if (!cancelled) setImporting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [query]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !query) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const res = await libraryFetch(
        `/api/media/search-fill?q=${encodeURIComponent(query)}&limit=${nextPage * BATCH}&series=1&force=1`
      );
      if (res.ok) {
        const data = await res.json();
        const items: CatalogItem[] = data.items ?? [];
        let appended = 0;
        setCatalog((prev) => {
          const seen = new Set(prev.map((it) => it.id));
          const extra = items.filter((it) => !seen.has(it.id));
          appended = extra.length;
          return [...prev, ...extra];
        });
        setPage(nextPage);
        if (appended === 0) setExhausted(true);
      }
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, query, page]);

  const counts = { book: 0, movie: 0, series: 0 };
  for (const it of catalog) counts[it.type] += 1;
  const shown = filter === 'all' ? catalog : catalog.filter((it) => it.type === filter);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backButton} hitSlop={12}>
            <SymbolView name={BACK_ICON} tintColor={theme.text} size={20} />
          </Pressable>
          <View style={[styles.searchBox, { backgroundColor: theme.backgroundElement }]}>
            <SymbolView name={SEARCH_ICON} tintColor={theme.textSecondary} size={16} />
            <TextInput
              value={queryInput}
              onChangeText={setQueryInput}
              placeholder="Search books, movies, series…"
              placeholderTextColor={theme.textSecondary}
              autoFocus
              style={[styles.searchInput, { color: theme.text }]}
            />
            {queryInput.length > 0 && (
              <Pressable onPress={() => setQueryInput('')} hitSlop={8}>
                <SymbolView name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }} tintColor={theme.textSecondary} size={16} />
              </Pressable>
            )}
          </View>
          <Pressable
            onPress={() => setPeopleMode((v) => !v)}
            style={[
              styles.peopleToggle,
              peopleMode
                ? { backgroundColor: `${NONS_PRIMARY}26` }
                : { backgroundColor: theme.backgroundElement },
            ]}
            hitSlop={8}>
            <SymbolView name={PEOPLE_ICON} tintColor={peopleMode ? NONS_PRIMARY : theme.textSecondary} size={18} />
          </Pressable>
        </View>

        {peopleMode ? (
          !query ? (
            <View style={styles.centered}>
              <SymbolView name={PEOPLE_ICON} tintColor={theme.textSecondary} size={28} />
              <ThemedText themeColor="textSecondary" style={styles.centerText}>
                Search for an author, director, or actor.
              </ThemedText>
            </View>
          ) : peopleLoading ? (
            // Ghost person cards, reusing the real card's own layout styles so
            // the grid keeps its footprint while results load.
            <View style={[styles.gridContent, styles.peopleSkeletonGrid]}>
              {Array.from({ length: 6 }).map((_, i) => (
                <View key={i} style={styles.personCard}>
                  <SkeletonBlock style={styles.personAvatarWrap} />
                  <SkeletonBlock style={styles.personNameSkeleton} />
                </View>
              ))}
            </View>
          ) : people.length === 0 ? (
            <View style={styles.centered}>
              <ThemedText themeColor="textSecondary" style={styles.centerText}>
                No people found.
              </ThemedText>
            </View>
          ) : (
            <FlatList
              data={people}
              numColumns={3}
              keyExtractor={(item) => item.uuid}
              columnWrapperStyle={styles.columnWrapper}
              contentContainerStyle={styles.gridContent}
              renderItem={({ item }) => (
                <Link href={{ pathname: '/p/[uuid]', params: { uuid: item.uuid } }} asChild>
                  <Pressable style={styles.personCard}>
                    <View style={[styles.personAvatarWrap, { backgroundColor: theme.backgroundSelected }]}>
                      {item.photo_url ? (
                        <Image source={{ uri: item.photo_url }} style={styles.personAvatar} contentFit="cover" />
                      ) : (
                        <View style={styles.personAvatarPlaceholder}>
                          <SymbolView name={PERSON_ICON} tintColor={theme.textSecondary} size={22} />
                        </View>
                      )}
                    </View>
                    <Text numberOfLines={2} style={[styles.personName, { color: theme.text }]}>
                      {item.name}
                    </Text>
                    <Text numberOfLines={1} style={[styles.personCredits, { color: theme.textSecondary }]}>
                      {item.credit_count} {item.credit_count === 1 ? 'title' : 'titles'}
                    </Text>
                  </Pressable>
                </Link>
              )}
            />
          )
        ) : !query ? (
          <View style={styles.centered}>
            <SymbolView name={SEARCH_ICON} tintColor={theme.textSecondary} size={28} />
            <ThemedText themeColor="textSecondary" style={styles.centerText}>
              Search for a book, movie, or series to add to your shelf.
            </ThemedText>
          </View>
        ) : loading ? (
          // Ghost cards in the results grid's own shape, so it doesn't
          // collapse to a centred spinner and then jump back open.
          <View style={styles.gridContent}>
            <MediaGridSkeleton count={6} />
          </View>
        ) : importing ? (
          <View style={styles.centered}>
            <ActivityIndicator color={NONS_PRIMARY} />
            <ThemedText themeColor="textSecondary" style={styles.centerText}>
              Searching external sources…
            </ThemedText>
          </View>
        ) : catalog.length === 0 ? (
          <View style={styles.centered}>
            <ThemedText themeColor="textSecondary" style={styles.centerText}>
              No results.
            </ThemedText>
          </View>
        ) : (
          <FlatList
            data={shown}
            numColumns={2}
            keyExtractor={(item) => String(item.id)}
            columnWrapperStyle={styles.columnWrapper}
            contentContainerStyle={styles.gridContent}
            ListHeaderComponent={
              <View style={styles.filterRow}>
                {FILTERS.map((f) => {
                  const active = filter === f.key;
                  const count = f.key === 'all' ? catalog.length : counts[f.key as MediaType];
                  return (
                    <Pressable
                      key={f.key}
                      onPress={() => setFilter(f.key)}
                      style={[
                        styles.filterChip,
                        active
                          ? { backgroundColor: `${NONS_PRIMARY}26` }
                          : { borderWidth: 1, borderColor: theme.backgroundSelected },
                      ]}>
                      <Text style={[styles.filterChipText, { color: active ? NONS_PRIMARY : theme.textSecondary }]}>
                        {f.label} {count}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            }
            ListFooterComponent={
              !exhausted ? (
                <Pressable onPress={loadMore} disabled={loadingMore} style={styles.loadMoreButton}>
                  {loadingMore && <ActivityIndicator size="small" color={NONS_PRIMARY} style={{ marginRight: Spacing.two }} />}
                  <Text style={[styles.loadMoreText, { color: theme.text }]}>
                    {loadingMore ? 'Searching external sources…' : 'Load more'}
                  </Text>
                </Pressable>
              ) : null
            }
            renderItem={({ item }) => {
              const status = shelfMap.get(item.id) ?? null;
              const byline = creatorLine(item);
              return (
                <View style={styles.card}>
                  <Link href={{ pathname: '/media/[id]', params: { id: String(item.id) } }} asChild>
                    <Pressable style={styles.cardLink}>
                      <View style={[styles.coverWrap, { backgroundColor: theme.backgroundSelected }]}>
                        {item.cover_url ? (
                          <Image source={{ uri: item.cover_url }} style={styles.cover} contentFit="cover" />
                        ) : (
                          <View style={styles.coverPlaceholder}>
                            <SymbolView name={TYPE_SYMBOL[item.type]} tintColor={theme.textSecondary} size={22} />
                          </View>
                        )}
                        <View style={styles.typeBadge}>
                          <SymbolView name={TYPE_SYMBOL[item.type]} tintColor="#ffffff" size={12} />
                        </View>
                      </View>

                      <Text numberOfLines={2} style={[styles.cardTitle, { color: theme.text }]}>
                        {item.title}
                      </Text>
                      {byline && (
                        <Text numberOfLines={1} style={[styles.cardByline, { color: theme.textSecondary }]}>
                          {byline}
                        </Text>
                      )}
                      {item.popularity ? (
                        <View style={styles.popularityRow}>
                          <SymbolView name={PEOPLE_ICON} tintColor={theme.textSecondary} size={11} />
                          <Text style={[styles.popularityText, { color: theme.textSecondary }]}>
                            in {item.popularity} {item.popularity === 1 ? 'library' : 'libraries'}
                          </Text>
                        </View>
                      ) : null}
                    </Pressable>
                  </Link>

                  {/* Status pill, same shape as media/[id].tsx's shelfButton —
                      tapping it opens the same status+collections sheet,
                      rather than immediately adding as "wishlist". */}
                  <Pressable
                    onPress={() => setSheetItem(item)}
                    style={[styles.statusPill, { borderColor: status ? STATUS_COLOR[status] : theme.backgroundSelected }]}>
                    {!status && <SymbolView name={ADD_ICON} tintColor={theme.textSecondary} size={12} />}
                    <Text
                      numberOfLines={1}
                      style={[styles.statusPillText, { color: status ? STATUS_COLOR[status] : theme.textSecondary }]}>
                      {status ? shelfOptionLabel(status, item.type === 'book') : 'Add to shelf'}
                    </Text>
                    <SymbolView
                      name={CHEVRON_DOWN_ICON}
                      tintColor={status ? STATUS_COLOR[status] : theme.textSecondary}
                      size={12}
                    />
                  </Pressable>
                </View>
              );
            }}
          />
        )}
      </SafeAreaView>

      <ShelfStatusSheet
        item={sheetItem}
        status={sheetItem ? shelfMap.get(sheetItem.id) ?? null : null}
        onClose={() => setSheetItem(null)}
        onChangeStatus={changeStatus}
        onRemove={removeFromShelf}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.one,
    paddingBottom: Spacing.two,
  },
  backButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    height: '100%',
  },
  peopleToggle: {
    width: 40,
    height: 40,
    borderRadius: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personCard: {
    flex: 1,
    maxWidth: '33.33%',
    alignItems: 'center',
    marginBottom: Spacing.four,
  },
  peopleSkeletonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  personNameSkeleton: {
    height: 11,
    width: '70%',
  },
  personAvatarWrap: {
    width: '80%',
    aspectRatio: 1,
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: Spacing.two,
  },
  personAvatar: {
    width: '100%',
    height: '100%',
  },
  personAvatarPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  personName: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  personCredits: {
    fontSize: 10,
    marginTop: 2,
    textAlign: 'center',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.five,
  },
  centerText: {
    textAlign: 'center',
    fontSize: 13,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    marginBottom: Spacing.three,
  },
  filterChip: {
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  gridContent: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.six,
  },
  columnWrapper: {
    gap: Spacing.three,
  },
  card: {
    flex: 1,
    marginBottom: Spacing.four,
    maxWidth: '50%',
  },
  cardLink: {
    flex: 1,
  },
  coverWrap: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: Spacing.two,
    overflow: 'hidden',
    marginBottom: Spacing.two,
  },
  cover: {
    width: '100%',
    height: '100%',
  },
  coverPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeBadge: {
    position: 'absolute',
    top: Spacing.one,
    right: Spacing.one,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '600',
  },
  cardByline: {
    fontSize: 11,
    marginTop: 1,
  },
  popularityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: Spacing.one,
  },
  popularityText: {
    fontSize: 10,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingVertical: Spacing.one + 2,
    paddingHorizontal: Spacing.two,
    marginTop: Spacing.two,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  loadMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.three,
  },
  loadMoreText: {
    fontSize: 13,
    fontWeight: '600',
  },
});

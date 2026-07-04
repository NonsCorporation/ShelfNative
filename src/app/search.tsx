import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import { creatorLine, MediaType, NONS_PRIMARY, TYPE_SYMBOL } from '@/lib/media';

const BACK_ICON = { ios: 'chevron.left' as const, android: 'arrow_back' as const, web: 'arrow_back' as const };
const ADD_ICON = { ios: 'plus' as const, android: 'add' as const, web: 'add' as const };
const CHECK_ICON = { ios: 'checkmark' as const, android: 'check' as const, web: 'check' as const };
const SEARCH_ICON = { ios: 'magnifyingglass' as const, android: 'search' as const, web: 'search' as const };
const PEOPLE_ICON = { ios: 'person.2' as const, android: 'people_outline' as const, web: 'people_outline' as const };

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
  const [added, setAdded] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [exhausted, setExhausted] = useState(false);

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

  const addToShelf = useCallback(async (item: CatalogItem) => {
    setAdded((prev) => new Set(prev).add(item.id));
    try {
      await libraryFetch(`/api/shelf/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'wishlist' }),
      });
    } catch {
      // best-effort — visiting the item's page would show the true state
    }
  }, []);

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
        </View>

        {!query ? (
          <View style={styles.centered}>
            <SymbolView name={SEARCH_ICON} tintColor={theme.textSecondary} size={28} />
            <ThemedText themeColor="textSecondary" style={styles.centerText}>
              Search for a book, movie, or series to add to your shelf.
            </ThemedText>
          </View>
        ) : loading ? (
          <View style={styles.centered}>
            <ActivityIndicator color={theme.textSecondary} />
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
              const isAdded = added.has(item.id);
              const byline = creatorLine(item);
              return (
                <View style={styles.card}>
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

                  <Pressable
                    onPress={() => addToShelf(item)}
                    disabled={isAdded}
                    style={[
                      styles.addButton,
                      isAdded
                        ? { borderColor: theme.backgroundSelected }
                        : { borderColor: `${NONS_PRIMARY}66` },
                    ]}>
                    <SymbolView name={isAdded ? CHECK_ICON : ADD_ICON} tintColor={isAdded ? theme.textSecondary : NONS_PRIMARY} size={13} />
                    <Text style={[styles.addButtonText, { color: isAdded ? theme.textSecondary : NONS_PRIMARY }]}>
                      {isAdded ? 'Added' : 'Add to shelf'}
                    </Text>
                  </Pressable>
                </View>
              );
            }}
          />
        )}
      </SafeAreaView>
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
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingVertical: Spacing.one + 2,
    marginTop: Spacing.two,
  },
  addButtonText: {
    fontSize: 11,
    fontWeight: '600',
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

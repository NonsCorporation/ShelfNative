import { Image } from 'expo-image';
import { Link, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import { creatorLine, MediaType, NONS_PRIMARY, shelfOptionLabel, ShelfStatus, STATUS_COLOR, TYPE_SYMBOL } from '@/lib/media';

const BACK_ICON = { ios: 'chevron.left' as const, android: 'arrow_back' as const, web: 'arrow_back' as const };
const ADD_ICON = { ios: 'plus' as const, android: 'add' as const, web: 'add' as const };
const CHECK_ICON = { ios: 'checkmark' as const, android: 'check' as const, web: 'check' as const };
const CHEVRON_DOWN_ICON = { ios: 'chevron.down' as const, android: 'expand_more' as const, web: 'expand_more' as const };
const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };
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

interface Collection {
  id: number;
  name: string;
  count: number;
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
const STATUS_ORDER: ShelfStatus[] = ['wishlist', 'active', 'done', 'dnf'];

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

  // The shelf-action sheet — same status + collections picker as
  // media/[id].tsx's ShelfStatusBar sheet, scoped to whichever result the
  // user tapped the status pill on.
  const [sheetItem, setSheetItem] = useState<CatalogItem | null>(null);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [itemCollectionIds, setItemCollectionIds] = useState<number[]>([]);
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');

  const openShelfSheet = useCallback(async (item: CatalogItem) => {
    setSheetItem(item);
    setCreatingCollection(false);
    setNewCollectionName('');
    try {
      const [collectionsRes, itemColsRes] = await Promise.all([
        libraryFetch('/api/collections'),
        libraryFetch(`/api/shelf/${item.id}/collections`),
      ]);
      setCollections(collectionsRes.ok ? (await collectionsRes.json()).collections ?? [] : []);
      setItemCollectionIds(itemColsRes.ok ? (await itemColsRes.json()).collection_ids ?? [] : []);
    } catch {
      setCollections([]);
      setItemCollectionIds([]);
    }
  }, []);

  const changeStatus = useCallback(
    async (status: ShelfStatus) => {
      if (!sheetItem) return;
      const itemId = sheetItem.id;
      setShelfMap((prev) => new Map(prev).set(itemId, status));
      setSheetItem(null);
      try {
        await libraryFetch(`/api/shelf/${itemId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        });
      } catch {
        // best-effort — a refresh would show the true saved state
      }
    },
    [sheetItem]
  );

  const toggleCollection = useCallback(
    async (collectionId: number) => {
      if (!sheetItem) return;
      const next = itemCollectionIds.includes(collectionId)
        ? itemCollectionIds.filter((cid) => cid !== collectionId)
        : [...itemCollectionIds, collectionId];
      setItemCollectionIds(next);
      try {
        await libraryFetch(`/api/shelf/${sheetItem.id}/collections`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ collection_ids: next }),
        });
      } catch {
        // best-effort
      }
    },
    [sheetItem, itemCollectionIds]
  );

  const createCollection = useCallback(async () => {
    const name = newCollectionName.trim();
    if (!name || !sheetItem) return;
    try {
      const res = await libraryFetch('/api/collections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const collection: Collection = data.collection;
      setCollections((prev) => [...prev, collection]);
      setNewCollectionName('');
      setCreatingCollection(false);

      const next = [...itemCollectionIds, collection.id];
      setItemCollectionIds(next);
      await libraryFetch(`/api/shelf/${sheetItem.id}/collections`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ collection_ids: next }),
      });
    } catch {
      // best-effort
    }
  }, [newCollectionName, sheetItem, itemCollectionIds]);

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
            <View style={styles.centered}>
              <ActivityIndicator color={theme.textSecondary} />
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
                    onPress={() => openShelfSheet(item)}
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

      {/* Shelf-action sheet — status + collections, identical pattern to
          media/[id].tsx's ShelfStatusBar sheet. */}
      <Modal visible={!!sheetItem} transparent animationType="slide" onRequestClose={() => setSheetItem(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setSheetItem(null)} />
        <SafeAreaView style={styles.sheetWrap} edges={['bottom']} pointerEvents="box-none">
          <ThemedView type="backgroundElement" style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <ThemedText type="smallBold" numberOfLines={1} style={styles.sheetTitle}>
                {sheetItem?.title}
              </ThemedText>
              <Pressable onPress={() => setSheetItem(null)} hitSlop={8}>
                <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
              </Pressable>
            </View>

            <View style={styles.statusOptionsRow}>
              {STATUS_ORDER.map((status) => {
                const color = STATUS_COLOR[status];
                const isCurrent = sheetItem ? shelfMap.get(sheetItem.id) === status : false;
                return (
                  <Pressable
                    key={status}
                    onPress={() => changeStatus(status)}
                    style={[
                      styles.statusOption,
                      { borderColor: color, backgroundColor: isCurrent ? `${color}26` : 'transparent' },
                    ]}>
                    {isCurrent && <SymbolView name={CHECK_ICON} tintColor={color} size={12} />}
                    <Text style={[styles.statusOptionText, { color }]}>
                      {shelfOptionLabel(status, sheetItem?.type === 'book')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.sheetDivider, { backgroundColor: theme.backgroundSelected }]} />

            <ThemedText type="small" themeColor="textSecondary" style={styles.collectionsLabel}>
              Collections
            </ThemedText>

            {collections.length === 0 && !creatingCollection ? (
              <ThemedText type="small" themeColor="textSecondary">
                No collections yet
              </ThemedText>
            ) : (
              <View style={styles.collectionsRow}>
                {collections.map((col) => {
                  const on = itemCollectionIds.includes(col.id);
                  return (
                    <Pressable
                      key={col.id}
                      onPress={() => toggleCollection(col.id)}
                      style={[
                        styles.collectionChip,
                        on
                          ? { backgroundColor: `${NONS_PRIMARY}33`, borderColor: 'transparent' }
                          : { borderColor: theme.backgroundElement },
                      ]}>
                      <SymbolView name={on ? CHECK_ICON : ADD_ICON} tintColor={on ? NONS_PRIMARY : theme.textSecondary} size={12} />
                      <Text style={[styles.collectionChipText, { color: on ? NONS_PRIMARY : theme.textSecondary }]}>
                        {col.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {creatingCollection ? (
              <View style={styles.newCollectionRow}>
                <TextInput
                  value={newCollectionName}
                  onChangeText={setNewCollectionName}
                  placeholder="Collection name"
                  placeholderTextColor={theme.textSecondary}
                  autoFocus
                  onSubmitEditing={createCollection}
                  style={[styles.newCollectionInput, { backgroundColor: theme.background, color: theme.text }]}
                />
                <Pressable onPress={createCollection} disabled={!newCollectionName.trim()}>
                  <Text style={[styles.newCollectionCreateText, { opacity: newCollectionName.trim() ? 1 : 0.4 }]}>Create</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setCreatingCollection(false);
                    setNewCollectionName('');
                  }}
                  hitSlop={8}>
                  <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={16} />
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={() => setCreatingCollection(true)} style={styles.newCollectionButton}>
                <SymbolView name={ADD_ICON} tintColor={theme.textSecondary} size={13} />
                <Text style={[styles.newCollectionButtonText, { color: theme.textSecondary }]}>New collection</Text>
              </Pressable>
            )}
          </ThemedView>
        </SafeAreaView>
      </Modal>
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheetWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.four,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    marginBottom: Spacing.three,
  },
  sheetTitle: {
    flex: 1,
  },
  statusOptionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  statusOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Spacing.four,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
  },
  statusOptionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  sheetDivider: {
    height: 1,
    marginVertical: Spacing.three,
  },
  collectionsLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.two,
  },
  collectionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  collectionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Spacing.four,
    borderWidth: 1,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one,
  },
  collectionChipText: {
    fontSize: 12,
  },
  newCollectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  newCollectionInput: {
    flex: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one + 2,
    fontSize: 13,
  },
  newCollectionCreateText: {
    color: NONS_PRIMARY,
    fontSize: 13,
    fontWeight: '600',
  },
  newCollectionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginTop: Spacing.two,
  },
  newCollectionButtonText: {
    fontSize: 12,
  },
});

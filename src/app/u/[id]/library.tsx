import { Image } from 'expo-image';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MediaGridSkeleton, MediaRowSkeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import { creatorLine, MediaType, statusLabel, STATUS_COLOR, TYPE_SYMBOL } from '@/lib/media';
import { Collection, collectionService } from '@/services/collectionService';
import { fetchPublicProfile } from '@/services/userService';

const BACK_ICON = { ios: 'chevron.left' as const, android: 'arrow_back' as const, web: 'arrow_back' as const };
const ALL_SHELVES_ICON = { ios: 'square.stack' as const, android: 'layers' as const, web: 'layers' as const };
const CHEVRON_DOWN_ICON = { ios: 'chevron.down' as const, android: 'expand_more' as const, web: 'expand_more' as const };
const CHECK_ICON = { ios: 'checkmark' as const, android: 'check' as const, web: 'check' as const };
const SORT_ASC_ICON = { ios: 'arrow.up' as const, android: 'arrow_upward' as const, web: 'arrow_upward' as const };
const SORT_DESC_ICON = { ios: 'arrow.down' as const, android: 'arrow_downward' as const, web: 'arrow_downward' as const };
const CHEVRON_UP_ICON = { ios: 'chevron.up' as const, android: 'expand_less' as const, web: 'expand_less' as const };
const FOLDER_ICON = { ios: 'folder' as const, android: 'folder' as const, web: 'folder' as const };
const RATED_ICON = { ios: 'star' as const, android: 'star' as const, web: 'star' as const };
const REVIEWED_ICON = { ios: 'bubble.left' as const, android: 'chat_bubble' as const, web: 'chat_bubble' as const };
const GRID_VIEW_ICON = { ios: 'square.grid.2x2' as const, android: 'grid_view' as const, web: 'grid_view' as const };
const LIST_VIEW_ICON = { ios: 'list.bullet' as const, android: 'view_list' as const, web: 'view_list' as const };

type ShelfStatus = 'wishlist' | 'active' | 'done' | 'dnf';
type SortKey = 'added' | 'rating' | 'title' | 'year' | 'finished';

interface Media {
  id: number;
  type: MediaType;
  title: string;
  author?: string;
  director?: string;
  year?: number;
  cover_url?: string;
}

interface ShelfItem {
  id: number;
  media_id: number;
  status: ShelfStatus;
  media: Media;
  edition?: { cover_url?: string; title?: string };
}

const STATUS_OPTIONS: { value: ShelfStatus; label: string }[] = [
  { value: 'wishlist', label: 'Want to' },
  { value: 'active', label: 'In progress' },
  { value: 'done', label: 'Done' },
  { value: 'dnf', label: 'Did not finish' },
];

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'added', label: 'Recently added' },
  { value: 'rating', label: 'Rating' },
  { value: 'title', label: 'Title' },
  { value: 'year', label: 'Year' },
  { value: 'finished', label: 'Finished' },
];

const PAGE_SIZE = 24;

function Chip({
  label,
  count,
  selected,
  onPress,
  leading,
  trailing,
}: {
  label: string;
  count?: number;
  selected: boolean;
  onPress: () => void;
  leading?: ReactNode;
  // Rendered inside the pill after the count — e.g. the expand chevron on a
  // collection that has subfolders. A nested Pressable still gets its own
  // taps in RN's touch handling, so it doesn't fire the chip's onPress.
  trailing?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? theme.backgroundSelected : 'transparent',
          borderColor: selected ? theme.backgroundSelected : theme.backgroundElement,
        },
      ]}>
      {leading}
      <Text
        numberOfLines={1}
        style={[styles.chipText, { color: selected ? theme.text : theme.textSecondary, fontWeight: selected ? '700' : '500' }]}>
        {label}
      </Text>
      {typeof count === 'number' && <Text style={[styles.chipCount, { color: theme.textSecondary }]}>{count}</Text>}
      {trailing}
    </Pressable>
  );
}

type ColNode = Collection & { children: ColNode[] };

// Builds a folder tree from a flat collection list. A collection whose parent
// isn't present surfaces as a root itself rather than disappearing. Same as
// the Library tab's own buildCollectionTree.
function buildCollectionTree(cols: Collection[]): ColNode[] {
  const byId = new Map<number, ColNode>();
  cols.forEach((c) => byId.set(c.id, { ...c, children: [] }));
  const roots: ColNode[] = [];
  byId.forEach((node) => {
    const parent = node.parent_id != null ? byId.get(node.parent_id) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  });
  return roots;
}

// One nested level of the collection tree: a chip row for `nodes`, plus — for
// any expanded one — its children directly underneath, indented a step
// further. Read-only counterpart of the Library tab's CollectionChipRow (no
// manage gear, since these are someone else's collections).
function CollectionChipRow({
  nodes,
  depth,
  activeId,
  expandedIds,
  onToggleExpand,
  onSelect,
  theme,
}: {
  nodes: ColNode[];
  depth: number;
  activeId: number | null;
  expandedIds: Set<number>;
  onToggleExpand: (id: number) => void;
  onSelect: (id: number) => void;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.chipRow, { paddingLeft: depth * Spacing.four }]}>
        {nodes.map((node) => {
          const hasChildren = node.children.length > 0;
          const expanded = expandedIds.has(node.id);
          return (
            <Chip
              key={node.id}
              label={node.name}
              count={node.count}
              selected={activeId === node.id}
              onPress={() => onSelect(node.id)}
              leading={
                <SymbolView name={FOLDER_ICON} tintColor={activeId === node.id ? theme.text : theme.textSecondary} size={13} />
              }
              trailing={
                hasChildren ? (
                  <Pressable onPress={() => onToggleExpand(node.id)} hitSlop={8} style={styles.chipExpandButton}>
                    <SymbolView
                      name={expanded ? CHEVRON_UP_ICON : CHEVRON_DOWN_ICON}
                      tintColor={theme.textSecondary}
                      size={11}
                    />
                  </Pressable>
                ) : undefined
              }
            />
          );
        })}
      </ScrollView>
      {nodes.map(
        (node) =>
          expandedIds.has(node.id) &&
          node.children.length > 0 && (
            <CollectionChipRow
              key={node.id}
              nodes={node.children}
              depth={depth + 1}
              activeId={activeId}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
              onSelect={onSelect}
              theme={theme}
            />
          )
      )}
    </>
  );
}

function IconToggle({ icon, selected, onPress }: { icon: SymbolViewProps['name']; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.iconToggle,
        {
          backgroundColor: selected ? theme.backgroundSelected : 'transparent',
          borderColor: selected ? theme.backgroundSelected : theme.backgroundElement,
        },
      ]}>
      <SymbolView name={icon} tintColor={selected ? theme.text : theme.textSecondary} size={16} />
    </Pressable>
  );
}

// Port of nons-library's /u/[id]/library screen — a read-only, Goodreads-
// style view of another user's (or your own) full shelf, filterable/
// sortable server-side via nons-library-server's GET /api/users/:id/shelf.
// Carries the same browsing controls as the "Mine" Library tab
// ((tabs)/library.tsx) — search, status, collections (as a folder tree),
// type/rated/reviewed filters, sort, and a grid/list toggle. What it drops is
// the *editing*: no creating, renaming, reparenting or deleting collections,
// since those only make sense on your own shelf. Their collections come from
// GET /api/users/:id/collections, which the server gates behind the same
// privacy setting as the shelf itself.
//
// Lists aren't shown here: the server exposes a single list publicly
// (GET /api/lists/:id) but has no "this user's lists" endpoint to enumerate.
export default function UserLibraryScreen() {
  const { id: routeId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { user: authUser } = useAuth();

  const [userId, setUserId] = useState<number | null>(null);
  const [handle, setHandle] = useState<string>('');
  const [resolving, setResolving] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setResolving(true);
      if (authUser && routeId === authUser.username) {
        if (!cancelled) {
          setUserId(Number(authUser.id));
          setHandle(authUser.username);
          setResolving(false);
        }
        return;
      }
      if (!routeId) {
        if (!cancelled) setResolving(false);
        return;
      }
      const p = await fetchPublicProfile(routeId);
      if (cancelled) return;
      if (p) {
        setUserId(p.id);
        setHandle(p.username);
      }
      setResolving(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [authUser, routeId]);

  const [items, setItems] = useState<ShelfItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setQuery(queryInput), 300);
    return () => clearTimeout(id);
  }, [queryInput]);

  const [selectedTypes, setSelectedTypes] = useState<Set<MediaType>>(new Set());
  const [statusFilter, setStatusFilter] = useState<'all' | ShelfStatus>('all');
  const [ratedOnly, setRatedOnly] = useState(false);
  const [reviewedOnly, setReviewedOnly] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('added');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [view, setView] = useState<'grid' | 'list'>('grid');

  // This user's collections, browsable the same way as your own on the
  // Library tab — read-only here (no create/rename/delete/reparent), since
  // those only make sense on your own shelf. Served by
  // GET /api/users/:id/collections and gated by their shelf privacy.
  const [collections, setCollections] = useState<Collection[]>([]);
  const [collectionId, setCollectionId] = useState<number | null>(null);
  const [expandedCollectionIds, setExpandedCollectionIds] = useState<Set<number>>(new Set());
  const toggleCollectionExpanded = useCallback((id: number) => {
    setExpandedCollectionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const collectionTree = useMemo(() => buildCollectionTree(collections), [collections]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    collectionService.listUserCollections(userId).then((cols) => {
      if (!cancelled) setCollections(cols);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const toggleType = useCallback((type: MediaType) => {
    setSelectedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  }, []);

  const buildParams = useCallback(
    (offset: number) => {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (selectedTypes.size > 0) params.set('type', [...selectedTypes].join(','));
      if (collectionId !== null) params.set('collection_id', String(collectionId));
      if (query.trim()) params.set('q', query.trim());
      if (ratedOnly) params.set('rated_only', '1');
      if (reviewedOnly) params.set('reviewed_only', '1');
      params.set('sort', sortKey);
      params.set('dir', sortDir);
      return params;
    },
    [statusFilter, selectedTypes, collectionId, query, ratedOnly, reviewedOnly, sortKey, sortDir]
  );

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await libraryFetch(`/api/users/${userId}/shelf?${buildParams(0)}`);
      if (!res.ok) throw new Error(`request failed (${res.status})`);
      const data = await res.json();
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
      setError(null);
    } catch {
      setError("Couldn't load this library");
    }
  }, [userId, buildParams]);

  const loadMore = useCallback(async () => {
    if (!userId || loadingMore || !items || items.length >= total) return;
    setLoadingMore(true);
    try {
      const res = await libraryFetch(`/api/users/${userId}/shelf?${buildParams(items.length)}`);
      if (res.ok) {
        const data = await res.json();
        setItems((prev) => [...(prev ?? []), ...(data.items ?? [])]);
        setTotal(data.total ?? total);
      }
    } finally {
      setLoadingMore(false);
    }
  }, [userId, loadingMore, items, total, buildParams]);

  useEffect(() => {
    if (userId) {
      (async () => {
        await load();
      })();
    }
  }, [userId, load]);

  if (resolving) {
    return (
      <ThemedView style={styles.container}>
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
          <View style={styles.centered}>
            <ThemedText themeColor="textSecondary">Loading…</ThemedText>
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  if (!userId) {
    return (
      <ThemedView style={styles.container}>
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
          <Pressable onPress={() => router.back()} style={styles.backButton} hitSlop={12}>
            <SymbolView name={BACK_ICON} tintColor={theme.text} size={20} />
          </Pressable>
          <View style={styles.centered}>
            <ThemedText themeColor="textSecondary">User not found</ThemedText>
          </View>
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <FlatList
          // Re-keyed on view: FlatList can't change numColumns on an existing
          // instance, so it has to remount when switching grid/list.
          key={view}
          data={items ?? []}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          numColumns={view === 'grid' ? 2 : 1}
          keyExtractor={(item) => String(item.id)}
          style={styles.list}
          contentContainerStyle={[styles.listContent, { paddingBottom: BottomTabInset + Spacing.three }]}
          columnWrapperStyle={view === 'grid' ? styles.columnWrapper : undefined}
          ListHeaderComponent={
            <View style={styles.toolbar}>
              <View style={styles.titleRow}>
                <Pressable onPress={() => router.back()} hitSlop={12}>
                  <SymbolView name={BACK_ICON} tintColor={theme.text} size={20} />
                </Pressable>
                <ThemedText type="subtitle" style={styles.title}>
                  @{handle}&apos;s library
                </ThemedText>
              </View>

              <TextInput
                value={queryInput}
                onChangeText={setQueryInput}
                placeholder="Search this library"
                placeholderTextColor={theme.textSecondary}
                style={[styles.searchInput, { backgroundColor: theme.backgroundElement, color: theme.text }]}
              />

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                <Chip
                  label="All"
                  selected={statusFilter === 'all'}
                  onPress={() => setStatusFilter('all')}
                  leading={<SymbolView name={ALL_SHELVES_ICON} tintColor={statusFilter === 'all' ? theme.text : theme.textSecondary} size={13} />}
                />
                {STATUS_OPTIONS.map((opt) => (
                  <Chip
                    key={opt.value}
                    label={opt.label}
                    selected={statusFilter === opt.value}
                    onPress={() => setStatusFilter(opt.value)}
                    leading={<View style={[styles.statusDot, { backgroundColor: STATUS_COLOR[opt.value] }]} />}
                  />
                ))}
              </ScrollView>

              {/* Their collections — same chip tree as the Library tab, minus
                  the manage gear and "New collection" (read-only here). */}
              {collections.length > 0 && (
                <>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                    <Chip label="All" selected={collectionId === null} onPress={() => setCollectionId(null)} />
                    {collectionTree.map((node) => {
                      const hasChildren = node.children.length > 0;
                      const expanded = expandedCollectionIds.has(node.id);
                      return (
                        <Chip
                          key={node.id}
                          label={node.name}
                          count={node.count}
                          selected={collectionId === node.id}
                          onPress={() => setCollectionId(node.id)}
                          leading={
                            <SymbolView
                              name={FOLDER_ICON}
                              tintColor={collectionId === node.id ? theme.text : theme.textSecondary}
                              size={13}
                            />
                          }
                          trailing={
                            hasChildren ? (
                              <Pressable
                                onPress={() => toggleCollectionExpanded(node.id)}
                                hitSlop={8}
                                style={styles.chipExpandButton}>
                                <SymbolView
                                  name={expanded ? CHEVRON_UP_ICON : CHEVRON_DOWN_ICON}
                                  tintColor={theme.textSecondary}
                                  size={11}
                                />
                              </Pressable>
                            ) : undefined
                          }
                        />
                      );
                    })}
                  </ScrollView>

                  {/* Subfolder rows — one per expanded collection, indented a
                      step further each time it recurses. */}
                  {collectionTree.map(
                    (node) =>
                      expandedCollectionIds.has(node.id) &&
                      node.children.length > 0 && (
                        <CollectionChipRow
                          key={node.id}
                          nodes={node.children}
                          depth={1}
                          activeId={collectionId}
                          expandedIds={expandedCollectionIds}
                          onToggleExpand={toggleCollectionExpanded}
                          onSelect={setCollectionId}
                          theme={theme}
                        />
                      )
                  )}
                </>
              )}

              <View style={styles.iconToggleRow}>
                <IconToggle icon={TYPE_SYMBOL.book} selected={selectedTypes.has('book')} onPress={() => toggleType('book')} />
                <IconToggle icon={TYPE_SYMBOL.movie} selected={selectedTypes.has('movie')} onPress={() => toggleType('movie')} />
                <IconToggle icon={TYPE_SYMBOL.series} selected={selectedTypes.has('series')} onPress={() => toggleType('series')} />
                <View style={[styles.iconToggleDivider, { backgroundColor: theme.backgroundElement }]} />
                <IconToggle icon={REVIEWED_ICON} selected={reviewedOnly} onPress={() => setReviewedOnly((v) => !v)} />
                <IconToggle icon={RATED_ICON} selected={ratedOnly} onPress={() => setRatedOnly((v) => !v)} />
              </View>

              <View style={styles.sortRow}>
                <Pressable onPress={() => setSortMenuOpen(true)} style={[styles.sortButton, { borderColor: theme.backgroundElement }]}>
                  <Text style={[styles.sortButtonText, { color: theme.text }]}>{SORT_OPTIONS.find((o) => o.value === sortKey)?.label}</Text>
                  <SymbolView name={CHEVRON_DOWN_ICON} tintColor={theme.textSecondary} size={14} />
                </Pressable>
                <Pressable
                  onPress={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  style={[styles.sortDirButton, { backgroundColor: theme.backgroundElement }]}>
                  <SymbolView name={sortDir === 'asc' ? SORT_ASC_ICON : SORT_DESC_ICON} tintColor={theme.text} size={16} />
                </Pressable>

                <View style={[styles.viewToggleGroup, { borderColor: theme.backgroundElement }]}>
                  <Pressable
                    onPress={() => setView('grid')}
                    style={[styles.viewToggleButton, view === 'grid' && { backgroundColor: theme.backgroundSelected }]}>
                    <SymbolView name={GRID_VIEW_ICON} tintColor={view === 'grid' ? theme.text : theme.textSecondary} size={16} />
                  </Pressable>
                  <Pressable
                    onPress={() => setView('list')}
                    style={[styles.viewToggleButton, view === 'list' && { backgroundColor: theme.backgroundSelected }]}>
                    <SymbolView name={LIST_VIEW_ICON} tintColor={view === 'list' ? theme.text : theme.textSecondary} size={16} />
                  </Pressable>
                </View>
              </View>
            </View>
          }
          ListEmptyComponent={
            items === null ? (
              error ? (
                <ThemedText themeColor="textSecondary" style={styles.centerText}>
                  {error}
                </ThemedText>
              ) : // Ghosts in the shape of whichever view is active.
              view === 'grid' ? (
                <MediaGridSkeleton count={6} />
              ) : (
                <View>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <MediaRowSkeleton key={i} />
                  ))}
                </View>
              )
            ) : (
              <ThemedText themeColor="textSecondary" style={styles.centerText}>
                Nothing here yet.
              </ThemedText>
            )
          }
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator style={styles.footerText} color={theme.textSecondary} />
            ) : items && items.length < total ? (
              <ThemedText themeColor="textSecondary" style={styles.footerText}>
                Showing {items.length} of {total}
              </ThemedText>
            ) : null
          }
          renderItem={({ item }) => {
            const coverUrl = item.edition?.cover_url || item.media.cover_url;
            const title = item.edition?.title || item.media.title;

            if (view === 'list') {
              return (
                <Link href={{ pathname: '/media/[id]', params: { id: String(item.media_id) } }} asChild>
                  <Pressable>
                    <ThemedView type="backgroundElement" style={[styles.listCard, { borderColor: theme.backgroundSelected }]}>
                      <Image
                        source={coverUrl ? { uri: coverUrl } : undefined}
                        style={[styles.listCover, { backgroundColor: theme.backgroundSelected }]}
                        contentFit="cover"
                      />
                      <View style={styles.listCardBody}>
                        <View style={[styles.listStatusPill, { backgroundColor: `${STATUS_COLOR[item.status]}22` }]}>
                          <Text style={[styles.listStatusPillText, { color: STATUS_COLOR[item.status] }]}>
                            {statusLabel(item.status, item.media.type)}
                          </Text>
                        </View>
                        <ThemedText type="smallBold" numberOfLines={1}>
                          {title}
                        </ThemedText>
                        {creatorLine(item.media) && (
                          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                            {creatorLine(item.media)}
                          </ThemedText>
                        )}
                      </View>
                      <SymbolView name={TYPE_SYMBOL[item.media.type]} tintColor={theme.textSecondary} size={14} />
                    </ThemedView>
                  </Pressable>
                </Link>
              );
            }

            return (
              <Link href={{ pathname: '/media/[id]', params: { id: String(item.media_id) } }} asChild>
                <Pressable style={styles.cardWrap}>
                  <ThemedView type="backgroundElement" style={styles.card}>
                    <View style={styles.coverWrap}>
                      <Image
                        source={coverUrl ? { uri: coverUrl } : undefined}
                        style={[styles.cover, { backgroundColor: theme.backgroundSelected }]}
                        contentFit="cover"
                      />
                      <View style={[styles.statusBadge, { backgroundColor: `${STATUS_COLOR[item.status]}d0` }]}>
                        <Text style={styles.statusBadgeText}>{statusLabel(item.status, item.media.type)}</Text>
                      </View>
                      <View style={styles.typeBadge}>
                        <SymbolView name={TYPE_SYMBOL[item.media.type]} tintColor="#ffffff" size={14} />
                      </View>
                    </View>
                    <View style={styles.cardBody}>
                      <ThemedText type="smallBold" numberOfLines={2} style={styles.cardTitle}>
                        {title}
                      </ThemedText>
                      {creatorLine(item.media) && (
                        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                          {creatorLine(item.media)}
                        </ThemedText>
                      )}
                    </View>
                  </ThemedView>
                </Pressable>
              </Link>
            );
          }}
        />
      </SafeAreaView>

      <Modal visible={sortMenuOpen} transparent animationType="slide" onRequestClose={() => setSortMenuOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setSortMenuOpen(false)} />
        <SafeAreaView style={styles.sortSheetWrap} edges={['bottom']} pointerEvents="box-none">
          <ThemedView type="backgroundElement" style={styles.sortSheet}>
            <View style={[styles.sortSheetHandle, { backgroundColor: theme.backgroundSelected }]} />
            {SORT_OPTIONS.map((opt) => (
              <Pressable
                key={opt.value}
                onPress={() => {
                  setSortKey(opt.value);
                  setSortMenuOpen(false);
                }}
                style={styles.sortSheetRow}>
                <ThemedText style={{ fontWeight: sortKey === opt.value ? '700' : '400' }}>{opt.label}</ThemedText>
                {sortKey === opt.value && <SymbolView name={CHECK_ICON} tintColor={theme.text} size={16} />}
              </Pressable>
            ))}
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
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButton: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.one,
  },
  list: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  listContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.three,
  },
  columnWrapper: {
    gap: Spacing.three,
  },
  listCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Spacing.two,
    borderWidth: 1,
    padding: Spacing.two,
    marginBottom: Spacing.two,
  },
  listCover: {
    width: 44,
    aspectRatio: 2 / 3,
    borderRadius: Spacing.one,
  },
  listCardBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  listStatusPill: {
    alignSelf: 'flex-start',
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 1,
  },
  listStatusPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  toolbar: {
    gap: Spacing.three,
    paddingBottom: Spacing.four,
    paddingTop: Spacing.two,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    flexShrink: 1,
  },
  centerText: {
    textAlign: 'center',
    paddingVertical: Spacing.four,
  },
  footerText: {
    textAlign: 'center',
    fontSize: 12,
    paddingVertical: Spacing.three,
  },
  searchInput: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 14,
  },
  chipRow: {
    gap: Spacing.two,
    paddingRight: Spacing.three,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Spacing.four,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
  },
  chipText: {
    fontSize: 13,
  },
  chipCount: {
    fontSize: 11,
  },
  chipExpandButton: {
    paddingLeft: Spacing.one,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  iconToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  iconToggle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconToggleDivider: {
    width: 1,
    height: 20,
    marginHorizontal: Spacing.one,
  },
  viewToggleGroup: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: Spacing.two,
    overflow: 'hidden',
    marginLeft: 'auto',
  },
  viewToggleButton: {
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one + 2,
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  sortButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Spacing.three,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  sortButtonText: {
    fontSize: 14,
  },
  sortDirButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sortSheetWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  sortSheet: {
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
  },
  sortSheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: Spacing.two,
  },
  sortSheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  cardWrap: {
    flex: 1,
  },
  card: {
    borderRadius: Spacing.two,
    overflow: 'hidden',
    marginBottom: Spacing.three,
  },
  coverWrap: {
    width: '100%',
    aspectRatio: 2 / 3,
  },
  cover: {
    width: '100%',
    height: '100%',
  },
  cardBody: {
    padding: Spacing.two,
    gap: Spacing.half,
  },
  cardTitle: {
    lineHeight: 18,
  },
  statusBadge: {
    position: 'absolute',
    top: Spacing.one,
    left: Spacing.one,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
  },
  statusBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '600',
  },
  typeBadge: {
    position: 'absolute',
    top: Spacing.one,
    right: Spacing.one,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

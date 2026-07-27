import { Image } from 'expo-image';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { ReactNode, useCallback, useEffect, useState } from 'react';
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

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import { creatorLine, MediaType, statusLabel, STATUS_COLOR, TYPE_SYMBOL } from '@/lib/media';
import { fetchPublicProfile } from '@/services/userService';

const BACK_ICON = { ios: 'chevron.left' as const, android: 'arrow_back' as const, web: 'arrow_back' as const };
const ALL_SHELVES_ICON = { ios: 'square.stack' as const, android: 'layers' as const, web: 'layers' as const };
const CHEVRON_DOWN_ICON = { ios: 'chevron.down' as const, android: 'expand_more' as const, web: 'expand_more' as const };
const CHECK_ICON = { ios: 'checkmark' as const, android: 'check' as const, web: 'check' as const };
const SORT_ASC_ICON = { ios: 'arrow.up' as const, android: 'arrow_upward' as const, web: 'arrow_upward' as const };
const SORT_DESC_ICON = { ios: 'arrow.down' as const, android: 'arrow_downward' as const, web: 'arrow_downward' as const };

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
  selected,
  onPress,
  leading,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  leading?: ReactNode;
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
    </Pressable>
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
// Trimmed down from the "Mine" Library tab ((tabs)/library.tsx): no collection
// or list creation/editing, since those only make sense on your own shelf.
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
  const [sortKey, setSortKey] = useState<SortKey>('added');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);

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
      if (query.trim()) params.set('q', query.trim());
      params.set('sort', sortKey);
      params.set('dir', sortDir);
      return params;
    },
    [statusFilter, selectedTypes, query, sortKey, sortDir]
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
          data={items ?? []}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          numColumns={2}
          keyExtractor={(item) => String(item.id)}
          style={styles.list}
          contentContainerStyle={[styles.listContent, { paddingBottom: BottomTabInset + Spacing.three }]}
          columnWrapperStyle={styles.columnWrapper}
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

              <View style={styles.iconToggleRow}>
                <IconToggle icon={TYPE_SYMBOL.book} selected={selectedTypes.has('book')} onPress={() => toggleType('book')} />
                <IconToggle icon={TYPE_SYMBOL.movie} selected={selectedTypes.has('movie')} onPress={() => toggleType('movie')} />
                <IconToggle icon={TYPE_SYMBOL.series} selected={selectedTypes.has('series')} onPress={() => toggleType('series')} />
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
              </View>
            </View>
          }
          ListEmptyComponent={
            items === null ? (
              <ThemedText themeColor="textSecondary" style={styles.centerText}>
                {error ?? 'Loading…'}
              </ThemedText>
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
          renderItem={({ item }) => (
            <Link href={{ pathname: '/media/[id]', params: { id: String(item.media_id) } }} asChild>
              <Pressable style={styles.cardWrap}>
                <ThemedView type="backgroundElement" style={styles.card}>
                  <View style={styles.coverWrap}>
                    <Image
                      source={item.edition?.cover_url || item.media.cover_url ? { uri: item.edition?.cover_url || item.media.cover_url } : undefined}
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
                      {item.edition?.title || item.media.title}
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
          )}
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

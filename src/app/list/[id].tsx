import { Image } from 'expo-image';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { MediaRowSkeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useLists } from '@/contexts/list-context';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import { creatorLine, MediaType, NONS_PRIMARY, TYPE_SYMBOL } from '@/lib/media';
import { CuratedListDetail, CuratedListItem, listService, MediaSummary } from '@/services/listService';

const BACK_ICON = { ios: 'chevron.left' as const, android: 'arrow_back' as const, web: 'arrow_back' as const };
const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };
const ADD_ICON = { ios: 'plus' as const, android: 'add' as const, web: 'add' as const };
const TRASH_ICON = { ios: 'trash' as const, android: 'delete' as const, web: 'delete' as const };
const SEARCH_ICON = { ios: 'magnifyingglass' as const, android: 'search' as const, web: 'search' as const };
const LAYERS_ICON = { ios: 'square.stack.3d.up' as const, android: 'layers' as const, web: 'layers' as const };
const BACK_CHEVRON_ICON = { ios: 'chevron.left' as const, android: 'chevron_left' as const, web: 'chevron_left' as const };

// Mirrors nons-library-server's media_model.Media JSON, same shape
// search.tsx's CatalogItem carries — only the fields the "add entry" picker
// actually renders.
interface CatalogItem {
  id: number;
  uuid?: string;
  type: MediaType;
  title: string;
  author?: string;
  director?: string;
  year?: number;
  cover_url?: string;
}

const AVATAR_COLORS = ['#6768ab', '#4A90A4', '#ff7b00', '#39ff9c', '#e0607e', '#3c87f7'];
function avatarColor(seed: number | string): string {
  const s = String(seed);
  let hash = 0;
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts.length > 1 ? (parts[0][0] + parts[1][0]).toUpperCase() : parts[0].slice(0, 2).toUpperCase();
}

// A public, curated list's detail page — mirrors nons-library's
// /list/<uuid> route (src/screens/ListDetail.tsx): a header card (badge,
// inline-editable title/description for the owner, owner avatar + byline),
// a dashed "+ Add entry" affordance opening a search-and-pick sheet, and the
// item rows themselves.
export default function ListDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { updateList, deleteList } = useLists();

  const [list, setList] = useState<CuratedListDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [titleValue, setTitleValue] = useState('');
  const [descValue, setDescValue] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      const data = await listService.getList(id);
      if (cancelled) return;
      if (!data) {
        setError("Couldn't load this list");
        return;
      }
      setList(data);
      setTitleValue(data.title);
      setDescValue(data.description ?? '');
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const isOwner = !!user && !!list && user.username === list.owner_username;

  const commitTitle = useCallback(async () => {
    if (!list) return;
    const title = titleValue.trim();
    if (!title || title === list.title) {
      setTitleValue(list.title);
      return;
    }
    try {
      await updateList(list.id, title, list.description);
      setList((prev) => (prev ? { ...prev, title } : prev));
    } catch {
      setTitleValue(list.title);
    }
  }, [list, titleValue, updateList]);

  const commitDescription = useCallback(async () => {
    if (!list) return;
    const description = descValue.trim();
    if (description === (list.description ?? '')) return;
    try {
      await updateList(list.id, list.title, description);
      setList((prev) => (prev ? { ...prev, description } : prev));
    } catch {
      setDescValue(list.description ?? '');
    }
  }, [list, descValue, updateList]);

  const removeItem = useCallback(
    async (mediaId: number) => {
      if (!list) return;
      setList((prev) => (prev ? { ...prev, items: prev.items.filter((it) => it.media_id !== mediaId) } : prev));
      try {
        await listService.removeListItem(list.id, mediaId);
      } catch {
        // best-effort — a re-open of this screen will show the true state
      }
    },
    [list]
  );

  const confirmDeleteNow = useCallback(async () => {
    if (!list) return;
    setDeleting(true);
    try {
      await deleteList(list.id);
      router.back();
    } catch {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }, [list, deleteList, router]);

  // "Add entry" — a bottom sheet with two steps, the RN translation of
  // nons-library's inline search-then-note panel: search the local catalog,
  // pick a result, optionally attach a note, then addListItem + optimistic
  // append to `list.items`.
  const [addOpen, setAddOpen] = useState(false);
  const [addStep, setAddStep] = useState<'search' | 'note'>('search');
  const [addQueryInput, setAddQueryInput] = useState('');
  const [addQuery, setAddQuery] = useState('');
  const [addResults, setAddResults] = useState<CatalogItem[]>([]);
  const [addLoading, setAddLoading] = useState(false);
  const [addPicked, setAddPicked] = useState<CatalogItem | null>(null);
  const [addNote, setAddNote] = useState('');
  const [addBusy, setAddBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setAddQuery(addQueryInput.trim()), 300);
    return () => clearTimeout(t);
  }, [addQueryInput]);

  useEffect(() => {
    if (!addOpen || addStep !== 'search' || !addQuery) {
      setAddResults([]);
      return;
    }
    let cancelled = false;
    setAddLoading(true);
    (async () => {
      try {
        const res = await libraryFetch(`/api/media?limit=30&q=${encodeURIComponent(addQuery)}`);
        const data = res.ok ? await res.json() : { items: [] };
        if (cancelled) return;
        const existingIds = new Set((list?.items ?? []).map((it) => it.media_id));
        setAddResults(((data.items ?? []) as CatalogItem[]).filter((it) => !existingIds.has(it.id)));
      } catch {
        if (!cancelled) setAddResults([]);
      } finally {
        if (!cancelled) setAddLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [addOpen, addStep, addQuery, list]);

  const closeAddSheet = useCallback(() => {
    setAddOpen(false);
    setAddStep('search');
    setAddQueryInput('');
    setAddQuery('');
    setAddResults([]);
    setAddPicked(null);
    setAddNote('');
  }, []);

  const pickResult = useCallback((item: CatalogItem) => {
    setAddPicked(item);
    setAddNote('');
    setAddStep('note');
  }, []);

  const confirmAdd = useCallback(async () => {
    if (!list || !addPicked) return;
    setAddBusy(true);
    const note = addNote.trim();
    try {
      await listService.addListItem(list.id, addPicked.id, note || undefined);
      const media: MediaSummary = {
        id: addPicked.id,
        uuid: addPicked.uuid,
        type: addPicked.type,
        title: addPicked.title,
        author: addPicked.author,
        director: addPicked.director,
        year: addPicked.year,
        cover_url: addPicked.cover_url,
      };
      const newItem: CuratedListItem = {
        media_id: addPicked.id,
        description: note || undefined,
        created_at: Math.floor(Date.now() / 1000),
        media,
      };
      setList((prev) => (prev ? { ...prev, items: [...prev.items, newItem] } : prev));
      closeAddSheet();
    } catch {
      // best-effort — leave the sheet open on the note step so the user can retry
    } finally {
      setAddBusy(false);
    }
  }, [list, addPicked, addNote, closeAddSheet]);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Pressable onPress={() => router.back()} style={styles.backButton} hitSlop={12}>
          <SymbolView name={BACK_ICON} tintColor={theme.text} size={20} />
        </Pressable>

        {!list ? (
          error ? (
            <View style={styles.centered}>
              <ThemedText themeColor="textSecondary">{error}</ThemedText>
            </View>
          ) : (
            // Ghost rows in the list's own row shape, rather than a bare
            // "Loading…" line that the real content then displaces.
            <View style={styles.listContent}>
              {Array.from({ length: 6 }).map((_, i) => (
                <MediaRowSkeleton key={i} />
              ))}
            </View>
          )
        ) : (
          <FlatList
            style={styles.list}
            contentContainerStyle={styles.listContent}
            data={list.items}
            keyExtractor={(it) => String(it.media_id)}
            ListHeaderComponent={
              <View>
                <ThemedView type="backgroundElement" style={styles.headerCard}>
                  <View style={styles.headerTopRow}>
                    <View style={[styles.badge, { backgroundColor: `${NONS_PRIMARY}22` }]}>
                      <SymbolView name={LAYERS_ICON} tintColor={NONS_PRIMARY} size={11} />
                      <Text style={[styles.badgeText, { color: NONS_PRIMARY }]}>CURATED LIST</Text>
                    </View>
                    {isOwner && (
                      <Pressable onPress={() => setConfirmDelete(true)} hitSlop={8} style={styles.headerIconButton}>
                        <SymbolView name={TRASH_ICON} tintColor="#ff6b6b" size={16} />
                      </Pressable>
                    )}
                  </View>

                  {isOwner ? (
                    <TextInput
                      value={titleValue}
                      onChangeText={setTitleValue}
                      onBlur={commitTitle}
                      onSubmitEditing={commitTitle}
                      style={[styles.titleInput, { color: theme.text }]}
                    />
                  ) : (
                    <ThemedText type="subtitle" style={styles.titleInput}>
                      {list.title}
                    </ThemedText>
                  )}

                  {list.owner_username && (
                    <View style={styles.ownerRow}>
                      {list.owner_avatar_url ? (
                        <Image source={{ uri: list.owner_avatar_url }} style={styles.ownerAvatar} contentFit="cover" />
                      ) : (
                        <View
                          style={[
                            styles.ownerAvatarFallback,
                            { backgroundColor: avatarColor(list.user_id) },
                          ]}>
                          <Text style={styles.ownerAvatarFallbackText}>
                            {initials(list.owner_name || list.owner_username)}
                          </Text>
                        </View>
                      )}
                      <Text style={[styles.ownerName, { color: theme.text }]} numberOfLines={1}>
                        {list.owner_name || list.owner_username}
                      </Text>
                      <ThemedText type="small" themeColor="textSecondary">
                        · {list.items.length} {list.items.length === 1 ? 'item' : 'items'}
                      </ThemedText>
                    </View>
                  )}

                  {isOwner ? (
                    <TextInput
                      value={descValue}
                      onChangeText={setDescValue}
                      onBlur={commitDescription}
                      placeholder="Add a description"
                      placeholderTextColor={theme.textSecondary}
                      multiline
                      style={[styles.descInput, { color: theme.textSecondary }]}
                    />
                  ) : list.description ? (
                    <ThemedText type="small" themeColor="textSecondary" style={styles.descInput}>
                      {list.description}
                    </ThemedText>
                  ) : null}
                </ThemedView>

                {isOwner && (
                  <Pressable
                    onPress={() => setAddOpen(true)}
                    style={[styles.addEntryButton, { borderColor: theme.backgroundElement }]}>
                    <SymbolView name={ADD_ICON} tintColor={theme.textSecondary} size={14} />
                    <Text style={[styles.addEntryText, { color: theme.textSecondary }]}>Add entry</Text>
                  </Pressable>
                )}
              </View>
            }
            ListEmptyComponent={
              <ThemedText themeColor="textSecondary" style={styles.centerText}>
                No entries yet.
              </ThemedText>
            }
            renderItem={({ item }: { item: CuratedListItem }) => (
              <ThemedView type="backgroundElement" style={styles.itemRow}>
                <Link href={{ pathname: '/media/[id]', params: { id: String(item.media_id) } }} asChild>
                  <Pressable style={styles.itemLinkPressable}>
                    <View style={[styles.itemCoverWrap, { backgroundColor: theme.backgroundSelected }]}>
                      <Image
                        source={item.media?.cover_url ? { uri: item.media.cover_url } : undefined}
                        style={styles.itemCover}
                        contentFit="cover"
                      />
                      {item.media && (
                        <View style={styles.itemTypeBadge}>
                          <SymbolView name={TYPE_SYMBOL[item.media.type]} tintColor="#ffffff" size={10} />
                        </View>
                      )}
                    </View>
                    <View style={styles.itemBody}>
                      <ThemedText type="smallBold" numberOfLines={1}>
                        {item.media?.title ?? `#${item.media_id}`}
                      </ThemedText>
                      {item.media && creatorLine(item.media) && (
                        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                          {creatorLine(item.media)}
                        </ThemedText>
                      )}
                      {item.description ? (
                        <ThemedText type="small" themeColor="textSecondary" numberOfLines={2} style={styles.itemNote}>
                          {item.description}
                        </ThemedText>
                      ) : null}
                    </View>
                  </Pressable>
                </Link>
                {isOwner && (
                  <Pressable onPress={() => removeItem(item.media_id)} hitSlop={8} style={styles.itemRemove}>
                    <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={16} />
                  </Pressable>
                )}
              </ThemedView>
            )}
          />
        )}
      </SafeAreaView>

      {/* Add-entry sheet: search step (query the local catalog, excluding
          items already on the list) then a note step (optional per-item
          description before committing the add) — the RN translation of
          nons-library's inline search→pick→note panel. */}
      <Modal visible={addOpen} transparent animationType="slide" onRequestClose={closeAddSheet}>
        <Pressable style={styles.modalBackdrop} onPress={closeAddSheet} />
        <View style={styles.sheetWrap} pointerEvents="box-none">
          <ThemedView type="backgroundElement" style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.three }]}>
            <View style={[styles.sheetHandle, { backgroundColor: theme.backgroundSelected }]} />

            <View style={styles.sheetHeaderRow}>
              {addStep === 'note' ? (
                <Pressable onPress={() => setAddStep('search')} hitSlop={8} style={styles.sheetBackButton}>
                  <SymbolView name={BACK_CHEVRON_ICON} tintColor={theme.textSecondary} size={16} />
                  <ThemedText type="smallBold">Add entry</ThemedText>
                </Pressable>
              ) : (
                <ThemedText type="smallBold">Add entry</ThemedText>
              )}
              <Pressable onPress={closeAddSheet} hitSlop={8}>
                <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
              </Pressable>
            </View>

            {addStep === 'search' ? (
              <>
                <View style={[styles.searchInputRow, { backgroundColor: theme.background }]}>
                  <SymbolView name={SEARCH_ICON} tintColor={theme.textSecondary} size={15} />
                  <TextInput
                    value={addQueryInput}
                    onChangeText={setAddQueryInput}
                    placeholder="Search your catalog"
                    placeholderTextColor={theme.textSecondary}
                    autoFocus
                    style={[styles.searchInput, { color: theme.text }]}
                  />
                </View>

                {addLoading ? (
                  <ActivityIndicator style={styles.addSheetLoading} color={theme.textSecondary} />
                ) : (
                  <FlatList
                    data={addResults}
                    keyExtractor={(it) => String(it.id)}
                    style={styles.addResultsList}
                    keyboardShouldPersistTaps="handled"
                    ListEmptyComponent={
                      addQuery ? (
                        <ThemedText themeColor="textSecondary" style={styles.addEmptyText}>
                          No matches.
                        </ThemedText>
                      ) : null
                    }
                    renderItem={({ item }) => (
                      <Pressable onPress={() => pickResult(item)} style={styles.addResultRow}>
                        <View style={[styles.addResultCoverWrap, { backgroundColor: theme.backgroundSelected }]}>
                          <Image
                            source={item.cover_url ? { uri: item.cover_url } : undefined}
                            style={styles.addResultCover}
                            contentFit="cover"
                          />
                        </View>
                        <View style={styles.itemBody}>
                          <ThemedText type="small" numberOfLines={1}>
                            {item.title}
                          </ThemedText>
                          {creatorLine(item) && (
                            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                              {creatorLine(item)}
                            </ThemedText>
                          )}
                        </View>
                      </Pressable>
                    )}
                  />
                )}
              </>
            ) : (
              addPicked && (
                <View>
                  <View style={styles.addResultRow}>
                    <View style={[styles.addResultCoverWrap, { backgroundColor: theme.backgroundSelected }]}>
                      <Image
                        source={addPicked.cover_url ? { uri: addPicked.cover_url } : undefined}
                        style={styles.addResultCover}
                        contentFit="cover"
                      />
                    </View>
                    <View style={styles.itemBody}>
                      <ThemedText type="smallBold" numberOfLines={1}>
                        {addPicked.title}
                      </ThemedText>
                      {creatorLine(addPicked) && (
                        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                          {creatorLine(addPicked)}
                        </ThemedText>
                      )}
                    </View>
                  </View>

                  <TextInput
                    value={addNote}
                    onChangeText={setAddNote}
                    placeholder="Why does this belong on the list? (optional)"
                    placeholderTextColor={theme.textSecondary}
                    multiline
                    style={[styles.noteInput, { color: theme.text, backgroundColor: theme.background }]}
                  />

                  <Pressable
                    onPress={confirmAdd}
                    disabled={addBusy}
                    style={[styles.confirmAddButton, { backgroundColor: NONS_PRIMARY }]}>
                    {addBusy ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Text style={styles.confirmAddButtonText}>
                        {addNote.trim() ? 'Add to list' : 'Add without a note'}
                      </Text>
                    )}
                  </Pressable>
                </View>
              )
            )}
          </ThemedView>
        </View>
      </Modal>

      <ConfirmDialog
        visible={confirmDelete}
        title="Delete list?"
        message={list ? `"${list.title}" will be permanently deleted. Items stay in your library.` : undefined}
        confirmText="Delete"
        busy={deleting}
        onConfirm={confirmDeleteNow}
        onCancel={() => setConfirmDelete(false)}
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
  backButton: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.one,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: {
    textAlign: 'center',
    paddingVertical: Spacing.five,
  },
  list: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  listContent: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.five,
    gap: Spacing.two,
  },
  headerCard: {
    borderRadius: Spacing.three,
    padding: Spacing.four,
    gap: Spacing.one,
    marginBottom: Spacing.two,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.half,
    alignSelf: 'flex-start',
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 3,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  headerIconButton: {
    padding: Spacing.one,
  },
  titleInput: {
    fontSize: 26,
    fontWeight: '700',
    paddingVertical: Spacing.one,
  },
  ownerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingTop: 2,
  },
  ownerAvatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  ownerAvatarFallback: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ownerAvatarFallbackText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#ffffff',
  },
  ownerName: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  descInput: {
    fontSize: 14,
    paddingVertical: Spacing.one,
  },
  addEntryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: Spacing.three,
    paddingVertical: Spacing.two,
    marginBottom: Spacing.two,
  },
  addEntryText: {
    fontSize: 13,
    fontWeight: '600',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.three,
    padding: Spacing.two,
  },
  itemLinkPressable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  itemCoverWrap: {
    position: 'relative',
    width: 48,
    height: 72,
    borderRadius: Spacing.one,
    overflow: 'hidden',
  },
  itemCover: {
    width: '100%',
    height: '100%',
  },
  itemTypeBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 8,
    padding: 3,
  },
  itemBody: {
    flex: 1,
    gap: 2,
  },
  itemNote: {
    fontStyle: 'italic',
  },
  itemRemove: {
    padding: Spacing.two,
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
    maxHeight: '85%',
  },
  sheet: {
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: Spacing.two,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.three,
  },
  sheetBackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  searchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    marginBottom: Spacing.two,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: Spacing.two,
  },
  addSheetLoading: {
    paddingVertical: Spacing.five,
  },
  addResultsList: {
    maxHeight: 360,
  },
  addEmptyText: {
    textAlign: 'center',
    paddingVertical: Spacing.four,
  },
  addResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  addResultCoverWrap: {
    width: 40,
    height: 56,
    borderRadius: Spacing.one,
    overflow: 'hidden',
  },
  addResultCover: {
    width: '100%',
    height: '100%',
  },
  noteInput: {
    fontSize: 14,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    minHeight: 64,
    textAlignVertical: 'top',
    marginTop: Spacing.two,
    marginBottom: Spacing.three,
  },
  confirmAddButton: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Spacing.three,
    paddingVertical: Spacing.three,
    marginBottom: Spacing.two,
  },
  confirmAddButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
});

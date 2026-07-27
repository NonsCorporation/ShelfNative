import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheet } from '@/components/bottom-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useCollections } from '@/contexts/collection-context';
import { useLists } from '@/contexts/list-context';
import { useTheme } from '@/hooks/use-theme';
import { MediaType, NONS_PRIMARY, shelfOptionLabel, ShelfStatus, STATUS_COLOR } from '@/lib/media';
import { collectionService } from '@/services/collectionService';
import { listService } from '@/services/listService';

const ADD_ICON = { ios: 'plus' as const, android: 'add' as const, web: 'add' as const };
const CHECK_ICON = { ios: 'checkmark' as const, android: 'check' as const, web: 'check' as const };
const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };
const LAYERS_ICON = { ios: 'square.stack.3d.up' as const, android: 'layers' as const, web: 'layers' as const };
const TRASH_ICON = { ios: 'trash' as const, android: 'delete' as const, web: 'delete' as const };

const STATUS_ORDER: ShelfStatus[] = ['wishlist', 'active', 'done', 'dnf'];

export interface ShelfItemLike {
  id: number;
  type: MediaType;
  title: string;
}

// Status + Collections + Lists picker — a straight port of media/[id].tsx's
// ShelfStatusBar sheet (same Modal, same sections, same styling), just
// generalized to whichever item the caller has open instead of always
// "this screen's media". Shared by every screen that quick-adds/edits a
// shelf item from a card (Discover's rails, Search's results) instead of
// each screen carrying its own copy of this fetch/toggle/create logic.
export function ShelfStatusSheet<T extends ShelfItemLike>({
  item,
  status,
  onClose,
  onChangeStatus,
  onRemove,
}: {
  item: T | null;
  status: ShelfStatus | null;
  onClose: () => void;
  onChangeStatus: (item: T, status: ShelfStatus) => void;
  /** Clears the shelf entry entirely — same bottom-of-sheet link as
   *  media/[id].tsx's ShelfStatusBar. Only rendered once the item has a
   *  status (nothing to remove otherwise). */
  onRemove?: (item: T) => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { collections, createCollection } = useCollections();
  const { lists, createList } = useLists();
  // `item` doubles as the open/closed flag, and it goes null the instant the
  // sheet is dismissed — which would blank the title out from under the
  // closing animation. Holding the last non-null one keeps the sheet's
  // content intact until it has finished sliding away.
  const [shownItem, setShownItem] = useState<T | null>(item);
  if (item && item !== shownItem) setShownItem(item);
  const [itemCollectionIds, setItemCollectionIds] = useState<number[]>([]);
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [itemListIds, setItemListIds] = useState<number[]>([]);
  const [creatingList, setCreatingList] = useState(false);
  const [newListTitle, setNewListTitle] = useState('');

  useEffect(() => {
    if (!item) return;
    setCreatingCollection(false);
    setNewCollectionName('');
    setCreatingList(false);
    setNewListTitle('');
    let cancelled = false;
    Promise.all([collectionService.getItemCollections(item.id), listService.getItemLists(item.id)]).then(
      ([colIds, listIds]) => {
        if (cancelled) return;
        setItemCollectionIds(colIds);
        setItemListIds(listIds);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [item]);

  const toggleCollection = useCallback(
    async (collectionId: number) => {
      if (!item) return;
      const next = itemCollectionIds.includes(collectionId)
        ? itemCollectionIds.filter((cid) => cid !== collectionId)
        : [...itemCollectionIds, collectionId];
      setItemCollectionIds(next);
      try {
        await collectionService.setItemCollections(item.id, next);
      } catch {
        // best-effort
      }
    },
    [item, itemCollectionIds]
  );

  const handleCreateCollection = useCallback(async () => {
    const name = newCollectionName.trim();
    if (!name || !item) return;
    try {
      const collection = await createCollection(name);
      setNewCollectionName('');
      setCreatingCollection(false);
      const next = [...itemCollectionIds, collection.id];
      setItemCollectionIds(next);
      await collectionService.setItemCollections(item.id, next);
    } catch {
      // best-effort
    }
  }, [newCollectionName, item, itemCollectionIds, createCollection]);

  const toggleList = useCallback(
    async (listId: number) => {
      if (!item) return;
      const inList = itemListIds.includes(listId);
      setItemListIds((prev) => (inList ? prev.filter((lid) => lid !== listId) : [...prev, listId]));
      try {
        if (inList) await listService.removeListItem(listId, item.id);
        else await listService.addListItem(listId, item.id);
      } catch {
        // best-effort
      }
    },
    [item, itemListIds]
  );

  const handleCreateList = useCallback(async () => {
    const title = newListTitle.trim();
    if (!title || !item) return;
    try {
      const list = await createList(title);
      setNewListTitle('');
      setCreatingList(false);
      setItemListIds((prev) => [...prev, list.id]);
      await listService.addListItem(list.id, item.id);
    } catch {
      // best-effort
    }
  }, [newListTitle, item, createList]);

  const confirmRemove = useCallback(() => {
    if (!item || !onRemove) return;
    Alert.alert(
      'Remove from shelf?',
      'This removes it from your shelf along with any rating, review, and progress. It can be added back later.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => onRemove(item) },
      ]
    );
  }, [item, onRemove]);

  return (
    <BottomSheet visible={!!item} onClose={onClose}>
      <ThemedView type="backgroundElement" style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.four }]}>
          <View style={styles.sheetHeader}>
            <ThemedText type="smallBold" numberOfLines={1} style={styles.sheetTitle}>
              {shownItem?.title}
            </ThemedText>
            <Pressable onPress={onClose} hitSlop={8}>
              <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
            </Pressable>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            <View style={styles.statusOptionsRow}>
              {STATUS_ORDER.map((s) => {
                const color = STATUS_COLOR[s];
                const isCurrent = status === s;
                return (
                  <Pressable
                    key={s}
                    onPress={() => item && onChangeStatus(item, s)}
                    style={[
                      styles.statusOption,
                      { borderColor: color, backgroundColor: isCurrent ? `${color}26` : 'transparent' },
                    ]}>
                    {isCurrent && <SymbolView name={CHECK_ICON} tintColor={color} size={12} />}
                    <Text style={[styles.statusOptionText, { color }]}>
                      {item ? shelfOptionLabel(s, item.type === 'book') : ''}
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
                  onSubmitEditing={handleCreateCollection}
                  style={[styles.newCollectionInput, { backgroundColor: theme.background, color: theme.text }]}
                />
                <Pressable onPress={handleCreateCollection} disabled={!newCollectionName.trim()}>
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

            <View style={[styles.sheetDivider, { backgroundColor: theme.backgroundSelected }]} />

            <ThemedText type="small" themeColor="textSecondary" style={styles.collectionsLabel}>
              Lists
            </ThemedText>

            {lists.length === 0 && !creatingList ? (
              <ThemedText type="small" themeColor="textSecondary">
                No lists yet
              </ThemedText>
            ) : (
              <View style={styles.collectionsRow}>
                {lists.map((l) => {
                  const on = itemListIds.includes(l.id);
                  return (
                    <Pressable
                      key={l.id}
                      onPress={() => toggleList(l.id)}
                      style={[
                        styles.collectionChip,
                        on
                          ? { backgroundColor: `${NONS_PRIMARY}33`, borderColor: 'transparent' }
                          : { borderColor: theme.backgroundElement },
                      ]}>
                      <SymbolView name={on ? CHECK_ICON : ADD_ICON} tintColor={on ? NONS_PRIMARY : theme.textSecondary} size={12} />
                      <Text style={[styles.collectionChipText, { color: on ? NONS_PRIMARY : theme.textSecondary }]}>
                        {l.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {creatingList ? (
              <View style={styles.newCollectionRow}>
                <TextInput
                  value={newListTitle}
                  onChangeText={setNewListTitle}
                  placeholder="List title"
                  placeholderTextColor={theme.textSecondary}
                  autoFocus
                  onSubmitEditing={handleCreateList}
                  style={[styles.newCollectionInput, { backgroundColor: theme.background, color: theme.text }]}
                />
                <Pressable onPress={handleCreateList} disabled={!newListTitle.trim()}>
                  <Text style={[styles.newCollectionCreateText, { opacity: newListTitle.trim() ? 1 : 0.4 }]}>Create</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setCreatingList(false);
                    setNewListTitle('');
                  }}
                  hitSlop={8}>
                  <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={16} />
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={() => setCreatingList(true)} style={styles.newCollectionButton}>
                <SymbolView name={LAYERS_ICON} tintColor={theme.textSecondary} size={13} />
                <Text style={[styles.newCollectionButtonText, { color: theme.textSecondary }]}>New list</Text>
              </Pressable>
            )}

            {/* Remove from shelf — same bottom-of-sheet link as
                media/[id].tsx's ShelfStatusBar sheet. */}
            {status && onRemove && (
              <>
                <View style={[styles.sheetDivider, { backgroundColor: theme.backgroundSelected }]} />
                <Pressable onPress={confirmRemove} style={styles.removeShelfRow}>
                  <SymbolView name={TRASH_ICON} tintColor={theme.textSecondary} size={14} />
                  <Text style={[styles.removeShelfText, { color: theme.textSecondary }]}>Remove from shelf</Text>
                </Pressable>
              </>
            )}
          </ScrollView>
      </ThemedView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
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
  sheetTitle: { flex: 1 },
  // Status + Collections + Lists together can outgrow the screen on smaller
  // devices, so the body scrolls instead of clipping the bottom-most button
  // off-screen — same cap media/[id].tsx's own sheet uses.
  body: { maxHeight: 480 },
  statusOptionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  statusOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Spacing.four,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
  },
  statusOptionText: { fontSize: 12, fontWeight: '600' },
  sheetDivider: { height: 1, marginVertical: Spacing.three },
  collectionsLabel: { textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: Spacing.two },
  collectionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  collectionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Spacing.four,
    borderWidth: 1,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one,
  },
  collectionChipText: { fontSize: 12 },
  newCollectionRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.two },
  newCollectionInput: {
    flex: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one + 2,
    fontSize: 13,
  },
  newCollectionCreateText: { color: NONS_PRIMARY, fontSize: 13, fontWeight: '600' },
  newCollectionButton: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, marginTop: Spacing.two },
  newCollectionButtonText: { fontSize: 12 },
  removeShelfRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  removeShelfText: { fontSize: 12, fontWeight: '600' },
});

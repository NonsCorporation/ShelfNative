import { Image } from 'expo-image';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useLists } from '@/contexts/list-context';
import { useTheme } from '@/hooks/use-theme';
import { creatorLine, TYPE_SYMBOL } from '@/lib/media';
import { CuratedListDetail, CuratedListItem, listService } from '@/services/listService';

const BACK_ICON = { ios: 'chevron.left' as const, android: 'arrow_back' as const, web: 'arrow_back' as const };
const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };

// A public, curated list's detail page — mirrors nons-library's
// /list/<uuid> route (src/app/(public)/list/): title/description (editable
// inline for the owner, same as CollectionSettingsModal's title input), the
// item rows, and a "delete this list" danger action.
export default function ListDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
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

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Pressable onPress={() => router.back()} style={styles.backButton} hitSlop={12}>
          <SymbolView name={BACK_ICON} tintColor={theme.text} size={20} />
        </Pressable>

        {!list ? (
          <View style={styles.centered}>
            <ThemedText themeColor="textSecondary">{error ?? 'Loading…'}</ThemedText>
          </View>
        ) : (
          <FlatList
            style={styles.list}
            contentContainerStyle={styles.listContent}
            data={list.items}
            keyExtractor={(it) => String(it.media_id)}
            ListHeaderComponent={
              <View style={styles.header}>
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
                  <ThemedText type="small" themeColor="textSecondary">
                    by {list.owner_name || list.owner_username}
                  </ThemedText>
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

                <ThemedText type="small" themeColor="textSecondary" style={styles.countText}>
                  {list.items.length} {list.items.length === 1 ? 'item' : 'items'}
                </ThemedText>

                {isOwner && (
                  <Pressable onPress={() => setConfirmDelete(true)} style={styles.deleteRow}>
                    <Text style={styles.deleteText}>Delete this list</Text>
                  </Pressable>
                )}
              </View>
            }
            ListEmptyComponent={
              <ThemedText themeColor="textSecondary" style={styles.centerText}>
                No items on this list yet.
              </ThemedText>
            }
            renderItem={({ item }: { item: CuratedListItem }) => (
              <View style={styles.itemRow}>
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
              </View>
            )}
          />
        )}
      </SafeAreaView>

      <ConfirmDialog
        visible={confirmDelete}
        title="Delete list?"
        message={list ? `"${list.title}" will be permanently deleted.` : undefined}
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
  },
  header: {
    paddingBottom: Spacing.three,
    gap: Spacing.one,
  },
  titleInput: {
    fontSize: 28,
    fontWeight: '700',
    paddingVertical: Spacing.one,
  },
  descInput: {
    fontSize: 14,
    paddingVertical: Spacing.one,
  },
  countText: {
    paddingTop: Spacing.one,
  },
  deleteRow: {
    paddingTop: Spacing.three,
  },
  deleteText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ff6b6b',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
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
});

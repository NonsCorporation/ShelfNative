import { Link } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActivityCard, type FriendInfo } from '@/components/activity-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch, nonsFetch } from '@/lib/api';
import type { ActivityEvent } from '@/lib/activity';
import type { ShelfStatus } from '@/lib/media';

const SEARCH_ICON = { ios: 'magnifyingglass' as const, android: 'search' as const, web: 'search' as const };
const PEOPLE_ICON = { ios: 'person.2' as const, android: 'people_outline' as const, web: 'people_outline' as const };

const PAGE_SIZE = 20;

// Mirrors nons-library's Feed.tsx home page — a search box up top (pushes to
// the dedicated /search screen, same catalog-search-with-external-auto-import
// flow as web's Search.tsx) + a "Friends activity" feed built from
// activityService.getFriendsActivity(): the caller's friends (from
// nons-server, not nons-library-server) plus themselves, passed as
// /api/activity's user_ids. No "currently reading" rail yet, just the feed.
export default function HomeScreen() {
  const theme = useTheme();
  const { user } = useAuth();
  const [friends, setFriends] = useState<Map<number, FriendInfo>>(new Map());
  const [userIds, setUserIds] = useState<number[]>([]);
  const [items, setItems] = useState<ActivityEvent[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The viewer's own shelf status per media_id — drives each card's "your
  // shelf" quick-glance button (mirrors nons-library's myItem/myStatus prop).
  const [myShelf, setMyShelf] = useState<Map<number, ShelfStatus>>(new Map());

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const myId = Number(user.id);
      const friendsRes = await nonsFetch('/api/friendships/friends?limit=100');
      const friendMap = new Map<number, FriendInfo>();
      const ids = [myId];
      if (friendsRes.ok) {
        const data = await friendsRes.json();
        for (const f of data.friendships ?? []) {
          const friendId = f.requester_id === myId ? f.addressee_id : f.requester_id;
          if (typeof friendId === 'number' && friendId !== myId) {
            friendMap.set(friendId, { username: f.username, name: f.name, avatar: f.avatar });
            ids.push(friendId);
          }
        }
      }
      setFriends(friendMap);
      setUserIds(ids);

      const [activityRes, shelfRes] = await Promise.all([
        libraryFetch(`/api/activity?user_ids=${ids.join(',')}&limit=${PAGE_SIZE}&offset=0`),
        libraryFetch('/api/shelf'),
      ]);
      if (!activityRes.ok) throw new Error(`request failed (${activityRes.status})`);
      const activityData = await activityRes.json();
      setItems(activityData.items ?? []);
      setTotal(activityData.total ?? 0);

      if (shelfRes.ok) {
        const shelfData = await shelfRes.json();
        const shelfMap = new Map<number, ShelfStatus>();
        for (const entry of shelfData.items ?? []) {
          if (typeof entry.media_id === 'number') shelfMap.set(entry.media_id, entry.status);
        }
        setMyShelf(shelfMap);
      }
      setError(null);
    } catch {
      setError("Couldn't load activity");
    }
  }, [user]);

  useEffect(() => {
    // Wrapped in an IIFE, not called directly: react-hooks/set-state-in-effect
    // flags a setState-triggering call made straight from the effect body.
    (async () => {
      await load();
    })();
  }, [load]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !items || items.length >= total || userIds.length === 0) return;
    setLoadingMore(true);
    try {
      const res = await libraryFetch(
        `/api/activity?user_ids=${userIds.join(',')}&limit=${PAGE_SIZE}&offset=${items.length}`
      );
      if (res.ok) {
        const data = await res.json();
        setItems((prev) => [...(prev ?? []), ...(data.items ?? [])]);
      }
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, items, total, userIds]);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <FlatList
          data={items ?? []}
          keyExtractor={(item, index) => `${item.user_id}-${item.post_id}-${item.at}-${index}`}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View style={styles.header}>
              <ThemedText type="subtitle" style={styles.title}>
                Home
              </ThemedText>

              <Link href="/search" asChild>
                {/* Link asChild clones this directly onto its own anchor —
                    an array style there trips expo-router's "flatten before
                    passing to a Slot child" check, so this merges into one
                    object with StyleSheet.flatten instead of the usual
                    [base, override] array. */}
                <Pressable style={StyleSheet.flatten([styles.searchBar, { backgroundColor: theme.backgroundElement }])}>
                  <SymbolView name={SEARCH_ICON} tintColor={theme.textSecondary} size={16} />
                  <Text style={[styles.searchPlaceholderText, { color: theme.textSecondary }]}>
                    Search books, movies, series…
                  </Text>
                </Pressable>
              </Link>

              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                Friends activity
              </ThemedText>
            </View>
          }
          renderItem={({ item }) => (
            <ActivityCard
              event={item}
              friend={friends.get(item.user_id)}
              isMe={item.user_id === Number(user?.id)}
              myAvatar={user?.avatar}
              myStatus={item.media ? myShelf.get(item.media.id) : undefined}
            />
          )}
          ListEmptyComponent={
            <View style={styles.centered}>
              {items === null ? (
                <ThemedText themeColor="textSecondary">{error ?? 'Loading…'}</ThemedText>
              ) : (
                <>
                  <SymbolView name={PEOPLE_ICON} tintColor={theme.textSecondary} size={28} />
                  <ThemedText themeColor="textSecondary" style={styles.emptyText}>
                    Nothing yet — activity from you and your friends will show up here.
                  </ThemedText>
                </>
              )}
            </View>
          }
          ListFooterComponent={
            items && items.length > 0 && items.length < total ? (
              <Pressable onPress={loadMore} disabled={loadingMore} style={styles.loadMoreButton}>
                <ThemedText type="small" themeColor="textSecondary">
                  {loadingMore ? 'Loading…' : 'Load more'}
                </ThemedText>
              </Pressable>
            ) : null
          }
        />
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
  list: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  listContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.six,
  },
  header: {
    paddingTop: Spacing.two,
    gap: Spacing.three,
  },
  title: {
    marginBottom: Spacing.one,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  searchPlaceholderText: {
    fontSize: 14,
  },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.six,
    paddingHorizontal: Spacing.four,
  },
  emptyText: {
    textAlign: 'center',
  },
  loadMoreButton: {
    alignItems: 'center',
    paddingVertical: Spacing.three,
  },
});

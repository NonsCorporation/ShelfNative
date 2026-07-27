import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { startTransition, useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActivityCard, type FriendInfo } from '@/components/activity-card';
import { ChallengeActivityCard } from '@/components/challenge-activity-card';
import { ExpandableSearch } from '@/components/expandable-search';
import FinishSheet from '@/components/finish-sheet';
import { ProgressSheet, type ProgressUpdate } from '@/components/progress-sheet';
import { ShelfLogo } from '@/components/shelf-logo';
import { ActivityCardSkeleton } from '@/components/skeleton';
import { Tappable } from '@/components/tappable';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, Spacing, MaxContentWidth } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { FEED_BLOCKS, FeedBlock, usePreferences } from '@/contexts/preferences-context';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch, nonsFetch } from '@/lib/api';
import { CHALLENGE_GOAL_UNIT, resolveReactionPayload, type ActivityEvent } from '@/lib/activity';
import { creatorLine, MediaType, NONS_PRIMARY, ShelfStatus, STATUS_COLOR } from '@/lib/media';
import { Challenge, challengeService, challengeYear, isYearlyReadingGoal } from '@/services/challengeService';

const PEOPLE_ICON = { ios: 'person.2' as const, android: 'people_outline' as const, web: 'people_outline' as const };
const SETTINGS_ICON = { ios: 'gearshape' as const, android: 'settings' as const, web: 'settings' as const };
const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };
const RIBBON_ICON = { ios: 'rosette' as const, android: 'military_tech' as const, web: 'military_tech' as const };
const TIME_ICON = { ios: 'clock' as const, android: 'schedule' as const, web: 'schedule' as const };
const CHECK_ICON = { ios: 'checkmark' as const, android: 'check' as const, web: 'check' as const };
const ARROW_RIGHT_ICON = { ios: 'arrow.right' as const, android: 'arrow_forward' as const, web: 'arrow_forward' as const };
// Matches nons-library's ShelfStatusBar "update progress" button (IoTrendingUpOutline).
const PROGRESS_ICON = { ios: 'chart.line.uptrend.xyaxis' as const, android: 'trending_up' as const, web: 'trending_up' as const };

const PAGE_SIZE = 20;

// Mirrors nons-library-server's media_model.Media JSON — only the fields the
// shelf/trending widgets below actually render.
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

interface ShelfItem {
  media_id: number;
  status: ShelfStatus;
  finished_at: number;
  media: Media;
  edition?: { cover_url?: string; title?: string; pages?: number };
}

const FEED_BLOCK_LABEL: Record<FeedBlock, string> = {
  progress: 'In progress',
  challenge: 'Reading challenge',
  stats: 'Your stats',
  trending: 'Talked about',
};

// Mirrors nons-library's Feed.tsx home page — a search box up top (pushes to
// the dedicated /search screen, same catalog-search-with-external-auto-import
// flow as web's Search.tsx), a horizontal row of feed widgets (In progress /
// Reading challenge / Your stats / Talked about — same four blocks as web's
// InProgressSection, individually toggleable via PreferencesProvider, same
// 'nons_feed_blocks' persistence key just backed by AsyncStorage instead of
// localStorage), then the "Friends activity" feed built from
// activityService.getFriendsActivity(): the caller's friends (from
// nons-server, not nons-library-server) plus themselves, passed as
// /api/activity's user_ids.
export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const { feedBlocks, setFeedBlockVisible } = usePreferences();
  const [friends, setFriends] = useState<Map<number, FriendInfo>>(new Map());
  const [userIds, setUserIds] = useState<number[]>([]);
  const [items, setItems] = useState<ActivityEvent[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The viewer's own shelf status per media_id — drives each card's "your
  // shelf" quick-glance button (mirrors nons-library's myItem/myStatus prop).
  const [myShelf, setMyShelf] = useState<Map<number, ShelfStatus>>(new Map());
  const [shelfItems, setShelfItems] = useState<ShelfItem[]>([]);
  const [progressMap, setProgressMap] = useState<Map<number, number>>(new Map());
  // The "In progress" row currently open in the update-progress sheet — port
  // of nons-library's Feed.tsx progressItem/openProgress, so a page/episode
  // can be logged right from the feed instead of needing the media page.
  const [progressItem, setProgressItem] = useState<ShelfItem | null>(null);
  // The item handed off from the progress sheet's "I'm finished" button —
  // mirrors nons-library's Feed.tsx finishItem, reusing the same FinishSheet
  // (rate/review/dates) the status sheet elsewhere uses for "Already read".
  const [finishItem, setFinishItem] = useState<ShelfItem | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);
  const [trending, setTrending] = useState<CatalogItem[]>([]);
  const [showAllInProgress, setShowAllInProgress] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const myId = Number(user.id);
      const friendsRes = await nonsFetch('/api/friendships/friends?limit=100');
      const friendMap = new Map<number, FriendInfo>();
      // Includes the viewer themselves — mirrors nons-library's
      // getFriendUsers, so reactionPayload below can resolve the viewer's own
      // likes/comments on a friend's post, not just friends' reactions.
      friendMap.set(myId, {
        username: user.username,
        name: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username,
        avatar: user.avatar ?? '',
      });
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

      const [activityRes, shelfRes, challenges, trendingRes] = await Promise.all([
        libraryFetch(`/api/activity?user_ids=${ids.join(',')}&limit=${PAGE_SIZE}&offset=0`),
        libraryFetch('/api/shelf'),
        challengeService.listChallenges(),
        libraryFetch('/api/discover/trending?limit=5'),
      ]);
      if (!activityRes.ok) throw new Error(`request failed (${activityRes.status})`);

      // Every response is parsed up front so the commit below can be a single
      // synchronous transition — an `await` inside startTransition drops the
      // updates that follow it back to default (blocking) priority.
      const activityData = await activityRes.json();
      const shelfData = shelfRes.ok ? await shelfRes.json() : null;
      const trendingData = trendingRes.ok ? await trendingRes.json() : null;

      const allItems: ShelfItem[] = shelfData?.items ?? [];
      const shelfMap = new Map<number, ShelfStatus>();
      for (const entry of allItems) shelfMap.set(entry.media_id, entry.status);
      const currentYear = new Date().getUTCFullYear();

      // Rendering a full feed of activity cards at once is a long synchronous
      // commit, and while it runs the JS thread can't service touches — which
      // is what left the tab bar dead until this screen finished loading. As a
      // transition React can interrupt it to handle a tab press.
      startTransition(() => {
        setItems(activityData.items ?? []);
        setTotal(activityData.total ?? 0);
        if (shelfData) {
          setShelfItems(allItems);
          setMyShelf(shelfMap);
        }
        setChallenge(challenges.find((c) => isYearlyReadingGoal(c, currentYear)) ?? null);
        if (trendingData) setTrending((trendingData.items ?? []).slice(0, 5));
        setError(null);
      });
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

  // Real per-item progress % for the "In progress" widget — same page-count/
  // episode-count enrichment as the library tab's list view, just condensed
  // to a bare percentage instead of a "page X/Y" label.
  useEffect(() => {
    const active = shelfItems.filter((it) => it.status === 'active');
    if (active.length === 0) return;
    let cancelled = false;
    (async () => {
      const results = await Promise.all(
        active.map(async (it): Promise<[number, number]> => {
          try {
            if (it.media.type === 'book') {
              const res = await libraryFetch(`/api/activity/progress?media_id=${it.media_id}`);
              if (!res.ok) return [it.media_id, 0];
              const data = await res.json();
              const page = data.items?.[0]?.page ?? 0;
              const total = it.edition?.pages ?? it.media.pages ?? 0;
              return [it.media_id, page && total ? Math.min(100, Math.round((page / total) * 100)) : 0];
            }
            if (it.media.type === 'series') {
              const res = await libraryFetch(`/api/media/${it.media_id}/episodes`);
              if (!res.ok) return [it.media_id, 0];
              const data = await res.json();
              const watched = data.watched_count ?? 0;
              const total = data.total ?? 0;
              return [it.media_id, watched && total ? Math.min(100, Math.round((watched / total) * 100)) : 0];
            }
            return [it.media_id, 0];
          } catch {
            return [it.media_id, 0];
          }
        })
      );
      if (cancelled) return;
      setProgressMap(new Map(results));
    })();
    return () => {
      cancelled = true;
    };
  }, [shelfItems]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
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

  // Reflects a saved page/episode-toggle back onto the widget's percentage
  // bar immediately, without waiting on the next full feed reload.
  const handleProgressChange = useCallback(
    (update: ProgressUpdate) => {
      if (!progressItem) return;
      const totalPages = progressItem.edition?.pages ?? progressItem.media.pages ?? 0;
      const pct =
        typeof update.page === 'number' && totalPages > 0
          ? Math.min(100, Math.round((update.page / totalPages) * 100))
          : typeof update.watchedCount === 'number' && update.totalEpisodes
            ? Math.min(100, Math.round((update.watchedCount / update.totalEpisodes) * 100))
            : null;
      if (pct === null) return;
      setProgressMap((prev) => {
        const next = new Map(prev);
        next.set(progressItem.media_id, pct);
        return next;
      });
    },
    [progressItem]
  );

  // The official yearly challenge is goal-based (period !== ''), so tapping
  // it opens the goal sheet rather than joining outright — mirrors
  // nons-library's ChallengeDetail.tsx, where setChallengeGoal joins
  // implicitly if the caller isn't already a participant. Pre-fills with the
  // current target when one's already set, same as web's "Change goal".
  const openGoalModal = useCallback(() => {
    if (!challenge) return;
    setGoalInput(challenge.target ? String(challenge.target) : '');
    setGoalModalOpen(true);
  }, [challenge]);

  const handleSaveGoal = useCallback(async () => {
    if (!challenge) return;
    const n = Number(goalInput);
    if (!n || n <= 0) return;
    setSavingGoal(true);
    try {
      const updated = await challengeService.setChallengeGoal(challenge.id, n);
      setChallenge(updated);
      setGoalModalOpen(false);
    } catch {
      // best-effort
    } finally {
      setSavingGoal(false);
    }
  }, [challenge, goalInput]);

  const activeItems = shelfItems.filter((it) => it.status === 'active');
  const finishedThisMonth = (() => {
    const now = new Date();
    return shelfItems.filter((it) => {
      if (it.status !== 'done' || !it.finished_at) return false;
      const d = new Date(it.finished_at * 1000);
      return d.getUTCFullYear() === now.getUTCFullYear() && d.getUTCMonth() === now.getUTCMonth();
    }).length;
  })();
  const activeFriendIds = new Set((items ?? []).map((e) => e.user_id).filter((id) => id !== Number(user?.id)));
  const stats = { inProgress: activeItems.length, finishedThisMonth, activeFriends: activeFriendIds.size };

  const anyWidgetVisible = FEED_BLOCKS.some((b) => feedBlocks[b]);
  const cardWidth = Math.min(width, MaxContentWidth) * 0.82;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <FlatList
          data={items ?? []}
          keyExtractor={(item, index) => `${item.user_id}-${item.post_id}-${item.at}-${index}`}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text} />}
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={styles.topRow}>
                <View style={styles.brand}>
                  <ShelfLogo size={22} color={theme.text} />
                  <ThemedText type="smallBold" style={styles.brandText}>
                    Shelf
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.brandTextMuted}>
                    Nons
                  </ThemedText>
                </View>
                <View style={styles.topRowActions}>
                  <ExpandableSearch />
                  <Pressable onPress={() => setSettingsOpen(true)} hitSlop={10} style={styles.settingsButton}>
                    <SymbolView name={SETTINGS_ICON} tintColor={theme.textSecondary} size={18} />
                  </Pressable>
                </View>
              </View>

              {anyWidgetVisible && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  snapToInterval={cardWidth + Spacing.three}
                  decelerationRate="fast"
                  contentContainerStyle={styles.widgetsRow}>
                  {feedBlocks.progress && (
                    <ThemedView type="backgroundElement" style={[styles.widgetCard, { width: cardWidth }]}>
                      <View style={styles.widgetHeaderRow}>
                        <View style={[styles.statusDot, { backgroundColor: STATUS_COLOR.active }]} />
                        <ThemedText type="smallBold">In progress</ThemedText>
                      </View>
                      {activeItems.length === 0 ? (
                        <ThemedText type="small" themeColor="textSecondary">
                          Nothing in progress — start something from your library.
                        </ThemedText>
                      ) : (
                        <>
                          {(showAllInProgress ? activeItems : activeItems.slice(0, 3)).map((it) => (
                            <InProgressRow
                              key={it.media_id}
                              item={it}
                              pct={progressMap.get(it.media_id) ?? 0}
                              onEditProgress={() => setProgressItem(it)}
                            />
                          ))}
                          {activeItems.length > 3 && (
                            <Pressable onPress={() => setShowAllInProgress((v) => !v)}>
                              <ThemedText type="small" themeColor="textSecondary" style={styles.showAllText}>
                                {showAllInProgress ? 'Show less' : 'Show all'}
                              </ThemedText>
                            </Pressable>
                          )}
                        </>
                      )}
                    </ThemedView>
                  )}

                  {feedBlocks.challenge && (
                    <ChallengeCard style={{ width: cardWidth }} challenge={challenge} busy={savingGoal} onSetGoal={openGoalModal} />
                  )}

                  {feedBlocks.stats && (
                    <ThemedView type="backgroundElement" style={[styles.widgetCard, { width: cardWidth }]}>
                      <ThemedText type="smallBold" style={styles.widgetTitleSpacer}>
                        Your stats
                      </ThemedText>
                      <StatRow icon={TIME_ICON} label="In progress" value={stats.inProgress} />
                      <StatRow icon={CHECK_ICON} label="Finished this month" value={stats.finishedThisMonth} />
                      <StatRow icon={PEOPLE_ICON} label="Friends active" value={stats.activeFriends} />
                    </ThemedView>
                  )}

                  {feedBlocks.trending && trending.length > 0 && (
                    <ThemedView type="backgroundElement" style={[styles.widgetCard, { width: cardWidth }]}>
                      <ThemedText type="smallBold" style={styles.widgetTitleSpacer}>
                        Talked about
                      </ThemedText>
                      <View style={styles.trendingRow}>
                        <Link
                          href={{ pathname: '/media/[id]', params: { id: String(trending[0].id) } }}
                          asChild>
                          <Tappable scaleTo={0.96} style={styles.trendingFeatured}>
                            <View style={[styles.trendingFeaturedCoverWrap, { backgroundColor: theme.backgroundSelected }]}>
                              <Image
                                source={trending[0].cover_url ? { uri: trending[0].cover_url } : undefined}
                                style={styles.trendingCover}
                                contentFit="cover"
                              />
                            </View>
                            <ThemedText type="small" numberOfLines={1} style={styles.trendingTitle}>
                              {trending[0].title}
                            </ThemedText>
                          </Tappable>
                        </Link>
                        <View style={styles.trendingGrid}>
                          {trending.slice(1, 5).map((it) => (
                            <Link
                              key={it.id}
                              href={{ pathname: '/media/[id]', params: { id: String(it.id) } }}
                              asChild>
                              <Tappable scaleTo={0.96} style={styles.trendingGridItem}>
                                <View style={[styles.trendingGridCoverWrap, { backgroundColor: theme.backgroundSelected }]}>
                                  <Image
                                    source={it.cover_url ? { uri: it.cover_url } : undefined}
                                    style={styles.trendingCover}
                                    contentFit="cover"
                                  />
                                </View>
                                <ThemedText type="small" numberOfLines={1} style={styles.trendingGridTitle}>
                                  {it.title}
                                </ThemedText>
                              </Tappable>
                            </Link>
                          ))}
                        </View>
                      </View>
                    </ThemedView>
                  )}
                </ScrollView>
              )}

              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                Friends activity
              </ThemedText>
            </View>
          }
          renderItem={({ item }) =>
            item.type === 'challenge_joined' ? (
              <ChallengeActivityCard
                event={item}
                friend={friends.get(item.user_id)}
                isMe={item.user_id === Number(user?.id)}
                myAvatar={user?.avatar}
                reactionPayload={resolveReactionPayload(item, friends)}
                fullBleed
              />
            ) : (
              <ActivityCard
                event={item}
                friend={friends.get(item.user_id)}
                isMe={item.user_id === Number(user?.id)}
                myAvatar={user?.avatar}
                myStatus={item.media ? myShelf.get(item.media.id) : undefined}
                onStatusChange={(mediaId, status) =>
                  setMyShelf((prev) => {
                    const next = new Map(prev);
                    next.set(mediaId, status);
                    return next;
                  })
                }
                reactionPayload={resolveReactionPayload(item, friends)}
                fullBleed
              />
            )
          }
          ListEmptyComponent={
            items === null ? (
              error ? (
                <View style={styles.centered}>
                  <ThemedText themeColor="textSecondary">{error}</ThemedText>
                </View>
              ) : (
                <View>
                  {Array.from({ length: 4 }).map((_, i) => (
                    <ActivityCardSkeleton key={i} fullBleed />
                  ))}
                </View>
              )
            ) : (
              <View style={styles.centered}>
                <SymbolView name={PEOPLE_ICON} tintColor={theme.textSecondary} size={28} />
                <ThemedText themeColor="textSecondary" style={styles.emptyText}>
                  Nothing yet — activity from you and your friends will show up here.
                </ThemedText>
              </View>
            )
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

      {/* Feed layout settings — port of nons-library's FeedSettingsModal:
          just the four block toggles, backed by PreferencesProvider. */}
      <Modal visible={settingsOpen} transparent animationType="slide" onRequestClose={() => setSettingsOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setSettingsOpen(false)} />
        <View style={styles.sheetWrap} pointerEvents="box-none">
          <ThemedView
            type="backgroundElement"
            style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.three }]}>
            <View style={[styles.sheetHandle, { backgroundColor: theme.backgroundSelected }]} />
            <View style={styles.sheetHeaderRow}>
              <View>
                <ThemedText type="smallBold">Feed layout</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Choose which widgets show up top.
                </ThemedText>
              </View>
              <Pressable onPress={() => setSettingsOpen(false)} hitSlop={8}>
                <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
              </Pressable>
            </View>
            {FEED_BLOCKS.map((block) => (
              <View key={block} style={styles.toggleRow}>
                <ThemedText type="small">{FEED_BLOCK_LABEL[block]}</ThemedText>
                <Switch
                  value={feedBlocks[block]}
                  onValueChange={(v) => setFeedBlockVisible(block, v)}
                  trackColor={{ true: NONS_PRIMARY, false: theme.backgroundSelected }}
                  thumbColor="#ffffff"
                />
              </View>
            ))}
          </ThemedView>
        </View>
      </Modal>

      {/* Set/change the personal goal for the official yearly challenge —
          port of nons-library's ChallengeDetail.tsx goal panel (plain number
          input + "books"/"films"/"series" unit label + save button), just in
          a bottom sheet since there's no challenge detail screen here. */}
      <Modal visible={goalModalOpen} transparent animationType="slide" onRequestClose={() => setGoalModalOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setGoalModalOpen(false)} />
        <View style={styles.sheetWrap} pointerEvents="box-none">
          <ThemedView
            type="backgroundElement"
            style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.three }]}>
            <View style={[styles.sheetHandle, { backgroundColor: theme.backgroundSelected }]} />
            <View style={styles.sheetHeaderRow}>
              <View>
                <ThemedText type="smallBold">Set your goal</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {challenge ? `${challengeYear(challenge)} Reading Challenge` : 'Reading challenge'}
                </ThemedText>
              </View>
              <Pressable onPress={() => setGoalModalOpen(false)} hitSlop={8}>
                <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
              </Pressable>
            </View>
            <View style={styles.goalInputRow}>
              <TextInput
                value={goalInput}
                onChangeText={setGoalInput}
                keyboardType="number-pad"
                placeholder="30"
                placeholderTextColor={theme.textSecondary}
                autoFocus
                style={[styles.goalInput, { backgroundColor: theme.backgroundSelected, color: theme.text }]}
              />
              <Text style={[styles.goalInputUnit, { color: theme.textSecondary }]}>
                {CHALLENGE_GOAL_UNIT[(challenge?.media_type || 'book') as MediaType]}
              </Text>
              <Pressable
                onPress={handleSaveGoal}
                disabled={savingGoal || !goalInput}
                style={[styles.goalSaveButton, { backgroundColor: NONS_PRIMARY, opacity: savingGoal || !goalInput ? 0.6 : 1 }]}>
                <Text style={styles.goalSaveButtonText}>{savingGoal ? 'Saving…' : 'Set goal'}</Text>
              </Pressable>
            </View>
          </ThemedView>
        </View>
      </Modal>

      {/* Kept mounted (not conditional on progressItem) so toggling `visible`
          plays the sheet's own closing animation instead of the Modal
          vanishing mid-slide when progressItem is cleared. */}
      <ProgressSheet
        visible={!!progressItem}
        onClose={() => setProgressItem(null)}
        mediaId={progressItem?.media_id ?? 0}
        mediaType={progressItem?.media.type ?? 'book'}
        title={progressItem?.edition?.title || progressItem?.media.title}
        totalPages={progressItem?.edition?.pages ?? progressItem?.media.pages}
        onProgressChange={handleProgressChange}
        onFinish={() => {
          setFinishItem(progressItem);
          setProgressItem(null);
        }}
      />

      <FinishSheet
        visible={!!finishItem}
        media={
          finishItem
            ? {
                id: finishItem.media_id,
                type: finishItem.media.type,
                title: finishItem.edition?.title || finishItem.media.title,
                author: finishItem.media.author,
                director: finishItem.media.director,
                coverUrl: finishItem.edition?.cover_url || finishItem.media.cover_url,
              }
            : null
        }
        onClose={() => setFinishItem(null)}
        onFinished={() => {
          setFinishItem(null);
          load();
        }}
      />
    </ThemedView>
  );
}

// Mirrors nons-library-server's media_model.Media JSON returned by
// /api/discover/trending — only the fields the "Talked about" widget renders.
interface CatalogItem {
  id: number;
  type: MediaType;
  title: string;
  author?: string;
  director?: string;
  year?: number;
  cover_url?: string;
}

function InProgressRow({
  item,
  pct,
  onEditProgress,
}: {
  item: ShelfItem;
  pct: number;
  /** Opens the update-progress sheet for this item — port of nons-library's
   *  Feed.tsx InProgressCard, whose ShelfStatusBar carries the same button. */
  onEditProgress: () => void;
}) {
  const theme = useTheme();
  const coverUrl = item.edition?.cover_url || item.media.cover_url;
  const title = item.edition?.title || item.media.title;
  return (
    <Link href={{ pathname: '/media/[id]', params: { id: String(item.media_id) } }} asChild>
      <Tappable scaleTo={0.98} style={styles.inProgressRow}>
        <View style={[styles.inProgressCoverWrap, { backgroundColor: theme.backgroundSelected }]}>
          <Image source={coverUrl ? { uri: coverUrl } : undefined} style={styles.inProgressCover} contentFit="cover" />
        </View>
        <View style={styles.itemBody}>
          <ThemedText type="small" numberOfLines={1}>
            {title}
          </ThemedText>
          <View style={styles.inProgressMetaRow}>
            {creatorLine(item.media) && (
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.inProgressCreator}>
                {creatorLine(item.media)}
              </ThemedText>
            )}
            {pct > 0 && <Text style={[styles.pctText, { color: NONS_PRIMARY }]}>{pct}%</Text>}
          </View>
          {pct > 0 && (
            <View style={[styles.progressTrack, { backgroundColor: theme.backgroundSelected }]}>
              <View style={[styles.progressFill, { width: `${pct}%` }]} />
            </View>
          )}
        </View>

        {/* Nested Pressable inside the outer Link/Tappable "open media page"
            target — RN's touch responder routes the tap to this inner one,
            same trick media/[id].tsx's own progress button uses, no
            stopPropagation needed. Books/series only; movies have nothing to
            log progress against. */}
        {item.media.type !== 'movie' && (
          <Pressable onPress={onEditProgress} hitSlop={8} style={styles.inProgressEditButton}>
            <SymbolView name={PROGRESS_ICON} tintColor={theme.textSecondary} size={17} />
          </Pressable>
        )}
      </Tappable>
    </Link>
  );
}

function ChallengeCard({
  challenge,
  busy,
  onSetGoal,
  style,
}: {
  challenge: Challenge | null;
  busy: boolean;
  onSetGoal: () => void;
  style: { width: number };
}) {
  const theme = useTheme();

  if (!challenge) {
    return (
      <ThemedView type="backgroundElement" style={[styles.widgetCard, style]}>
        <View style={styles.widgetHeaderRow}>
          <SymbolView name={RIBBON_ICON} tintColor={NONS_PRIMARY} size={15} />
          <ThemedText type="smallBold">Reading challenge</ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          No reading challenge yet.
        </ThemedText>
      </ThemedView>
    );
  }

  const target = challenge.target ?? 0;
  const progress = challenge.progress ?? 0;
  const hasGoal = challenge.joined && target > 0;
  const pct = target > 0 ? Math.min(100, Math.round((progress / target) * 100)) : 0;
  const done = (challenge.completed_at ?? 0) > 0;
  const title = `${challengeYear(challenge)} Reading Challenge`;

  // Tapping always opens the goal sheet — setting a goal joins implicitly if
  // needed (mirrors nons-library's ChallengeDetail, where there's no
  // separate "join" step for goal-type challenges, just set-goal/change-goal).
  return (
    <ThemedView
      type="backgroundElement"
      style={[
        styles.widgetCard,
        style,
        !hasGoal && { borderWidth: 1, borderStyle: 'dashed', borderColor: theme.backgroundSelected },
      ]}>
      <Pressable onPress={onSetGoal} disabled={busy} style={styles.challengeRow}>
        <View style={[styles.challengeIconWrap, { backgroundColor: `${NONS_PRIMARY}22` }]}>
          <SymbolView name={RIBBON_ICON} tintColor={NONS_PRIMARY} size={18} />
        </View>
        <View style={styles.itemBody}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {title}
          </ThemedText>
          {hasGoal ? (
            <>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {progress} / {target} {pct > 0 && <Text style={{ color: NONS_PRIMARY, fontWeight: '700' }}>{pct}%</Text>}
              </ThemedText>
              <View style={[styles.progressTrack, { backgroundColor: theme.backgroundSelected }]}>
                <View style={[styles.progressFill, { width: `${pct}%` }]} />
              </View>
            </>
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              {busy ? 'Saving…' : 'Tap to set a goal'}
            </ThemedText>
          )}
        </View>
        {done ? (
          <SymbolView name={CHECK_ICON} tintColor={NONS_PRIMARY} size={16} />
        ) : (
          !busy && <SymbolView name={ARROW_RIGHT_ICON} tintColor={theme.textSecondary} size={14} />
        )}
      </Pressable>
      {hasGoal && !done && (
        <Pressable onPress={onSetGoal} disabled={busy} hitSlop={8} style={styles.changeGoalButton}>
          <Text style={[styles.changeGoalText, { color: NONS_PRIMARY }]}>Change goal</Text>
        </Pressable>
      )}
    </ThemedView>
  );
}

function StatRow({ icon, label, value }: { icon: SymbolViewProps['name']; label: string; value: number }) {
  return (
    <View style={styles.statRow}>
      <View style={[styles.statIconWrap, { backgroundColor: `${NONS_PRIMARY}22` }]}>
        <SymbolView name={icon} tintColor={NONS_PRIMARY} size={13} />
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.statLabel}>
        {label}
      </ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </View>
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
  // No horizontal padding here: it would inset the activity cards, and they
  // read better running the full width of the screen. The header carries its
  // own padding instead (the empty/footer states center their own content).
  listContent: {
    flexGrow: 1,
    // BottomTabInset, not a plain spacing step — the tab bar is a floating
    // pill overlaying the list, so the last row (the "Load more" button) has
    // to clear its full height plus offset or it sits underneath it.
    paddingBottom: BottomTabInset + Spacing.three,
  },
  header: {
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  settingsButton: {
    padding: Spacing.one,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  brandText: {
    fontSize: 17,
  },
  brandTextMuted: {
    fontSize: 14,
    marginLeft: -Spacing.one,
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
  widgetsRow: {
    gap: Spacing.three,
    paddingRight: Spacing.three,
  },
  widgetCard: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  widgetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  widgetTitleSpacer: {
    marginBottom: Spacing.half,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  showAllText: {
    paddingTop: Spacing.one,
  },
  itemBody: {
    flex: 1,
    gap: 2,
  },
  inProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
  },
  inProgressCoverWrap: {
    width: 36,
    height: 52,
    borderRadius: Spacing.one,
    overflow: 'hidden',
  },
  inProgressCover: {
    width: '100%',
    height: '100%',
  },
  inProgressMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  inProgressCreator: {
    flexShrink: 1,
  },
  inProgressEditButton: {
    padding: Spacing.one,
  },
  pctText: {
    fontSize: 12,
    fontWeight: '700',
  },
  progressTrack: {
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: NONS_PRIMARY,
  },
  challengeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  challengeIconWrap: {
    width: 40,
    height: 40,
    borderRadius: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  changeGoalButton: {
    alignSelf: 'flex-start',
    marginTop: Spacing.two,
  },
  changeGoalText: {
    fontSize: 12,
    fontWeight: '600',
  },
  goalInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.three,
  },
  goalInput: {
    height: 44,
    width: 90,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two + 2,
    fontSize: 16,
    fontWeight: '600',
  },
  goalInputUnit: {
    fontSize: 13,
  },
  goalSaveButton: {
    marginLeft: 'auto',
    height: 44,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalSaveButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  statIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statLabel: {
    flex: 1,
  },
  trendingRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  trendingFeatured: {
    flex: 1,
  },
  trendingFeaturedCoverWrap: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: Spacing.one,
    overflow: 'hidden',
  },
  trendingTitle: {
    marginTop: Spacing.one,
  },
  trendingGrid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  trendingGridItem: {
    width: '48%',
  },
  trendingGridCoverWrap: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: Spacing.one,
    overflow: 'hidden',
  },
  trendingGridTitle: {
    marginTop: 2,
    fontSize: 11,
  },
  trendingCover: {
    width: '100%',
    height: '100%',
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
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.two,
  },
});

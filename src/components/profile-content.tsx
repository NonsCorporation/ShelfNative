import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { Link } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Line, Polygon, Polyline, Stop } from 'react-native-svg';

import { ActivityCard } from '@/components/activity-card';
import { ChallengeActivityCard } from '@/components/challenge-activity-card';
import { ActivityCardSkeleton, ProfileHeaderSkeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import type { ActivityEvent } from '@/lib/activity';
import { libraryFetch, NONS_APP_URL } from '@/lib/api';
import { MediaType, NONS_PRIMARY, statusLabel, STATUS_COLOR, TYPE_SYMBOL } from '@/lib/media';
import {
  Challenge,
  challengeService,
  challengeTitle,
  isGoalChallenge,
  isYearlyReadingGoal,
} from '@/services/challengeService';
import { fetchPublicProfile } from '@/services/userService';

const OPEN_ICON = { ios: 'arrow.up.right' as const, android: 'open_in_new' as const, web: 'open_in_new' as const };
const LIBRARY_ICON = { ios: 'books.vertical' as const, android: 'menu_book' as const, web: 'menu_book' as const };
const TROPHY_ICON = { ios: 'trophy' as const, android: 'emoji_events' as const, web: 'emoji_events' as const };
const RIBBON_ICON = { ios: 'rosette' as const, android: 'military_tech' as const, web: 'military_tech' as const };
const STAR_ICON = { ios: 'star.fill' as const, android: 'star_rate' as const, web: 'star_rate' as const };
const CHEVRON_ICON = { ios: 'chevron.right' as const, android: 'chevron_right' as const, web: 'chevron_right' as const };

const STATS_CHART_SIZE = 52;
const STATS_CHART_PAD = 6;
const STATS_CHART_INNER = STATS_CHART_SIZE - STATS_CHART_PAD * 2;

// Relative (0-1) heights with a couple of peaks and dips — reads as "activity
// over time" rather than a single monotonic curve.
const STATS_CURVE_HEIGHTS = [0.25, 0.45, 0.3, 0.7, 0.9, 0.55, 0.4, 0.65, 0.35, 0.8, 0.5];

const statsCurveXY = STATS_CURVE_HEIGHTS.map((h, i) => {
  const t = i / (STATS_CURVE_HEIGHTS.length - 1);
  return {
    x: STATS_CHART_PAD + t * STATS_CHART_INNER,
    y: STATS_CHART_PAD + (1 - h) * STATS_CHART_INNER,
  };
});
const STATS_CURVE_POINTS = statsCurveXY.map(({ x, y }) => `${x},${y}`).join(' ');

// Barely-visible grid squares behind the curve.
const STATS_GRID_LINES = [0.33, 0.67];

const SHELF_PREVIEW_SIZE = 10;
const FEED_PAGE_SIZE = 10;

function isLibrarian(role?: string): boolean {
  return role === 'writer' || role === 'admin';
}

// Mirrors nons-library-server's media_model.Media JSON — only the fields the
// preview row and stats need.
interface Media {
  id: number;
  type: MediaType;
  title: string;
  author?: string;
  director?: string;
  year?: number;
  cover_url?: string;
}

type ShelfStatus = 'wishlist' | 'active' | 'done' | 'dnf';

interface ShelfItem {
  media_id: number;
  status: ShelfStatus;
  media: Media;
  edition?: { cover_url?: string; title?: string };
}

interface RatingEntry {
  media_id: number;
  value: number;
}

type ProfileData = {
  id: number;
  name: string;
  handle: string;
  avatar: string;
  role?: string;
};

// Port of nons-library's src/screens/Profile.tsx: identity card, per-type
// stats, a capped shelf preview with an "Open full library" button, a
// challenges row, and a paginated activity feed. Shared between the "Mine"
// tab (usernameOverride omitted — shows the signed-in user directly, no
// extra tap needed) and the /u/[id] route (usernameOverride set — viewing
// any user, including a follow-up visit to your own username). Settings
// live only on the "Mine" tab (see (tabs)/user.tsx), not here.
export function ProfileContent({ usernameOverride }: { usernameOverride?: string }) {
  const theme = useTheme();
  const { user: authUser, isLoading: authLoading } = useAuth();

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);

  const [shelfLoading, setShelfLoading] = useState(true);
  const [shown, setShown] = useState<ShelfItem[]>([]);
  const [ratings, setRatings] = useState<Map<number, number>>(new Map());
  const [typeCounts, setTypeCounts] = useState<Record<MediaType, number>>({ book: 0, movie: 0, series: 0 });
  const [ratedAvg, setRatedAvg] = useState(0);

  const [challenges, setChallenges] = useState<Challenge[]>([]);

  const [posts, setPosts] = useState<ActivityEvent[]>([]);
  const [postsTotal, setPostsTotal] = useState(0);
  const [postsLoading, setPostsLoading] = useState(false);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);

  const isSelf = !!authUser && (!usernameOverride || usernameOverride === authUser.username);

  const load = useCallback(async () => {
    if (authLoading) return;
    setLoading(true);
    setNotFound(false);

    if (isSelf && authUser) {
      setProfile({
        id: Number(authUser.id),
        name: [authUser.firstName, authUser.lastName].filter(Boolean).join(' ') || authUser.username,
        handle: authUser.username,
        avatar: authUser.avatar || '',
        role: authUser.role,
      });
      setLoading(false);
      return;
    }

    if (!usernameOverride) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    const p = await fetchPublicProfile(usernameOverride);
    if (!p) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    let role: string | undefined;
    try {
      const res = await libraryFetch(`/api/users/${p.id}`);
      if (res.ok) role = (await res.json()).role;
    } catch {
      // library server unreachable — no badge
    }
    setProfile({ id: p.id, name: p.name, handle: p.username, avatar: p.avatarUrl || '', role });
    setLoading(false);
  }, [authLoading, authUser, isSelf, usernameOverride]);

  useEffect(() => {
    (async () => {
      await load();
    })();
  }, [load]);

  // Shelf preview + type/rating stats — server-filtered/capped, mirrors
  // nons-library's Profile.tsx.
  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    (async () => {
      setShelfLoading(true);
      const suffix = isSelf ? '' : `/users/${profile.id}`;
      const [shelfRes, ratingsRes, bookRes, movieRes, seriesRes, avgRes] = await Promise.all([
        libraryFetch(`/api${suffix}/shelf?limit=${SHELF_PREVIEW_SIZE}&sort=added&dir=desc`),
        libraryFetch(`/api${suffix}/ratings`),
        libraryFetch(`/api${suffix}/shelf?limit=1&type=book`),
        libraryFetch(`/api${suffix}/shelf?limit=1&type=movie`),
        libraryFetch(`/api${suffix}/shelf?limit=1&type=series`),
        libraryFetch(isSelf ? '/api/ratings/average' : `/api/users/${profile.id}/ratings/average`),
      ]);
      if (cancelled) return;

      if (shelfRes.ok) {
        const data = await shelfRes.json();
        setShown(data.items ?? []);
      }
      if (ratingsRes.ok) {
        const data = await ratingsRes.json();
        const map = new Map<number, number>();
        for (const r of (data.items ?? []) as RatingEntry[]) {
          if (typeof r.value === 'number' && r.value > 0) map.set(r.media_id, r.value);
        }
        setRatings(map);
      }
      const totalOf = async (res: Response) => {
        if (!res.ok) return 0;
        const data = await res.json();
        return typeof data.total === 'number' ? data.total : 0;
      };
      const [books, movies, series] = await Promise.all([totalOf(bookRes), totalOf(movieRes), totalOf(seriesRes)]);
      setTypeCounts({ book: books, movie: movies, series });
      if (avgRes.ok) {
        const data = await avgRes.json();
        setRatedAvg(data.count > 0 ? data.average / 2 : 0);
      }
      setShelfLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [profile, isSelf]);

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    challengeService.listUserChallenges(profile.id).then((cs) => {
      if (!cancelled) setChallenges(cs);
    });
    return () => {
      cancelled = true;
    };
  }, [profile]);

  const loadPosts = useCallback(
    async (offset: number) => {
      if (!profile) return;
      const res = await libraryFetch(`/api/activity?user_ids=${profile.id}&limit=${FEED_PAGE_SIZE}&offset=${offset}`);
      if (!res.ok) return;
      const data = await res.json();
      const items: ActivityEvent[] = data.items ?? [];
      if (offset === 0) setPosts(items);
      else setPosts((prev) => [...prev, ...items]);
      setPostsTotal(data.total ?? 0);
    },
    [profile]
  );

  useEffect(() => {
    if (!profile) return;
    (async () => {
      setPostsLoading(true);
      try {
        await loadPosts(0);
      } finally {
        setPostsLoading(false);
      }
    })();
  }, [profile, loadPosts]);

  const loadMorePosts = useCallback(async () => {
    if (loadingMorePosts || posts.length >= postsTotal) return;
    setLoadingMorePosts(true);
    try {
      await loadPosts(posts.length);
    } finally {
      setLoadingMorePosts(false);
    }
  }, [loadingMorePosts, posts.length, postsTotal, loadPosts]);

  if (loading || authLoading) {
    return (
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ProfileHeaderSkeleton />
        {Array.from({ length: 3 }).map((_, i) => (
          <ActivityCardSkeleton key={i} />
        ))}
      </ScrollView>
    );
  }

  if (notFound || !profile) {
    return (
      <View style={styles.centered}>
        <ThemedText themeColor="textSecondary">User not found</ThemedText>
      </View>
    );
  }

  const year = new Date().getFullYear();
  const ordered = [...challenges.filter((c) => c.official), ...challenges.filter((c) => !c.official)];

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      {/* Profile card */}
      <ThemedView type="backgroundElement" style={styles.card}>
        <View style={styles.headerRow}>
          <Image
            source={profile.avatar ? { uri: profile.avatar } : undefined}
            style={[styles.avatar, { backgroundColor: theme.backgroundSelected }]}
            contentFit="cover"
          />
          <View style={styles.headerDetails}>
            <View style={styles.nameRow}>
              <ThemedText type="subtitle" style={styles.name} numberOfLines={1}>
                {profile.name}
              </ThemedText>
              {isLibrarian(profile.role) && (
                <View style={[styles.badge, { backgroundColor: NONS_PRIMARY }]}>
                  <Text style={styles.badgeText}>Librarian</Text>
                </View>
              )}
            </View>
            <ThemedText themeColor="textSecondary">@{profile.handle}</ThemedText>
            <Pressable
              onPress={() => Linking.openURL(`${NONS_APP_URL}/u/${encodeURIComponent(profile.handle)}`)}
              style={styles.nonsLink}
              hitSlop={6}>
              <SymbolView name={OPEN_ICON} tintColor={NONS_PRIMARY} size={13} />
              <Text style={[styles.nonsLinkText, { color: NONS_PRIMARY }]}>View nons profile</Text>
            </Pressable>
          </View>
        </View>

        <View style={[styles.statsRow, { borderTopColor: theme.backgroundSelected }]}>
          {(['book', 'movie', 'series'] as const)
            .filter((tp) => typeCounts[tp] > 0)
            .map((tp) => (
              <View key={tp} style={styles.statItem}>
                <View style={styles.statValueRow}>
                  <SymbolView name={TYPE_SYMBOL[tp]} tintColor={theme.textSecondary} size={14} />
                  <ThemedText type="smallBold">{typeCounts[tp]}</ThemedText>
                </View>
                <ThemedText type="small" themeColor="textSecondary" style={styles.statLabel}>
                  {tp === 'book' ? 'Books' : tp === 'movie' ? 'Films' : 'Series'}
                </ThemedText>
              </View>
            ))}
          {ratedAvg > 0 && (
            <View style={styles.statItem}>
              <View style={styles.statValueRow}>
                <SymbolView name={STAR_ICON} tintColor={NONS_PRIMARY} size={14} />
                <ThemedText type="smallBold">{ratedAvg.toFixed(1)}</ThemedText>
              </View>
              <ThemedText type="small" themeColor="textSecondary" style={styles.statLabel}>
                Avg rating
              </ThemedText>
            </View>
          )}
        </View>
      </ThemedView>

      {/* Stats teaser — /statistics always reads the signed-in user's own
          data (ported from nons-library, which has no per-user stats
          endpoint), so only link it from your own profile. */}
      {isSelf ? (
        <Link href="/statistics" asChild>
          <Pressable style={StyleSheet.flatten([styles.statsTeaser, { backgroundColor: theme.backgroundSelected }])}>
            <View style={[styles.statsChartWrap, { backgroundColor: theme.background }]}>
              <Svg width={STATS_CHART_SIZE} height={STATS_CHART_SIZE} viewBox={`0 0 ${STATS_CHART_SIZE} ${STATS_CHART_SIZE}`}>
                {/* barely-visible grid squares */}
                {STATS_GRID_LINES.map((t) => (
                  <Line
                    key={`v-${t}`}
                    x1={STATS_CHART_PAD + t * STATS_CHART_INNER}
                    y1={STATS_CHART_PAD}
                    x2={STATS_CHART_PAD + t * STATS_CHART_INNER}
                    y2={STATS_CHART_SIZE - STATS_CHART_PAD}
                    stroke="#ffffff"
                    strokeWidth={0.5}
                    opacity={0.12}
                  />
                ))}
                {STATS_GRID_LINES.map((t) => (
                  <Line
                    key={`h-${t}`}
                    x1={STATS_CHART_PAD}
                    y1={STATS_CHART_PAD + t * STATS_CHART_INNER}
                    x2={STATS_CHART_SIZE - STATS_CHART_PAD}
                    y2={STATS_CHART_PAD + t * STATS_CHART_INNER}
                    stroke="#ffffff"
                    strokeWidth={0.5}
                    opacity={0.12}
                  />
                ))}

                {/* faint axis */}
                <Line
                  x1={STATS_CHART_PAD}
                  y1={STATS_CHART_PAD}
                  x2={STATS_CHART_PAD}
                  y2={STATS_CHART_SIZE - STATS_CHART_PAD}
                  stroke="#ffffff"
                  strokeWidth={0.5}
                  opacity={0.3}
                  strokeLinecap="round"
                />
                <Line
                  x1={STATS_CHART_PAD}
                  y1={STATS_CHART_SIZE - STATS_CHART_PAD}
                  x2={STATS_CHART_SIZE - STATS_CHART_PAD}
                  y2={STATS_CHART_SIZE - STATS_CHART_PAD}
                  stroke="#ffffff"
                  strokeWidth={0.5}
                  opacity={0.3}
                  strokeLinecap="round"
                />

                {/* tick marks at each data point */}
                {statsCurveXY.map(({ x }, i) => (
                  <Line
                    key={i}
                    x1={x}
                    y1={STATS_CHART_SIZE - STATS_CHART_PAD}
                    x2={x}
                    y2={STATS_CHART_SIZE - STATS_CHART_PAD + 3}
                    stroke="#ffffff"
                    strokeWidth={0.75}
                    opacity={0.35}
                  />
                ))}

                <Polyline
                  points={STATS_CURVE_POINTS}
                  fill="none"
                  stroke={NONS_PRIMARY}
                  strokeWidth={2.25}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
            <ThemedText type="smallBold" style={styles.statsTeaserText}>
              View your library statistics
            </ThemedText>
            <SymbolView name={CHEVRON_ICON} tintColor={theme.textSecondary} size={14} />
          </Pressable>
        </Link>
      ) : null}

      {/* Library preview */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <SymbolView name={LIBRARY_ICON} tintColor={theme.textSecondary} size={16} />
          <ThemedText type="smallBold">Library</ThemedText>
        </View>
        {!shelfLoading && shown.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.emptyText}>
            Nothing on the shelf yet.
          </ThemedText>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.previewRow}>
            {shown.map((it) => {
              const coverUrl = it.edition?.cover_url || it.media.cover_url;
              const rating = ratings.get(it.media_id);
              return (
                <Link key={it.media_id} href={{ pathname: '/media/[id]', params: { id: String(it.media_id) } }} asChild>
                  <Pressable style={styles.previewItem}>
                    <View style={[styles.previewCoverWrap, { backgroundColor: theme.backgroundSelected }]}>
                      <Image source={coverUrl ? { uri: coverUrl } : undefined} style={styles.previewCover} contentFit="cover" />
                      {rating ? (
                        <View style={styles.previewRatingBadge}>
                          <SymbolView name={STAR_ICON} tintColor={NONS_PRIMARY} size={9} />
                          <Text style={styles.previewRatingText}>{(rating / 2).toFixed(1)}</Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.previewStatusRow}>
                      <View style={[styles.statusDot, { backgroundColor: STATUS_COLOR[it.status] }]} />
                      <Text numberOfLines={1} style={[styles.previewStatusText, { color: theme.textSecondary }]}>
                        {statusLabel(it.status, it.media.type)}
                      </Text>
                    </View>
                    <Text numberOfLines={2} style={[styles.previewTitle, { color: theme.text }]}>
                      {it.edition?.title || it.media.title}
                    </Text>
                  </Pressable>
                </Link>
              );
            })}
          </ScrollView>
        )}

        <Link href={{ pathname: '/u/[id]/library', params: { id: profile.handle } }} asChild>
          <Pressable style={{ ...styles.fullLibraryButton, borderColor: theme.backgroundSelected }}>
            <SymbolView name={LIBRARY_ICON} tintColor={theme.text} size={14} />
            <Text style={{ ...styles.fullLibraryButtonText, color: theme.text }}>Open full library</Text>
          </Pressable>
        </Link>
      </View>

      {/* Challenges */}
      {ordered.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <SymbolView name={TROPHY_ICON} tintColor={theme.textSecondary} size={16} />
            <ThemedText type="smallBold">Challenges</ThemedText>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.previewRow}>
            {ordered.map((c) => (
              <Link key={c.id} href={{ pathname: '/challenge/[uuid]', params: { uuid: c.uuid } }} asChild>
                <Pressable>
                  <ChallengeBadge challenge={c} year={year} />
                </Pressable>
              </Link>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Feed */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <ThemedText type="smallBold">Ratings &amp; reviews</ThemedText>
          {postsTotal > 0 && (
            <ThemedText type="small" themeColor="textSecondary">
              {postsTotal}
            </ThemedText>
          )}
        </View>
        {postsLoading && posts.length === 0 ? (
          // Ghost posts rather than an empty gap while the first page loads —
          // same card shape, so nothing shifts when the real ones arrive.
          <View>
            {Array.from({ length: 3 }).map((_, i) => (
              <ActivityCardSkeleton key={i} />
            ))}
          </View>
        ) : postsTotal === 0 ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.emptyText}>
            No ratings or reviews yet.
          </ThemedText>
        ) : (
          <View>
            {posts.map((p, i) =>
              p.type === 'challenge_joined' ? (
                <ChallengeActivityCard
                  key={`${p.post_id}-${i}`}
                  event={p}
                  friend={{ username: profile.handle, name: profile.name, avatar: profile.avatar }}
                  isMe={isSelf}
                  myAvatar={isSelf ? profile.avatar : undefined}
                />
              ) : (
                <ActivityCard
                  key={`${p.post_id}-${i}`}
                  event={p}
                  friend={{ username: profile.handle, name: profile.name, avatar: profile.avatar }}
                  isMe={isSelf}
                  myAvatar={isSelf ? profile.avatar : undefined}
                />
              )
            )}
            {posts.length < postsTotal && (
              <Pressable onPress={loadMorePosts} disabled={loadingMorePosts} style={styles.loadMoreButton}>
                <ThemedText type="small" themeColor="textSecondary">
                  {loadingMorePosts ? 'Loading…' : 'Load more'}
                </ThemedText>
              </Pressable>
            )}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

// Shield dimensions, and the same pentagon outline as nons-library's
// ChallengeShield clip-path (polygon(0% 0%, 100% 0%, 100% 68%, 50% 100%,
// 0% 68%)) — a flat top/sides with a pointed bottom notch. SVG (not
// clip-path, which RN doesn't support) so the gradient fill and dashed/solid
// border can follow the same outline.
const SHIELD_WIDTH = 96;
const SHIELD_HEIGHT = 112;
const SHIELD_NOTCH_Y = SHIELD_HEIGHT * 0.68;
const SHIELD_POINTS = [
  '0,0',
  `${SHIELD_WIDTH},0`,
  `${SHIELD_WIDTH},${SHIELD_NOTCH_Y}`,
  `${SHIELD_WIDTH / 2},${SHIELD_HEIGHT}`,
  `0,${SHIELD_NOTCH_Y}`,
].join(' ');

// Same gradients as nons-library's OFFICIAL_GRADIENT/COMMUNITY_GRADIENT
// (lib/challenge colors): rich purple for official challenges (the reading
// challenge), brushed silver/graphite for community-authored ones.
const OFFICIAL_GRADIENT: [string, string] = ['#7c4dff', '#2b1a66'];
const COMMUNITY_GRADIENT: [string, string] = ['#9aa0ad', '#3a3d44'];

function ChallengeBadge({ challenge, year }: { challenge: Challenge; year: number }) {
  const target = challenge.target ?? 0;
  const progress = challenge.progress ?? 0;
  const completed = (challenge.completed_at ?? 0) > 0;
  const goalPending = isGoalChallenge(challenge) && target === 0;
  const title = challengeTitle(challenge);
  const isYearly = isYearlyReadingGoal(challenge, year);
  const gradientId = `shield-${challenge.id}`;
  const [from, to] = challenge.official ? OFFICIAL_GRADIENT : COMMUNITY_GRADIENT;

  return (
    <View style={styles.challengeBadge}>
      <Svg width={SHIELD_WIDTH} height={SHIELD_HEIGHT} viewBox={`0 0 ${SHIELD_WIDTH} ${SHIELD_HEIGHT}`}>
        <Defs>
          <LinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={from} />
            <Stop offset="100%" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Polygon
          points={SHIELD_POINTS}
          fill={`url(#${gradientId})`}
          stroke={completed ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.45)'}
          strokeWidth={2}
          strokeDasharray={completed ? undefined : '4,3'}
        />
      </Svg>
      <View style={styles.challengeBadgeOverlay} pointerEvents="none">
        {(challenge.official || isYearly) && <SymbolView name={RIBBON_ICON} tintColor="rgba(255,255,255,0.9)" size={14} />}
        <Text numberOfLines={3} style={styles.challengeBadgeTitle}>
          {title}
        </Text>
        {target > 0 ? (
          <Text style={styles.challengeBadgeSub}>
            {progress}/{target}
          </Text>
        ) : goalPending ? (
          <Text style={styles.challengeBadgeSub}>Set goal</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.six,
  },
  scrollContent: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    // This renders on the Profile tab, where the floating pill tab bar
    // overlays the scroll view — without the inset the last row ("Load more")
    // ends up underneath it. Harmless on /u/[id], which has no tab bar.
    paddingBottom: BottomTabInset + Spacing.three,
    gap: Spacing.four,
  },
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  headerRow: {
    flexDirection: 'row',
    gap: Spacing.three,
    alignItems: 'flex-start',
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  headerDetails: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
  name: {
    fontSize: 20,
    lineHeight: 24,
  },
  badge: {
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
  },
  nonsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: Spacing.one,
  },
  nonsLinkText: {
    fontSize: 12,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.four,
    borderTopWidth: 1,
    paddingTop: Spacing.three,
  },
  statItem: {
    gap: 2,
  },
  statValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statLabel: {
    textTransform: 'uppercase',
    fontSize: 10,
    letterSpacing: 0.4,
  },
  statsTeaser: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Spacing.three,
    padding: Spacing.three,
  },
  statsChartWrap: {
    width: STATS_CHART_SIZE,
    height: STATS_CHART_SIZE,
    borderRadius: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsTeaserText: {
    flex: 1,
  },
  section: {
    gap: Spacing.two,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  emptyText: {
    paddingVertical: Spacing.three,
  },
  previewRow: {
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  previewItem: {
    width: 96,
    gap: 4,
  },
  previewCoverWrap: {
    width: 96,
    aspectRatio: 2 / 3,
    borderRadius: Spacing.one,
    overflow: 'hidden',
  },
  previewCover: {
    width: '100%',
    height: '100%',
  },
  previewRatingBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: Spacing.four,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  previewRatingText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
  },
  previewStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  previewStatusText: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  previewTitle: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  fullLibraryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one,
    borderRadius: Spacing.three,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    marginTop: Spacing.one,
  },
  fullLibraryButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  challengeBadge: {
    width: SHIELD_WIDTH,
    height: SHIELD_HEIGHT,
  },
  challengeBadgeOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
    // The shield tapers to a point at the bottom — nudge content up so it
    // sits in the wider top/middle of the polygon instead of the notch.
    paddingBottom: SHIELD_HEIGHT * 0.16,
    gap: 3,
  },
  challengeBadgeTitle: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    color: '#ffffff',
    textShadowColor: 'rgba(0,0,0,0.25)',
    textShadowRadius: 2,
  },
  challengeBadgeSub: {
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.85)',
  },
  loadMoreButton: {
    alignItems: 'center',
    paddingVertical: Spacing.three,
  },
});

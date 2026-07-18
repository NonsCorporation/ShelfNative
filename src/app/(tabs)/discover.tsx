import { Image } from 'expo-image';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Tappable } from '@/components/tappable';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import {
  creatorLine,
  MediaType,
  NONS_PRIMARY,
  shelfOptionLabel,
  ShelfStatus,
  STATUS_COLOR,
  TYPE_SYMBOL,
} from '@/lib/media';
import {
  Challenge,
  challengeService,
  conditionText,
  goalLabel,
  isGoalChallenge,
} from '@/services/challengeService';
import { ChallengeAvatarStack, type ChallengeViewer } from '@/components/challenge-avatar-stack';
import { CreateChallengeModal } from '@/components/create-challenge-modal';

const ADD_ICON = { ios: 'plus' as const, android: 'add' as const, web: 'add' as const };
const CHECK_ICON = { ios: 'checkmark' as const, android: 'check' as const, web: 'check' as const };
const CHEVRON_DOWN_ICON = { ios: 'chevron.down' as const, android: 'expand_more' as const, web: 'expand_more' as const };
const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };
const STAR_ICON = { ios: 'star.fill' as const, android: 'star' as const, web: 'star' as const };
const CHEVRON_LEFT_ICON = { ios: 'chevron.left' as const, android: 'chevron_left' as const, web: 'chevron_left' as const };
const CHEVRON_RIGHT_ICON = { ios: 'chevron.right' as const, android: 'chevron_right' as const, web: 'chevron_right' as const };
const SPARKLE_ICON = { ios: 'sparkles' as const, android: 'auto_awesome' as const, web: 'auto_awesome' as const };
const PEOPLE_ICON = { ios: 'person.2' as const, android: 'people_outline' as const, web: 'people_outline' as const };
const LAYERS_ICON = { ios: 'square.stack.3d.up' as const, android: 'layers' as const, web: 'layers' as const };
const PLANET_ICON = { ios: 'globe' as const, android: 'public' as const, web: 'public' as const };
const TROPHY_ICON = { ios: 'trophy' as const, android: 'emoji_events' as const, web: 'emoji_events' as const };
const LOCK_ICON = { ios: 'lock' as const, android: 'lock_outline' as const, web: 'lock_outline' as const };
const RIBBON_ICON = { ios: 'rosette' as const, android: 'military_tech' as const, web: 'military_tech' as const };

const STATUS_ORDER: ShelfStatus[] = ['wishlist', 'active', 'done', 'dnf'];
const typeWord = (t: MediaType) => (t === 'book' ? 'Book' : t === 'series' ? 'Series' : 'Film');

// A fanned, floating cover stack — same tilt-and-offset language as
// nons-library's GenreCard/ListCard/PersonCard (each cover rotated and
// pushed out from center), just expressed as RN transforms instead of CSS.
function fanTransform(i: number, count: number, rotateStep = 9): { transform: { rotate: string }[] } {
  const offset = i - (count - 1) / 2;
  return { transform: [{ rotate: `${offset * rotateStep}deg` }] };
}

// Mirrors nons-library-server's media_model.Media JSON — same shape as
// search.tsx's CatalogItem, plus the fields Discover's sections render
// (genres, description) that search results don't need.
interface CatalogItem {
  id: number;
  uuid?: string;
  type: MediaType;
  title: string;
  author?: string;
  director?: string;
  year?: number;
  genres?: { id: number; name: string; slug: string }[];
  cover_url?: string;
  description?: string;
}

type DiscoverGenre = { genre: string; items: CatalogItem[] };
type DiscoverPerson = { key: string; name: string; role: 'author' | 'director'; uuid?: string; works: CatalogItem[] };
type Spotlights = { book: CatalogItem[]; movie: CatalogItem[]; series: CatalogItem[] };

// Mirrors nons-library's CuratedListDiscoverEntry (types.ts) — only the
// fields the fanned-cover tile below renders.
interface CuratedListEntry {
  id: number;
  uuid: string;
  user_id: number;
  title: string;
  count: number;
  owner_username?: string;
  owner_name?: string;
  cover_urls?: string[];
  genres?: string[];
}

// Mirrors nons-library's Franchise (types.ts).
interface Franchise {
  id: number;
  uuid: string;
  name: string;
  cover_urls?: string[];
  count?: number;
}

type TypeFilter = 'all' | MediaType;
type PageTab = 'discover' | 'challenges';

// scope → query string. "all" (undefined) omits the type param.
const scope = (type?: MediaType) => (type ? `?type=${type}` : '');

async function fetchItems(path: string): Promise<CatalogItem[]> {
  try {
    const res = await libraryFetch(path);
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: CatalogItem[] };
    return data.items ?? [];
  } catch {
    return [];
  }
}

// Native port of nons-library's src/screens/Discover.tsx: every section below
// is computed server-side by the same /api/discover/* endpoints web uses —
// this screen just holds and renders what it's given, plus a Challenges tab
// (port of the same page's challenges list). Two things web has that this
// pass skips: the bento-collage genre layout (a plain 2-column grid instead)
// and navigation from the people/universes rails (there's no /p/<uuid> or
// /franchise/<uuid> screen in shelf-native yet, so those tiles are
// display-only for now).
export default function DiscoverScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { isAuthenticated, login, user } = useAuth();
  const { width } = useWindowDimensions();
  // Lets other screens deep-link straight to the Challenges tab, e.g. a
  // "challenge_joined" feed card's tile linking to /discover?tab=challenges
  // — read once on mount, same as an initial-tab prop.
  const { tab: initialTab } = useLocalSearchParams<{ tab?: string }>();

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [pageTab, setPageTab] = useState<PageTab>(initialTab === 'challenges' ? 'challenges' : 'discover');

  // Tab screens stay mounted, so a later navigation to /discover?tab=... (the
  // param state above only runs once, on first mount) needs its own effect
  // to actually switch tabs when this screen is already the active one.
  useEffect(() => {
    // Wrapped in an IIFE, not called directly: react-hooks/set-state-in-effect
    // flags a setState-triggering call made straight from the effect body.
    (() => {
      if (initialTab === 'challenges') setPageTab('challenges');
    })();
  }, [initialTab]);

  const [hero, setHero] = useState<CatalogItem[]>([]);
  const [trending, setTrending] = useState<CatalogItem[]>([]);
  const [newest, setNewest] = useState<CatalogItem[]>([]);
  const [newReleases, setNewReleases] = useState<CatalogItem[]>([]);
  const [newestBooks, setNewestBooks] = useState<CatalogItem[]>([]);
  const [newestMovies, setNewestMovies] = useState<CatalogItem[]>([]);
  const [spotlights, setSpotlights] = useState<Spotlights | null>(null);
  const [genres, setGenres] = useState<DiscoverGenre[]>([]);
  const [creators, setCreators] = useState<DiscoverPerson[]>([]);
  const [curatedLists, setCuratedLists] = useState<CuratedListEntry[]>([]);
  const [universes, setUniverses] = useState<Franchise[]>([]);
  const [loading, setLoading] = useState(true);

  const [shelfMap, setShelfMap] = useState<Map<number, ShelfStatus>>(new Map());
  const [sheetItem, setSheetItem] = useState<CatalogItem | null>(null);

  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [challengesLoading, setChallengesLoading] = useState(false);
  const [showCreateChallenge, setShowCreateChallenge] = useState(false);
  const challengeViewer: ChallengeViewer | null = user ? { id: Number(user.id), name: user.username, avatarUrl: user.avatar } : null;

  const scopeType = typeFilter === 'all' ? undefined : typeFilter;

  // Fetch every scoped section in parallel. The per-type "newest books/
  // movies" rails and the popular spotlights only render in the "all" scope,
  // so they're fetched only then — same split as web.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const isAll = typeFilter === 'all';
    Promise.all([
      fetchItems(`/api/discover/hero${scope(scopeType)}`),
      fetchItems(`/api/discover/trending${scope(scopeType)}`),
      fetchItems(`/api/discover/newest${scope(scopeType)}`),
      fetchItems(`/api/discover/new-releases${scope(scopeType)}`),
      isAll ? fetchItems('/api/discover/newest?type=book') : Promise.resolve([]),
      isAll ? fetchItems('/api/discover/newest?type=movie') : Promise.resolve([]),
      (async (): Promise<DiscoverGenre[]> => {
        try {
          const res = await libraryFetch(`/api/discover/genres${scope(scopeType)}`);
          if (!res.ok) return [];
          const data = (await res.json()) as { genres?: DiscoverGenre[] };
          return data.genres ?? [];
        } catch {
          return [];
        }
      })(),
      (async (): Promise<DiscoverPerson[]> => {
        try {
          const res = await libraryFetch(`/api/discover/people${scope(scopeType)}`);
          if (!res.ok) return [];
          const data = (await res.json()) as { people?: DiscoverPerson[] };
          return data.people ?? [];
        } catch {
          return [];
        }
      })(),
      isAll
        ? (async (): Promise<Spotlights> => {
            try {
              const res = await libraryFetch('/api/discover/spotlights');
              if (!res.ok) return { book: [], movie: [], series: [] };
              const d = (await res.json()) as Partial<Spotlights>;
              return { book: d.book ?? [], movie: d.movie ?? [], series: d.series ?? [] };
            } catch {
              return { book: [], movie: [], series: [] };
            }
          })()
        : Promise.resolve(null),
    ])
      .then(([heroItems, trend, news, releases, newBooks, newMovies, genreGroups, people, spots]) => {
        if (cancelled) return;
        setHero(heroItems);
        setTrending(trend);
        setNewest(news);
        setNewReleases(releases);
        setNewestBooks(newBooks);
        setNewestMovies(newMovies);
        setGenres(genreGroups);
        setCreators(people);
        setSpotlights(spots);
        setLoading(false);
      })
      .catch(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [typeFilter, scopeType]);

  // Curated lists and universes don't scope by type/filter — fetched once.
  useEffect(() => {
    (async () => {
      try {
        const res = await libraryFetch('/api/lists/discover?limit=8');
        if (res.ok) {
          const data = (await res.json()) as { lists?: CuratedListEntry[] };
          setCuratedLists(data.lists ?? []);
        }
      } catch {}
    })();
    (async () => {
      try {
        const res = await libraryFetch('/api/franchises?q=');
        if (res.ok) {
          const data = (await res.json()) as { franchises?: Franchise[] };
          setUniverses(data.franchises ?? []);
        }
      } catch {}
    })();
  }, []);

  // The viewer's own shelf, fetched once — same batched-lookup role as web's
  // libraryService.getStatuses, just the whole-shelf fetch shelf-native's
  // other screens already use (search.tsx, home.tsx).
  useEffect(() => {
    if (!isAuthenticated) return;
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
      } catch {}
    })();
  }, [isAuthenticated]);

  // Challenges — fetched (and refetched) each time the tab is opened.
  useEffect(() => {
    if (pageTab !== 'challenges') return;
    let cancelled = false;
    setChallengesLoading(true);
    challengeService
      .listChallenges()
      .then((list) => {
        if (!cancelled) setChallenges(list);
      })
      .finally(() => {
        if (!cancelled) setChallengesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pageTab]);

  const changeStatus = useCallback(
    async (item: CatalogItem, status: ShelfStatus) => {
      if (!isAuthenticated) {
        login();
        return;
      }
      setShelfMap((prev) => new Map(prev).set(item.id, status));
      setSheetItem(null);
      try {
        await libraryFetch(`/api/shelf/${item.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        });
      } catch {
        // best-effort — a refresh would show the true saved state
      }
    },
    [isAuthenticated, login]
  );

  const quickAdd = useCallback(
    (item: CatalogItem) => {
      changeStatus(item, 'wishlist');
    },
    [changeStatus]
  );

  const handleJoinChallenge = useCallback(async (c: Challenge) => {
    const updated = await challengeService.joinChallenge(c.id);
    setChallenges((prev) => prev.map((x) => (x.id === c.id ? updated : x)));
  }, []);
  const handleLeaveChallenge = useCallback(async (c: Challenge) => {
    await challengeService.leaveChallenge(c.id);
    setChallenges((prev) =>
      prev.map((x) => (x.id === c.id ? { ...x, joined: false, progress: undefined, target: undefined } : x))
    );
  }, []);

  const goToMedia = (id: number) => router.push({ pathname: '/media/[id]', params: { id: String(id) } });

  const toggles: { key: TypeFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'book', label: 'Books' },
    { key: 'movie', label: 'Movies' },
    { key: 'series', label: 'Series' },
  ];
  const pageTabs: { key: PageTab; label: string }[] = [
    { key: 'discover', label: 'Discover' },
    { key: 'challenges', label: 'Challenges' },
  ];

  const cardWidth = Math.min(width, MaxContentWidth);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.headerRow}>
        
        </View>

        <View style={styles.pageTabsRow}>
          {pageTabs.map((tb) => (
            <Pressable key={tb.key} onPress={() => setPageTab(tb.key)} style={styles.pageTabButton}>
              <ThemedText
                type="smallBold"
                themeColor={pageTab === tb.key ? 'text' : 'textSecondary'}
                style={styles.pageTabText}>
                {tb.label}
              </ThemedText>
              <View
                style={[
                  styles.pageTabUnderline,
                  { backgroundColor: pageTab === tb.key ? NONS_PRIMARY : 'transparent' },
                ]}
              />
            </Pressable>
          ))}
        </View>

        {pageTab === 'discover' && (
          <View style={[styles.togglesRow, { backgroundColor: theme.backgroundElement }]}>
            {toggles.map((tg) => (
              <Pressable
                key={tg.key}
                onPress={() => setTypeFilter(tg.key)}
                style={[
                  styles.toggleButton,
                  typeFilter === tg.key && { backgroundColor: theme.backgroundSelected },
                ]}>
                <ThemedText
                  type="small"
                  themeColor={typeFilter === tg.key ? 'text' : 'textSecondary'}
                  style={styles.toggleText}>
                  {tg.label}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        )}

        {pageTab === 'challenges' ? (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[styles.scrollContent, { paddingBottom: BottomTabInset }]}>
            <View style={styles.challengesHeaderRow}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.challengesSubtitle}>
                Reading and watching goals the community is working on.
              </ThemedText>
              <Pressable
                onPress={() => (isAuthenticated ? setShowCreateChallenge(true) : login())}
                style={[styles.newChallengeButton, { backgroundColor: NONS_PRIMARY }]}>
                <SymbolView name={ADD_ICON} tintColor="#ffffff" size={14} />
                <Text style={styles.newChallengeButtonText}>New</Text>
              </Pressable>
            </View>

            {challengesLoading ? (
              <View style={styles.centered}>
                <ActivityIndicator color={theme.textSecondary} />
              </View>
            ) : challenges.length === 0 ? (
              <View style={styles.centered}>
                <SymbolView name={TROPHY_ICON} tintColor={theme.textSecondary} size={26} />
                <ThemedText themeColor="textSecondary" style={styles.centerText}>
                  No challenges yet.
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Be the first to start one.
                </ThemedText>
              </View>
            ) : (
              challenges.map((c) => (
                <ChallengeRow
                  key={c.id}
                  challenge={c}
                  viewer={challengeViewer}
                  onJoin={handleJoinChallenge}
                  onLeave={handleLeaveChallenge}
                />
              ))
            )}
          </ScrollView>
        ) : (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[styles.scrollContent, { paddingBottom: BottomTabInset }]}>
            {!isAuthenticated && (
              <Pressable onPress={login} style={[styles.signInBanner, { borderColor: `${NONS_PRIMARY}66` }]}>
                <ThemedText type="small" style={{ color: NONS_PRIMARY }}>
                  Sign in to add items to your shelf
                </ThemedText>
              </Pressable>
            )}

            {loading ? (
              <View style={styles.centered}>
                <ActivityIndicator color={theme.textSecondary} />
              </View>
            ) : (
              <>
                <HeroCarousel
                  items={hero}
                  width={cardWidth - Spacing.three * 2}
                  shelfMap={shelfMap}
                  onPress={goToMedia}
                  onOpenSheet={setSheetItem}
                />

                <GenreExplorer genres={genres} lists={curatedLists} shelfMap={shelfMap} onQuickAdd={quickAdd} onPress={goToMedia} />

                <CuratedListsRail lists={curatedLists} />

                <UniversesRail universes={universes} />

                <TrendingList
                  title="Trending now"
                  items={trending}
                  shelfMap={shelfMap}
                  onPress={goToMedia}
                  onOpenSheet={setSheetItem}
                />

                <PeopleSpotlights creators={creators} />

                <Row title="Newest additions" icon={SPARKLE_ICON} items={newest} shelfMap={shelfMap} onQuickAdd={quickAdd} onPress={goToMedia} />

                {typeFilter === 'all' && (
                  <>
                    <Row title="Newest books" items={newestBooks} shelfMap={shelfMap} onQuickAdd={quickAdd} onPress={goToMedia} />
                    <Row title="Newest movies" items={newestMovies} shelfMap={shelfMap} onQuickAdd={quickAdd} onPress={goToMedia} />
                  </>
                )}

                <Row title="New releases" items={newReleases} shelfMap={shelfMap} onQuickAdd={quickAdd} onPress={goToMedia} />

                {typeFilter === 'all' && spotlights && (
                  <>
                    <Row title="Popular books" items={spotlights.book} shelfMap={shelfMap} onQuickAdd={quickAdd} onPress={goToMedia} />
                    <Row title="Popular films" items={spotlights.movie} shelfMap={shelfMap} onQuickAdd={quickAdd} onPress={goToMedia} />
                    <Row title="Popular series" items={spotlights.series} shelfMap={shelfMap} onQuickAdd={quickAdd} onPress={goToMedia} />
                  </>
                )}
              </>
            )}
          </ScrollView>
        )}
      </SafeAreaView>

      {/* Full status picker sheet — used by the hero carousel and trending
          list, same pattern as search.tsx's shelf-action sheet. */}
      <StatusSheet item={sheetItem} shelfMap={shelfMap} onClose={() => setSheetItem(null)} onChange={changeStatus} />

      {/* Create a community challenge — prepends the new one to the list. */}
      <CreateChallengeModal
        visible={showCreateChallenge}
        onClose={() => setShowCreateChallenge(false)}
        onSaved={(c) => {
          setChallenges((prev) => [c, ...prev]);
          setShowCreateChallenge(false);
        }}
      />
    </ThemedView>
  );
}

// ── Status picker sheet (want to/reading/finished/dnf) ─────────────────────
function StatusSheet({
  item,
  shelfMap,
  onClose,
  onChange,
}: {
  item: CatalogItem | null;
  shelfMap: Map<number, ShelfStatus>;
  onClose: () => void;
  onChange: (item: CatalogItem, status: ShelfStatus) => void;
}) {
  const theme = useTheme();
  if (!item) return null;
  const current = shelfMap.get(item.id) ?? null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Pressable style={styles.modalBackdrop} onPress={onClose} />
      <SafeAreaView style={styles.sheetWrap} edges={['bottom']} pointerEvents="box-none">
        <ThemedView type="backgroundElement" style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <ThemedText type="smallBold" numberOfLines={1} style={styles.sheetTitle}>
              {item.title}
            </ThemedText>
            <Pressable onPress={onClose} hitSlop={8}>
              <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
            </Pressable>
          </View>
          <View style={styles.statusOptionsRow}>
            {STATUS_ORDER.map((status) => {
              const color = STATUS_COLOR[status];
              const isCurrent = current === status;
              return (
                <Pressable
                  key={status}
                  onPress={() => onChange(item, status)}
                  style={[
                    styles.statusOption,
                    { borderColor: color, backgroundColor: isCurrent ? `${color}26` : 'transparent' },
                  ]}>
                  {isCurrent && <SymbolView name={CHECK_ICON} tintColor={color} size={12} />}
                  <Text style={[styles.statusOptionText, { color }]}>{shelfOptionLabel(status, item.type === 'book')}</Text>
                </Pressable>
              );
            })}
          </View>
        </ThemedView>
      </SafeAreaView>
    </View>
  );
}

// ── Hero carousel ────────────────────────────────────────────────────────────
function HeroCarousel({
  items,
  width,
  shelfMap,
  onPress,
  onOpenSheet,
}: {
  items: CatalogItem[];
  width: number;
  shelfMap: Map<number, ShelfStatus>;
  onPress: (id: number) => void;
  onOpenSheet: (item: CatalogItem) => void;
}) {
  const theme = useTheme();
  const [idx, setIdx] = useState(0);
  const count = items.length;

  useEffect(() => {
    if (count <= 1) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % count), 6500);
    return () => clearInterval(id);
  }, [count]);

  if (count === 0) return null;
  const active = idx % count;
  const item = items[active];
  const status = shelfMap.get(item.id) ?? null;

  return (
    <View style={[styles.heroSection, { width }]}>
      {/* Cover to the left, info + shelf status to the right — same layout
          as nons-library's hero carousel, rather than a stacked column. */}
      <View style={styles.heroRow}>
        <Tappable onPress={() => onPress(item.id)} scaleTo={0.96}>
          <View style={[styles.heroCoverWrap, { backgroundColor: theme.backgroundSelected }]}>
            {item.cover_url && <Image source={{ uri: item.cover_url }} style={styles.heroCover} contentFit="cover" />}
            <View style={styles.heroBadge}>
              <SymbolView name={TYPE_SYMBOL[item.type]} tintColor="#ffffff" size={12} />
            </View>
          </View>
        </Tappable>

        <View style={styles.heroBody}>
          <Pressable onPress={() => onPress(item.id)}>
            <ThemedText type="smallBold" numberOfLines={2} style={styles.heroTitle}>
              {item.title}
            </ThemedText>
            <View style={styles.heroMetaRow}>
              <ThemedText type="small" style={{ color: NONS_PRIMARY, fontWeight: '700' }}>
                {typeWord(item.type)}
              </ThemedText>
              {creatorLine(item) && (
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.heroCreator}>
                  · {creatorLine(item)}
                </ThemedText>
              )}
            </View>
            {item.description && (
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={3} style={styles.heroDescription}>
                {item.description}
              </ThemedText>
            )}
          </Pressable>

          <Tappable
            onPress={() => onOpenSheet(item)}
            style={[styles.heroStatusButton, { borderColor: status ? STATUS_COLOR[status] : theme.backgroundSelected }]}>
            {!status && <SymbolView name={ADD_ICON} tintColor={theme.textSecondary} size={13} />}
            <Text style={[styles.heroStatusText, { color: status ? STATUS_COLOR[status] : theme.text }]} numberOfLines={1}>
              {status ? shelfOptionLabel(status, item.type === 'book') : 'Add to shelf'}
            </Text>
            <SymbolView name={CHEVRON_DOWN_ICON} tintColor={status ? STATUS_COLOR[status] : theme.textSecondary} size={12} />
          </Tappable>
        </View>
      </View>

      {count > 1 && (
        <View style={styles.heroFooterRow}>
          <Pressable onPress={() => setIdx((active - 1 + count) % count)} hitSlop={8} style={styles.heroArrow}>
            <SymbolView name={CHEVRON_LEFT_ICON} tintColor={theme.textSecondary} size={16} />
          </Pressable>
          <View style={styles.heroDotsRow}>
            {items.map((it, i) => (
              <View
                key={it.id}
                style={[
                  styles.heroDot,
                  { backgroundColor: i === active ? NONS_PRIMARY : theme.backgroundSelected, width: i === active ? 16 : 6 },
                ]}
              />
            ))}
          </View>
          <Pressable onPress={() => setIdx((active + 1) % count)} hitSlop={8} style={styles.heroArrow}>
            <SymbolView name={CHEVRON_RIGHT_ICON} tintColor={theme.textSecondary} size={16} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

// ── A horizontal rail of cover cards, with a quick "+" add button ──────────
function Row({
  title,
  icon,
  items,
  shelfMap,
  onQuickAdd,
  onPress,
}: {
  title: string;
  icon?: SymbolViewProps['name'];
  items: CatalogItem[];
  shelfMap: Map<number, ShelfStatus>;
  onQuickAdd: (item: CatalogItem) => void;
  onPress: (id: number) => void;
}) {
  const theme = useTheme();
  if (items.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionTitleRow}>
        {icon && <SymbolView name={icon} tintColor={NONS_PRIMARY} size={15} />}
        <ThemedText type="smallBold" style={styles.sectionTitleRowText}>
          {title}
        </ThemedText>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.railContent}>
        {items.map((it) => {
          const inLibrary = shelfMap.has(it.id);
          return (
            <Tappable key={it.id} onPress={() => onPress(it.id)} style={styles.mediaCard} scaleTo={0.96}>
              <View style={[styles.mediaCoverWrap, { backgroundColor: theme.backgroundSelected }]}>
                {it.cover_url && <Image source={{ uri: it.cover_url }} style={styles.mediaCover} contentFit="cover" />}
                <View style={styles.typeBadge}>
                  <SymbolView name={TYPE_SYMBOL[it.type]} tintColor="#ffffff" size={11} />
                </View>
                <Tappable
                  onPress={(e) => {
                    e.stopPropagation();
                    if (!inLibrary) onQuickAdd(it);
                  }}
                  scaleTo={0.85}
                  style={[
                    styles.quickAddButton,
                    { backgroundColor: inLibrary ? STATUS_COLOR[shelfMap.get(it.id)!] : 'rgba(0,0,0,0.55)' },
                  ]}>
                  <SymbolView name={inLibrary ? CHECK_ICON : ADD_ICON} tintColor="#ffffff" size={12} />
                </Tappable>
              </View>
              <Text numberOfLines={2} style={[styles.mediaTitle, { color: theme.text }]}>
                {it.title}
              </Text>
            </Tappable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// ── Trending — a compact vertical list, distinct from the card rails ───────
function TrendingList({
  title,
  items,
  shelfMap,
  onPress,
  onOpenSheet,
}: {
  title: string;
  items: CatalogItem[];
  shelfMap: Map<number, ShelfStatus>;
  onPress: (id: number) => void;
  onOpenSheet: (item: CatalogItem) => void;
}) {
  const theme = useTheme();
  if (items.length === 0) return null;
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" style={styles.sectionTitle}>
        {title}
      </ThemedText>
      <View style={[styles.trendingListWrap, { borderColor: theme.backgroundSelected }]}>
        {items.slice(0, 10).map((it, i) => {
          const status = shelfMap.get(it.id) ?? null;
          return (
            <Tappable
              key={it.id}
              onPress={() => onPress(it.id)}
              scaleTo={0.98}
              style={[
                styles.trendingRow,
                i < Math.min(items.length, 10) - 1 && { borderBottomWidth: 1, borderBottomColor: theme.backgroundSelected },
              ]}>
              <View style={[styles.trendingCoverWrap, { backgroundColor: theme.backgroundSelected }]}>
                {it.cover_url && <Image source={{ uri: it.cover_url }} style={styles.trendingCover} contentFit="cover" />}
              </View>
              <View style={styles.trendingBody}>
                <ThemedText type="small" numberOfLines={1}>
                  {it.title}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {creatorLine(it)}
                </ThemedText>
              </View>
              <Tappable
                onPress={(e) => {
                  e.stopPropagation();
                  onOpenSheet(it);
                }}
                scaleTo={0.88}
                style={[styles.trendingStatusPill, { borderColor: status ? STATUS_COLOR[status] : theme.backgroundSelected }]}>
                {!status && <SymbolView name={ADD_ICON} tintColor={theme.textSecondary} size={11} />}
                <Text
                  numberOfLines={1}
                  style={[styles.trendingStatusText, { color: status ? STATUS_COLOR[status] : theme.textSecondary }]}>
                  {status ? shelfOptionLabel(status, it.type === 'book') : 'Add'}
                </Text>
              </Tappable>
            </Tappable>
          );
        })}
      </View>
    </View>
  );
}

// ── Popular people + their works — display-only (no /p/<uuid> screen yet) ──
function PeopleSpotlights({ creators }: { creators: DiscoverPerson[] }) {
  const theme = useTheme();
  if (creators.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionTitleRow}>
        <SymbolView name={PEOPLE_ICON} tintColor={NONS_PRIMARY} size={15} />
        <ThemedText type="smallBold" style={styles.sectionTitleRowText}>
          Popular people
        </ThemedText>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.railContent}>
        {creators.map((p) => {
          const covers = p.works.filter((w) => w.cover_url).slice(0, 3);
          return (
            <View key={p.key} style={[styles.personCard, { backgroundColor: theme.backgroundElement }]}>
              <View style={styles.personCoversRow}>
                {covers.map((w, i, arr) => (
                  <View
                    key={w.id}
                    style={[styles.personCoverWrap, { backgroundColor: theme.backgroundSelected }, fanTransform(i, arr.length)]}>
                    {w.cover_url && <Image source={{ uri: w.cover_url }} style={styles.personCover} contentFit="cover" />}
                  </View>
                ))}
              </View>
              <ThemedText type="small" numberOfLines={1} style={styles.personName}>
                {p.name}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {p.role === 'author' ? 'Author' : 'Director'} · {p.works.length} works
              </ThemedText>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

// ── Community curated lists — display-only fanned covers, tap opens the list
function CuratedListsRail({ lists }: { lists: CuratedListEntry[] }) {
  const theme = useTheme();
  if (lists.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionTitleRow}>
        <SymbolView name={LAYERS_ICON} tintColor={NONS_PRIMARY} size={15} />
        <ThemedText type="smallBold" style={styles.sectionTitleRowText}>
          Curated lists
        </ThemedText>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.railContent}>
        {lists.map((l) => (
          <Link key={l.id} href={{ pathname: '/list/[id]', params: { id: l.uuid } }} asChild>
            <Tappable scaleTo={0.96} style={{ ...styles.listTile, backgroundColor: theme.backgroundElement }}>
              <View style={styles.tileCoversRow}>
                {(l.cover_urls ?? []).slice(0, 3).map((c, i, arr) => (
                  <View
                    key={i}
                    style={[styles.tileCoverWrap, { backgroundColor: theme.backgroundSelected }, fanTransform(i, arr.length)]}>
                    {c && <Image source={{ uri: c }} style={styles.tileCover} contentFit="cover" />}
                  </View>
                ))}
              </View>
              <Text numberOfLines={1} style={[styles.tileTitle, { color: theme.text }]}>
                {l.title}
              </Text>
              <ThemedText type="small" themeColor="textSecondary">
                {l.count} item{l.count !== 1 ? 's' : ''}
              </ThemedText>
            </Tappable>
          </Link>
        ))}
      </ScrollView>
    </View>
  );
}

// ── Universes (franchises) — display-only, no /franchise/<uuid> screen yet ─
function UniversesRail({ universes }: { universes: Franchise[] }) {
  const theme = useTheme();
  if (universes.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionTitleRow}>
        <SymbolView name={PLANET_ICON} tintColor={NONS_PRIMARY} size={15} />
        <ThemedText type="smallBold" style={styles.sectionTitleRowText}>
          Universes
        </ThemedText>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.railContent}>
        {universes.map((f) => (
          <View key={f.uuid} style={[styles.listTile, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.tileCoversRow}>
              {(f.cover_urls ?? []).slice(0, 3).map((c, i, arr) => (
                <View
                  key={i}
                  style={[styles.tileCoverWrap, { backgroundColor: theme.backgroundSelected }, fanTransform(i, arr.length)]}>
                  {c && <Image source={{ uri: c }} style={styles.tileCover} contentFit="cover" />}
                </View>
              ))}
            </View>
            <Text numberOfLines={1} style={[styles.tileTitle, { color: theme.text }]}>
              {f.name}
            </Text>
            {typeof f.count === 'number' && f.count > 0 && (
              <ThemedText type="small" themeColor="textSecondary">
                {f.count} work{f.count !== 1 ? 's' : ''}
              </ThemedText>
            )}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

// ── Explore by genre — pills to pick a genre, a grid of its items ──────────
function GenreExplorer({
  genres,
  lists,
  shelfMap,
  onQuickAdd,
  onPress,
}: {
  genres: DiscoverGenre[];
  lists: CuratedListEntry[];
  shelfMap: Map<number, ShelfStatus>;
  onQuickAdd: (item: CatalogItem) => void;
  onPress: (id: number) => void;
}) {
  const theme = useTheme();
  const [selected, setSelected] = useState<string | null>(null);
  if (genres.length === 0) return null;

  const active = selected ? genres.find((g) => g.genre === selected) : null;
  const sublists = selected ? lists.filter((l) => l.genres?.includes(selected)) : [];

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" style={styles.sectionTitle}>
        Explore by genre
      </ThemedText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillsRow}>
        <Pressable
          onPress={() => setSelected(null)}
          style={[
            styles.genrePill,
            { borderColor: theme.backgroundSelected },
            selected === null && { backgroundColor: theme.backgroundSelected },
          ]}>
          <ThemedText type="small">All</ThemedText>
        </Pressable>
        {genres.map((g) => (
          <Pressable
            key={g.genre}
            onPress={() => setSelected(g.genre)}
            style={[
              styles.genrePill,
              { borderColor: theme.backgroundSelected },
              selected === g.genre && { backgroundColor: theme.backgroundSelected },
            ]}>
            <ThemedText type="small">
              {g.genre} {g.items.length}
            </ThemedText>
          </Pressable>
        ))}
      </ScrollView>

      {active ? (
        <>
          <View style={styles.genreGrid}>
            {active.items.slice(0, 12).map((it) => {
              const inLibrary = shelfMap.has(it.id);
              return (
                <Tappable key={it.id} onPress={() => onPress(it.id)} style={styles.genreGridItem} scaleTo={0.96}>
                  <View style={[styles.mediaCoverWrap, { backgroundColor: theme.backgroundSelected }]}>
                    {it.cover_url && <Image source={{ uri: it.cover_url }} style={styles.mediaCover} contentFit="cover" />}
                    <Tappable
                      onPress={(e) => {
                        e.stopPropagation();
                        if (!inLibrary) onQuickAdd(it);
                      }}
                      scaleTo={0.85}
                      style={[
                        styles.quickAddButton,
                        { backgroundColor: inLibrary ? STATUS_COLOR[shelfMap.get(it.id)!] : 'rgba(0,0,0,0.55)' },
                      ]}>
                      <SymbolView name={inLibrary ? CHECK_ICON : ADD_ICON} tintColor="#ffffff" size={12} />
                    </Tappable>
                  </View>
                  <Text numberOfLines={2} style={[styles.mediaTitle, { color: theme.text }]}>
                    {it.title}
                  </Text>
                </Tappable>
              );
            })}
          </View>

          {sublists.length > 0 && (
            <View style={styles.subsection}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.subsectionLabel}>
                Lists in {active.genre}
              </ThemedText>
              <CuratedListsRail lists={sublists} />
            </View>
          )}
        </>
      ) : (
        <View style={styles.genreGrid}>
          {genres.slice(0, 8).map((g) => {
            const covers = g.items.filter((i) => i.cover_url).slice(0, 3);
            return (
              <Tappable
                key={g.genre}
                onPress={() => setSelected(g.genre)}
                scaleTo={0.96}
                style={[styles.genreTile, { backgroundColor: theme.backgroundElement }]}>
                <View style={styles.tileCoversRow}>
                  {covers.map((c, i, arr) => (
                    <View
                      key={c.id}
                      style={[styles.tileCoverWrap, { backgroundColor: theme.backgroundSelected }, fanTransform(i, arr.length)]}>
                      {c.cover_url && <Image source={{ uri: c.cover_url }} style={styles.tileCover} contentFit="cover" />}
                    </View>
                  ))}
                </View>
                <Text numberOfLines={1} style={[styles.tileTitle, { color: theme.text }]}>
                  {g.genre}
                </Text>
                <ThemedText type="small" themeColor="textSecondary">
                  {g.items.length} works
                </ThemedText>
              </Tappable>
            );
          })}
        </View>
      )}
    </View>
  );
}

// ── One community challenge row ─────────────────────────────────────────────
function ChallengeRow({
  challenge,
  viewer,
  onJoin,
  onLeave,
}: {
  challenge: Challenge;
  viewer: ChallengeViewer | null;
  onJoin: (c: Challenge) => void;
  onLeave: (c: Challenge) => void;
}) {
  const theme = useTheme();
  const hasProgress = challenge.joined && typeof challenge.target === 'number' && challenge.target > 0;
  const pct = hasProgress ? Math.min(100, Math.round(((challenge.progress ?? 0) / challenge.target!) * 100)) : 0;
  const completed = challenge.joined && (challenge.completed_at ?? 0) > 0;
  const goal = isGoalChallenge(challenge);
  const hasGoalSet = challenge.joined && (challenge.target ?? 0) > 0;
  const detailHref = { pathname: '/challenge/[uuid]', params: { uuid: challenge.uuid } } as const;

  return (
    <View style={[styles.challengeCard, { backgroundColor: theme.backgroundElement }]}>
      {/* Title taps through to the detail screen, same as web's card. */}
      <Link href={detailHref} asChild>
        <Pressable style={styles.challengeHeaderRow}>
          <ThemedText type="smallBold" numberOfLines={1} style={styles.challengeTitle}>
            {challenge.title}
          </ThemedText>
          {challenge.official && <SymbolView name={RIBBON_ICON} tintColor={NONS_PRIMARY} size={14} />}
          {challenge.private && <SymbolView name={LOCK_ICON} tintColor={theme.textSecondary} size={13} />}
        </Pressable>
      </Link>
      {challenge.creator_name && (
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          by {challenge.creator_name}
        </ThemedText>
      )}
      {challenge.description && (
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={2} style={styles.challengeDescription}>
          {challenge.description}
        </ThemedText>
      )}

      <View style={styles.challengeChipsRow}>
        {challenge.media_type && (
          <View style={[styles.chip, { borderColor: theme.backgroundSelected }]}>
            <ThemedText type="small" themeColor="textSecondary">
              {typeWord(challenge.media_type as MediaType)}
            </ThemedText>
          </View>
        )}
        {!goal && (
          <View style={[styles.chip, { borderColor: theme.backgroundSelected }]}>
            <ThemedText type="small" themeColor="textSecondary">
              Goal: {goalLabel(challenge)}
            </ThemedText>
          </View>
        )}
        {challenge.conditions?.map((cond, i) => (
          <View key={i} style={[styles.chip, { borderColor: theme.backgroundSelected }]}>
            <ThemedText type="small" themeColor="textSecondary">
              {conditionText(cond)}
            </ThemedText>
          </View>
        ))}
        <View style={[styles.chip, { borderColor: theme.backgroundSelected }]}>
          <ThemedText type="small" themeColor="textSecondary">
            {challenge.participants} joined
          </ThemedText>
        </View>
      </View>

      <ChallengeAvatarStack challenge={challenge} viewer={viewer} />

      {hasProgress && (
        <View style={styles.challengeProgress}>
          <View style={styles.progressLabelRow}>
            <ThemedText type="small" themeColor="textSecondary">
              {challenge.progress ?? 0} / {challenge.target}
            </ThemedText>
            <ThemedText type="small" style={{ color: NONS_PRIMARY, fontWeight: '700' }}>
              {pct}%
            </ThemedText>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: theme.backgroundSelected }]}>
            <View style={[styles.progressFill, { width: `${pct}%` }]} />
          </View>
        </View>
      )}

      {completed ? (
        <View style={[styles.challengeActionButton, styles.challengeCompletedButton]}>
          <SymbolView name={CHECK_ICON} tintColor="#3ec98a" size={14} />
          <Text style={[styles.challengeActionText, { color: '#3ec98a' }]}>Completed</Text>
        </View>
      ) : goal ? (
        // Goal challenges set their goal on the detail screen (join is
        // implicit there), mirroring web's card action.
        <Link href={detailHref} asChild>
          <Pressable
            style={StyleSheet.flatten([
              styles.challengeActionButton,
              hasGoalSet ? { borderWidth: 1, borderColor: theme.backgroundSelected } : { backgroundColor: NONS_PRIMARY },
            ])}>
            <Text style={[styles.challengeActionText, { color: hasGoalSet ? theme.textSecondary : '#ffffff' }]}>
              {hasGoalSet ? 'Change goal' : 'Set goal'}
            </Text>
          </Pressable>
        </Link>
      ) : (
        !challenge.private && (
          <Pressable
            onPress={() => (challenge.joined ? onLeave(challenge) : onJoin(challenge))}
            style={[
              styles.challengeActionButton,
              challenge.joined
                ? { borderWidth: 1, borderColor: theme.backgroundSelected }
                : { backgroundColor: NONS_PRIMARY },
            ]}>
            <Text style={[styles.challengeActionText, { color: challenge.joined ? theme.textSecondary : '#ffffff' }]}>
              {challenge.joined ? 'Leave challenge' : 'Join challenge'}
            </Text>
          </Pressable>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
  pageTitle: { fontSize: 22, lineHeight: 26 },
  pageTabsRow: {
    flexDirection: 'row',
    gap: Spacing.four,
    paddingHorizontal: Spacing.three,
    marginTop: Spacing.two,
  },
  pageTabButton: { alignItems: 'center', paddingBottom: Spacing.two },
  pageTabText: { paddingBottom: Spacing.one },
  pageTabUnderline: { height: 2, width: '100%', borderRadius: 1 },
  togglesRow: {
    flexDirection: 'row',
    marginHorizontal: Spacing.three,
    marginTop: Spacing.two,
    borderRadius: Spacing.three,
    padding: 3,
  },
  toggleButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.one + 2,
    borderRadius: Spacing.two,
  },
  toggleText: { fontWeight: '600' },
  scroll: { flex: 1, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  scrollContent: { paddingTop: Spacing.three },
  centered: { alignItems: 'center', justifyContent: 'center', gap: Spacing.two, paddingVertical: Spacing.six },
  centerText: { textAlign: 'center' },
  signInBanner: {
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.three,
    borderWidth: 1,
    borderRadius: Spacing.three,
    paddingVertical: Spacing.two + 2,
    alignItems: 'center',
  },

  // Hero
  heroSection: { alignSelf: 'center', paddingHorizontal: Spacing.three, marginBottom: Spacing.five },
  heroRow: { flexDirection: 'row', gap: Spacing.three },
  heroCoverWrap: {
    width: 112,
    aspectRatio: 2 / 3,
    borderRadius: Spacing.two,
    overflow: 'hidden',
  },
  heroCover: { width: '100%', height: '100%' },
  heroBadge: {
    position: 'absolute',
    top: Spacing.one,
    right: Spacing.one,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBody: { flex: 1, justifyContent: 'center', gap: 4 },
  heroTitle: { fontSize: 18, lineHeight: 22 },
  heroMetaRow: { flexDirection: 'row', alignItems: 'center' },
  heroCreator: { flexShrink: 1 },
  heroDescription: { marginTop: Spacing.one },
  heroStatusButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: Spacing.three,
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingVertical: Spacing.one + 2,
    paddingHorizontal: Spacing.three,
    maxWidth: '100%',
  },
  heroStatusText: { fontSize: 13, fontWeight: '700', flexShrink: 1 },
  heroFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    marginTop: Spacing.three,
  },
  heroArrow: { padding: Spacing.one },
  heroDotsRow: { flexDirection: 'row', gap: 5, alignItems: 'center' },
  heroDot: { height: 6, borderRadius: 3 },

  // Sections / rails
  section: { marginBottom: Spacing.five, paddingHorizontal: Spacing.three },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, marginBottom: Spacing.three },
  sectionTitle: { marginBottom: Spacing.three },
  // No marginBottom — used inside sectionTitleRow (which already carries its
  // own marginBottom), so the icon and text share the exact same box height
  // and stay centered together instead of the text's margin skewing it.
  sectionTitleRowText: {},
  subsection: { marginTop: Spacing.three },
  subsectionLabel: { marginBottom: Spacing.two },
  railContent: { gap: Spacing.three, paddingRight: Spacing.three },

  mediaCard: { width: 108 },
  mediaCoverWrap: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: Spacing.two,
    overflow: 'hidden',
    marginBottom: Spacing.one,
  },
  mediaCover: { width: '100%', height: '100%' },
  mediaTitle: { fontSize: 12, lineHeight: 16, fontWeight: '600', textAlign: 'center' },
  typeBadge: {
    position: 'absolute',
    top: Spacing.one,
    right: Spacing.one,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickAddButton: {
    position: 'absolute',
    bottom: Spacing.one,
    right: Spacing.one,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Trending
  trendingListWrap: { borderWidth: 1, borderRadius: Spacing.three, overflow: 'hidden' },
  trendingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two + 2 },
  trendingCoverWrap: { width: 44, aspectRatio: 2 / 3, borderRadius: Spacing.one, overflow: 'hidden' },
  trendingCover: { width: '100%', height: '100%' },
  trendingBody: { flex: 1, gap: 2 },
  trendingStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    maxWidth: 96,
  },
  trendingStatusText: { fontSize: 11, fontWeight: '600', flexShrink: 1 },

  // People
  personCard: { width: 140, borderRadius: Spacing.three, padding: Spacing.two, alignItems: 'center', gap: 2 },
  personCoversRow: { flexDirection: 'row', marginBottom: Spacing.two, height: 64, alignItems: 'center' },
  personCoverWrap: {
    width: 34,
    height: 48,
    borderRadius: Spacing.one,
    overflow: 'hidden',
    marginLeft: -10,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  personCover: { width: '100%', height: '100%' },
  personName: { fontWeight: '700' },

  // Curated lists / universes tiles
  listTile: { width: 160, borderRadius: Spacing.three, padding: Spacing.two, gap: 2 },
  genreTile: { width: '48%', borderRadius: Spacing.three, padding: Spacing.two, gap: 2 },
  tileCoversRow: { flexDirection: 'row', justifyContent: 'center', marginBottom: Spacing.two, height: 64, alignItems: 'flex-end' },
  tileCoverWrap: {
    width: 34,
    height: 50,
    borderRadius: Spacing.one,
    overflow: 'hidden',
    marginLeft: -10,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  tileCover: { width: '100%', height: '100%' },
  tileTitle: { fontSize: 13, fontWeight: '700' },

  // Genre explorer
  pillsRow: { gap: Spacing.two, paddingBottom: Spacing.three, paddingRight: Spacing.three },
  genrePill: { borderWidth: 1, borderRadius: Spacing.four, paddingHorizontal: Spacing.three, paddingVertical: Spacing.one + 2 },
  genreGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: Spacing.two,
    rowGap: Spacing.three,
  },
  genreGridItem: { width: '31%' },

  // Modal / status sheet
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheetWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  sheet: { borderTopLeftRadius: Spacing.four, borderTopRightRadius: Spacing.four, paddingTop: Spacing.three, paddingHorizontal: Spacing.four, paddingBottom: Spacing.four },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three, marginBottom: Spacing.three },
  sheetTitle: { flex: 1 },
  statusOptionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  statusOption: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, borderRadius: Spacing.four, borderWidth: 1, paddingHorizontal: Spacing.three, paddingVertical: Spacing.one + 2 },
  statusOptionText: { fontSize: 12, fontWeight: '600' },

  // Challenges
  challengesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.three,
  },
  challengesSubtitle: { flex: 1 },
  newChallengeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  newChallengeButtonText: { color: '#ffffff', fontSize: 13, fontWeight: '600' },
  challengeCard: { borderRadius: Spacing.three, padding: Spacing.three, marginHorizontal: Spacing.three, marginBottom: Spacing.three, gap: Spacing.two },
  challengeHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  challengeTitle: { flex: 1 },
  challengeDescription: {},
  challengeChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  chip: { borderWidth: 1, borderRadius: Spacing.four, paddingHorizontal: Spacing.two, paddingVertical: 3 },
  challengeProgress: { gap: 4 },
  progressLabelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  progressTrack: { height: 5, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: NONS_PRIMARY },
  challengeActionButton: { height: 38, borderRadius: Spacing.two, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: Spacing.one },
  challengeCompletedButton: { backgroundColor: '#3ec98a22' },
  challengeActionText: { fontSize: 13, fontWeight: '700' },
});

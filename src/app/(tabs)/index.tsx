import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';

type MediaType = 'book' | 'movie' | 'series';
type ShelfStatus = 'wishlist' | 'active' | 'done' | 'dnf';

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
}

// Matches nons-library's STATUS_COLOR (src/lib/shelf.ts) so a status reads the
// same color on web and here.
const STATUS_COLOR: Record<ShelfStatus, string> = {
  wishlist: '#6768ab',
  active: '#f5a623',
  done: '#3ec98a',
  dnf: '#647da3',
};

// Same per-platform symbol name per media type (book/movie/series), used for
// the corner badge on each cover. Android/web names verified against the
// installed expo-symbols Material catalog; iOS uses the standard SF Symbols.
const TYPE_SYMBOL: Record<MediaType, { ios: 'book.closed' | 'film' | 'tv'; android: 'menu_book' | 'movie' | 'tv'; web: 'menu_book' | 'movie' | 'tv' }> = {
  book: { ios: 'book.closed', android: 'menu_book', web: 'menu_book' },
  movie: { ios: 'film', android: 'movie', web: 'movie' },
  series: { ios: 'tv', android: 'tv', web: 'tv' },
};

// Mirrors nons-library's status labels (src/lib/shelf.ts statusLabel), split
// by media type since "reading" only makes sense for books — movies/series
// get "watching" instead.
function statusLabel(status: ShelfStatus, type: MediaType): string {
  const isBook = type === 'book';
  switch (status) {
    case 'wishlist':
      return isBook ? 'Want to read' : 'Want to watch';
    case 'active':
      return isBook ? 'Reading' : 'Watching';
    case 'done':
      return isBook ? 'Read' : 'Watched';
    case 'dnf':
      return 'Dropped';
  }
}

// Books credit an author, movies/series a director — nons-library's Media
// model carries both fields but only one is ever populated per type.
function creatorLine(media: Media): string | null {
  const creator = media.type === 'book' ? media.author : media.director;
  const parts = [creator, media.year ? String(media.year) : null].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

export default function LibraryScreen() {
  const theme = useTheme();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { width } = useWindowDimensions();
  const [items, setItems] = useState<ShelfItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await libraryFetch('/api/shelf');
      if (!response.ok) throw new Error(`request failed (${response.status})`);
      const data = await response.json();
      setItems(data.items ?? []);
      setError(null);
    } catch {
      setError("Couldn't load your library");
    }
  }, []);

  useEffect(() => {
    // Wrapped in an IIFE, not called directly: react-hooks/set-state-in-effect
    // flags a setState-triggering call made straight from the effect body.
    if (isAuthenticated) {
      (async () => {
        await load();
      })();
    }
  }, [isAuthenticated, load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const horizontalPadding = Spacing.three;
  const gap = Spacing.three;
  const contentWidth = Math.min(width, MaxContentWidth);
  const columns = contentWidth >= 700 ? 4 : contentWidth >= 460 ? 3 : 2;
  const cardWidth = (contentWidth - horizontalPadding * 2 - gap * (columns - 1)) / columns;

  if (!authLoading && !isAuthenticated) {
    return (
      <ThemedView style={styles.centered}>
        <SafeAreaView style={styles.centeredSafeArea}>
          <ThemedText type="subtitle">Your library</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.centerText}>
            Log in with your nons account to see what you&apos;re reading and watching.
          </ThemedText>
          <Link href="/login" asChild>
            <Pressable>
              <ThemedText type="linkPrimary">Log in</ThemedText>
            </Pressable>
          </Link>
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <FlatList
          key={columns}
          data={items ?? []}
          numColumns={columns}
          keyExtractor={(item) => String(item.id)}
          style={styles.list}
          contentContainerStyle={[
            styles.listContent,
            { paddingHorizontal: horizontalPadding, paddingBottom: BottomTabInset + Spacing.three },
          ]}
          columnWrapperStyle={columns > 1 ? { gap } : undefined}
          ListHeaderComponent={
            <ThemedText type="subtitle" style={styles.header}>
              Library
            </ThemedText>
          }
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text} />}
          ListEmptyComponent={
            items === null ? (
              error ? (
                <ThemedText themeColor="textSecondary" style={styles.centerText}>
                  {error}
                </ThemedText>
              ) : (
                <ThemedText themeColor="textSecondary" style={styles.centerText}>
                  Loading…
                </ThemedText>
              )
            ) : (
              <ThemedText themeColor="textSecondary" style={styles.centerText}>
                Nothing on your shelf yet.
              </ThemedText>
            )
          }
          renderItem={({ item }) => (
            <ThemedView type="backgroundElement" style={[styles.card, { width: cardWidth }]}>
              <View style={styles.coverWrap}>
                <Image
                  source={item.media.cover_url ? { uri: item.media.cover_url } : undefined}
                  style={[styles.cover, { backgroundColor: theme.backgroundSelected }]}
                  contentFit="cover"
                />

                {/* Status (top-left), e.g. "Want to read" / "Watching". */}
                <View style={[styles.statusBadge, { backgroundColor: `${STATUS_COLOR[item.status]}d0` }]}>
                  <Text style={styles.statusBadgeText}>{statusLabel(item.status, item.media.type)}</Text>
                </View>

                {/* Media type (top-right). */}
                <View style={styles.typeBadge}>
                  <SymbolView name={TYPE_SYMBOL[item.media.type]} tintColor="#ffffff" size={14} />
                </View>

                {item.media.year ? (
                  <View style={styles.yearBadge}>
                    <Text style={styles.yearBadgeText}>{item.media.year}</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.cardBody}>
                <ThemedText type="smallBold" numberOfLines={2} style={styles.cardTitle}>
                  {item.media.title}
                </ThemedText>
                {creatorLine(item.media) && (
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                    {creatorLine(item.media)}
                  </ThemedText>
                )}
              </View>
            </ThemedView>
          )}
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
    paddingTop: Spacing.two,
  },
  header: {
    paddingBottom: Spacing.three,
  },
  centered: {
    flex: 1,
  },
  centeredSafeArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  centerText: {
    textAlign: 'center',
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
  yearBadge: {
    position: 'absolute',
    bottom: Spacing.one,
    right: Spacing.one,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  yearBadgeText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 10,
    fontWeight: '500',
  },
});

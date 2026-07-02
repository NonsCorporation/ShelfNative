import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { Image as RNImage, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import { creatorLine, MediaType, ShelfStatus, STATUS_COLOR, statusLabel, TYPE_SYMBOL } from '@/lib/media';

const BACK_ICON = { ios: 'chevron.left' as const, android: 'arrow_back' as const, web: 'arrow_back' as const };

// Full nons-library-server Media shape (media_model.Media) — only the fields
// this "main details" pass actually renders are used, the rest just pass
// through untyped-but-present in the fetched JSON.
interface MediaDetail {
  id: number;
  type: MediaType;
  title: string;
  author?: string;
  director?: string;
  year?: number;
  genres?: string;
  cover_url?: string;
  description?: string;
  pages?: number;
  duration_min?: number;
}

// Mirrors nons-library's MediaOne.tsx "at a glance" section (cover, title,
// byline, genre chips, synopsis) — main details only for this first pass, no
// reviews/comments/episodes/editions yet.
export default function MediaDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const [media, setMedia] = useState<MediaDetail | null>(null);
  const [shelfStatus, setShelfStatus] = useState<ShelfStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The actual cover's own proportions (most aren't a clean 2:3), fetched via
  // getSize before render so the box is right from the start instead of
  // jumping once the image loads. Falls back to 2:3 until then / on error.
  const [coverRatio, setCoverRatio] = useState(2 / 3);

  const load = useCallback(async () => {
    try {
      const [mediaRes, shelfRes] = await Promise.all([libraryFetch(`/api/media/${id}`), libraryFetch('/api/shelf')]);
      if (!mediaRes.ok) throw new Error(`request failed (${mediaRes.status})`);
      const mediaData = await mediaRes.json();
      setMedia(mediaData);

      if (shelfRes.ok) {
        const shelfData = await shelfRes.json();
        const entry = (shelfData.items ?? []).find((i: { media_id: number }) => i.media_id === mediaData.id);
        setShelfStatus(entry?.status ?? null);
      }
      setError(null);
    } catch {
      setError("Couldn't load this item");
    }
  }, [id]);

  useEffect(() => {
    // Wrapped in an IIFE, not called directly: react-hooks/set-state-in-effect
    // flags a setState-triggering call made straight from the effect body.
    (async () => {
      await load();
    })();
  }, [load]);

  useEffect(() => {
    if (!media?.cover_url) return;
    let cancelled = false;
    RNImage.getSize(
      media.cover_url,
      (width, height) => {
        if (!cancelled && width > 0 && height > 0) setCoverRatio(width / height);
      },
      () => {} // keep the 2:3 fallback if the size lookup fails
    );
    return () => {
      cancelled = true;
    };
  }, [media?.cover_url]);

  const genres = media?.genres
    ? media.genres
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean)
    : [];

  // Fills most of the screen width (minus the scroll content's own side
  // padding) rather than a fixed narrow box, capped so it doesn't sprawl on
  // large/tablet screens.
  const coverWidth = Math.min(windowWidth - Spacing.four * 2, 340);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Pressable onPress={() => router.back()} style={styles.backButton} hitSlop={12}>
          <SymbolView name={BACK_ICON} tintColor={theme.text} size={20} />
        </Pressable>

        {!media ? (
          <View style={styles.centered}>
            <ThemedText themeColor="textSecondary">{error ?? 'Loading…'}</ThemedText>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <View style={[styles.coverWrap, { width: coverWidth, aspectRatio: coverRatio }]}>
              <Image
                source={media.cover_url ? { uri: media.cover_url } : undefined}
                style={[styles.cover, { backgroundColor: theme.backgroundSelected }]}
                contentFit="cover"
              />
              <View style={styles.typeBadge}>
                <SymbolView name={TYPE_SYMBOL[media.type]} tintColor="#ffffff" size={14} />
              </View>
            </View>

            <View style={styles.metaRow}>
              {media.year ? <Text style={[styles.metaText, { color: theme.textSecondary }]}>{media.year}</Text> : null}
              {media.type === 'movie' && media.duration_min ? (
                <Text style={[styles.metaText, { color: theme.textSecondary }]}>{media.duration_min} min</Text>
              ) : null}
              {media.type === 'book' && media.pages ? (
                <Text style={[styles.metaText, { color: theme.textSecondary }]}>{media.pages} pages</Text>
              ) : null}
            </View>

            <ThemedText type="title" style={styles.title}>
              {media.title}
            </ThemedText>
            {creatorLine(media) && (
              <ThemedText themeColor="textSecondary" style={styles.byline}>
                {media.type === 'book' ? 'Written by ' : 'Directed by '}
                {media.type === 'book' ? media.author : media.director}
              </ThemedText>
            )}

            {shelfStatus && (
              <View style={[styles.statusBadge, { backgroundColor: `${STATUS_COLOR[shelfStatus]}22` }]}>
                <Text style={[styles.statusBadgeText, { color: STATUS_COLOR[shelfStatus] }]}>
                  {statusLabel(shelfStatus, media.type)}
                </Text>
              </View>
            )}

            {genres.length > 0 && (
              <View style={styles.genreRow}>
                {genres.map((genre) => (
                  <View key={genre} style={[styles.genreChip, { backgroundColor: theme.backgroundElement }]}>
                    <Text style={[styles.genreChipText, { color: theme.textSecondary }]}>{genre}</Text>
                  </View>
                ))}
              </View>
            )}

            {media.description && (
              <View style={styles.section}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                  Synopsis
                </ThemedText>
                <ThemedText style={styles.description}>{media.description}</ThemedText>
              </View>
            )}
          </ScrollView>
        )}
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
  backButton: {
    width: 40,
    height: 40,
    marginLeft: Spacing.two,
    marginTop: Spacing.one,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.six,
  },
  coverWrap: {
    borderRadius: Spacing.three,
    overflow: 'hidden',
    marginTop: Spacing.two,
  },
  cover: {
    width: '100%',
    height: '100%',
  },
  typeBadge: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginTop: Spacing.four,
  },
  metaText: {
    fontSize: 13,
  },
  title: {
    fontSize: 26,
    lineHeight: 32,
    textAlign: 'center',
    marginTop: Spacing.one,
    maxWidth: MaxContentWidth,
  },
  byline: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: Spacing.one,
  },
  statusBadge: {
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    marginTop: Spacing.three,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  genreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.one,
    marginTop: Spacing.three,
  },
  genreChip: {
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  genreChipText: {
    fontSize: 12,
  },
  section: {
    alignSelf: 'stretch',
    marginTop: Spacing.five,
  },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.two,
  },
  description: {
    fontSize: 14,
    lineHeight: 21,
  },
});

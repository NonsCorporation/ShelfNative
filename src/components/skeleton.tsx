import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// Ghost placeholder block: a solid, shape-mirroring rectangle that pulses its
// opacity while real content is loading — same idea as nons-library's
// `animate-pulse` Tailwind utility, ported to reanimated since there's no
// NativeWind here.
export function SkeletonBlock({ style }: { style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.4, { duration: 700, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return <Animated.View style={[styles.block, { backgroundColor: theme.backgroundSelected }, style, animatedStyle]} />;
}

// Mirrors ActivityCard: avatar + name/verb lines in the header, then a cover
// beside a few detail lines — same shape as the real card so the feed
// doesn't jump when content drops in. `fullBleed` matches ActivityCard's own
// prop: square corners for the edge-to-edge feed, rounded for the padded
// column on a profile.
export function ActivityCardSkeleton({ fullBleed = false }: { fullBleed?: boolean }) {
  return (
    <ThemedView type="backgroundElement" style={[cardStyles.card, fullBleed && cardStyles.cardFullBleed]}>
      <View style={cardStyles.header}>
        <SkeletonBlock style={cardStyles.avatar} />
        <View style={cardStyles.headerText}>
          <SkeletonBlock style={cardStyles.lineWide} />
          <SkeletonBlock style={cardStyles.lineNarrow} />
        </View>
      </View>
      <View style={cardStyles.body}>
        <SkeletonBlock style={cardStyles.cover} />
        <View style={cardStyles.details}>
          <SkeletonBlock style={cardStyles.titleLine} />
          <SkeletonBlock style={cardStyles.metaLine} />
          <SkeletonBlock style={cardStyles.descLine} />
          <SkeletonBlock style={cardStyles.descLineShort} />
        </View>
      </View>
    </ThemedView>
  );
}

// Mirrors media/[id].tsx's ratingRow (ReviewerAvatar + name + stars) — used
// while friend/community reviews are loading.
export function ReviewRowSkeleton() {
  return (
    <View style={reviewRowStyles.row}>
      <SkeletonBlock style={reviewRowStyles.avatar} />
      <SkeletonBlock style={reviewRowStyles.name} />
    </View>
  );
}

// One grid cell: a poster-shaped cover with a title/byline pair beneath —
// mirrors the library/search/discover card so a loading grid holds the same
// footprint the real one will.
export function MediaCardSkeleton({ width }: { width?: number }) {
  return (
    <View style={[gridStyles.cell, width != null && { width }]}>
      <SkeletonBlock style={gridStyles.cover} />
      <SkeletonBlock style={gridStyles.title} />
      <SkeletonBlock style={gridStyles.byline} />
    </View>
  );
}

// A row of `count` grid cells, for screens whose loading state is a grid
// rather than a feed.
export function MediaGridSkeleton({ count = 6, cardWidth }: { count?: number; cardWidth?: number }) {
  return (
    <View style={gridStyles.grid}>
      {Array.from({ length: count }).map((_, i) => (
        <MediaCardSkeleton key={i} width={cardWidth} />
      ))}
    </View>
  );
}

// One discover rail: a section heading over a horizontal run of covers.
// Doesn't scroll — it's a placeholder, so it just clips at the screen edge.
export function MediaRailSkeleton({ count = 4, cardWidth = 120 }: { count?: number; cardWidth?: number }) {
  return (
    <View style={railStyles.rail}>
      <SkeletonBlock style={railStyles.heading} />
      <View style={railStyles.row}>
        {Array.from({ length: count }).map((_, i) => (
          <View key={i} style={[railStyles.cell, { width: cardWidth }]}>
            <SkeletonBlock style={railStyles.cover} />
            <SkeletonBlock style={railStyles.title} />
          </View>
        ))}
      </View>
    </View>
  );
}

// Mirrors the list-view row (thumbnail + stacked text lines) used by the
// library's list mode, search results and a list's items.
export function MediaRowSkeleton() {
  return (
    <View style={rowStyles.row}>
      <SkeletonBlock style={rowStyles.thumb} />
      <View style={rowStyles.body}>
        <SkeletonBlock style={rowStyles.title} />
        <SkeletonBlock style={rowStyles.meta} />
        <SkeletonBlock style={rowStyles.metaShort} />
      </View>
    </View>
  );
}

// Mirrors profile-content's top card: avatar beside name/handle lines, then a
// stat row — so the profile doesn't pop in from a bare "Loading…" line.
export function ProfileHeaderSkeleton() {
  return (
    <ThemedView type="backgroundElement" style={profileStyles.card}>
      <View style={profileStyles.headerRow}>
        <SkeletonBlock style={profileStyles.avatar} />
        <View style={profileStyles.headerText}>
          <SkeletonBlock style={profileStyles.name} />
          <SkeletonBlock style={profileStyles.handle} />
        </View>
      </View>
      <View style={profileStyles.statsRow}>
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonBlock key={i} style={profileStyles.stat} />
        ))}
      </View>
    </ThemedView>
  );
}

// Mirrors a comment row in comment-sheet.tsx: avatar beside a name line and
// a couple of body lines.
export function CommentSkeleton() {
  return (
    <View style={commentStyles.row}>
      <SkeletonBlock style={commentStyles.avatar} />
      <View style={commentStyles.body}>
        <SkeletonBlock style={commentStyles.name} />
        <SkeletonBlock style={commentStyles.line} />
        <SkeletonBlock style={commentStyles.lineShort} />
      </View>
    </View>
  );
}

// Mirrors media/[id].tsx's compact header: a small cover to the left, title/
// byline/status lines stacked to its right, then a couple of section blocks
// below (synopsis).
export function MediaDetailSkeleton() {
  return (
    <View style={detailStyles.wrap}>
      <View style={detailStyles.headerRow}>
        <SkeletonBlock style={detailStyles.cover} />
        <View style={detailStyles.headerDetails}>
          <SkeletonBlock style={detailStyles.metaLine} />
          <SkeletonBlock style={detailStyles.titleLine} />
          <SkeletonBlock style={detailStyles.bylineLine} />
          <SkeletonBlock style={detailStyles.shelfButton} />
        </View>
      </View>
      <View style={detailStyles.section}>
        <SkeletonBlock style={detailStyles.sectionLabel} />
        <SkeletonBlock style={detailStyles.descLine} />
        <SkeletonBlock style={detailStyles.descLine} />
        <SkeletonBlock style={detailStyles.descLineShort} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    borderRadius: Spacing.one,
  },
});

const cardStyles = StyleSheet.create({
  card: {
    borderRadius: Spacing.two,
    padding: Spacing.three,
    marginBottom: Spacing.three,
    gap: Spacing.three,
  },
  cardFullBleed: {
    borderRadius: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 6,
    paddingTop: 2,
  },
  lineWide: {
    height: 12,
    width: '70%',
  },
  lineNarrow: {
    height: 10,
    width: '40%',
  },
  body: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  cover: {
    width: 88,
    aspectRatio: 2 / 3,
    borderRadius: Spacing.one,
  },
  details: {
    flex: 1,
    minWidth: 0,
    gap: 8,
    paddingTop: 4,
  },
  titleLine: {
    height: 16,
    width: '80%',
  },
  metaLine: {
    height: 10,
    width: '50%',
  },
  descLine: {
    height: 10,
    width: '100%',
  },
  descLineShort: {
    height: 10,
    width: '60%',
  },
});

const gridStyles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  cell: {
    flexGrow: 1,
    flexBasis: 140,
    maxWidth: 200,
    gap: Spacing.two,
  },
  cover: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: Spacing.two,
  },
  title: {
    height: 12,
    width: '85%',
  },
  byline: {
    height: 10,
    width: '55%',
  },
});

const railStyles = StyleSheet.create({
  rail: {
    gap: Spacing.two,
    marginBottom: Spacing.four,
    overflow: 'hidden',
  },
  heading: {
    height: 14,
    width: '40%',
    marginBottom: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  cell: {
    gap: Spacing.two,
  },
  cover: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: Spacing.two,
  },
  title: {
    height: 11,
    width: '80%',
  },
});

const rowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  thumb: {
    width: 52,
    aspectRatio: 2 / 3,
    borderRadius: Spacing.one,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 8,
    paddingTop: 4,
  },
  title: {
    height: 14,
    width: '70%',
  },
  meta: {
    height: 10,
    width: '45%',
  },
  metaShort: {
    height: 10,
    width: '30%',
  },
});

const profileStyles = StyleSheet.create({
  card: {
    borderRadius: Spacing.two,
    padding: Spacing.three,
    gap: Spacing.four,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  name: {
    height: 18,
    width: '60%',
  },
  handle: {
    height: 12,
    width: '40%',
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.four,
  },
  stat: {
    height: 28,
    flex: 1,
  },
});

const commentStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 6,
    paddingTop: 2,
  },
  name: {
    height: 11,
    width: '35%',
  },
  line: {
    height: 10,
    width: '100%',
  },
  lineShort: {
    height: 10,
    width: '65%',
  },
});

const reviewRowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two + 2,
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  name: {
    height: 12,
    flex: 1,
    maxWidth: '50%',
  },
});

const COVER_WIDTH = 96;

const detailStyles = StyleSheet.create({
  wrap: {
    paddingTop: Spacing.two,
    gap: Spacing.four,
  },
  headerRow: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  cover: {
    width: COVER_WIDTH,
    aspectRatio: 2 / 3,
    borderRadius: Spacing.two,
  },
  headerDetails: {
    flex: 1,
    minWidth: 0,
    gap: 10,
    paddingTop: 4,
  },
  metaLine: {
    height: 10,
    width: '30%',
  },
  titleLine: {
    height: 22,
    width: '85%',
  },
  bylineLine: {
    height: 12,
    width: '55%',
  },
  shelfButton: {
    height: 30,
    width: '60%',
    borderRadius: Spacing.two,
    marginTop: 4,
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    height: 12,
    width: '25%',
    marginBottom: 2,
  },
  descLine: {
    height: 10,
    width: '100%',
  },
  descLineShort: {
    height: 10,
    width: '60%',
  },
});

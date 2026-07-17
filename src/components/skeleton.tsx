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
// doesn't jump when content drops in.
export function ActivityCardSkeleton() {
  return (
    <ThemedView type="backgroundElement" style={cardStyles.card}>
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

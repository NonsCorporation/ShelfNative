import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { Tappable } from '@/components/tappable';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { colorFor } from '@/lib/reviews';
import { CreditPerson, getMediaCredits, MediaCredits } from '@/lib/credits';

// How many cast chips show before collapsing, matching nons-library's
// MediaOne.tsx. Its rule: only bother collapsing when it would hide more than
// one person — hiding a single name behind a "+1 more" button is just an
// extra tap for nothing, so 8 renders in full.
const CAST_PREVIEW_COUNT = 7;

// Mirrors nons-library's MediaOne.tsx Cast & crew section: a wrapping row of
// pill chips (avatar/initial + name, cast chips also carry the character),
// one row per role. Each chip links to /p/<uuid>, same as web.
function PersonChip({ person, sub, theme }: { person: CreditPerson; sub?: string; theme: ReturnType<typeof useTheme> }) {
  return (
    <Link href={{ pathname: '/p/[uuid]', params: { uuid: person.uuid } }} asChild>
      <Tappable
        scaleTo={0.94}
        style={StyleSheet.flatten([
          styles.chip,
          { borderColor: theme.backgroundSelected, backgroundColor: theme.backgroundElement },
        ])}>
        {person.photo_url ? (
          <Image source={{ uri: person.photo_url }} style={styles.avatar} contentFit="cover" />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: colorFor(person.uuid) }]}>
            <Text style={styles.avatarInitial}>{(person.name[0] ?? '?').toUpperCase()}</Text>
          </View>
        )}
        {/* Name over character on two lines (web's `flex-col` chip label)
            rather than one " · "-joined line — the character stays readable
            instead of being the first thing truncated on a phone width. */}
        <View style={styles.chipLabel}>
          <Text style={[styles.chipName, { color: theme.text }]} numberOfLines={1}>
            {person.name}
          </Text>
          {sub ? (
            <Text style={[styles.chipSub, { color: theme.textSecondary }]} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
        </View>
      </Tappable>
    </Link>
  );
}

function RoleRow({ label, entries, theme }: { label: string; entries?: { person: CreditPerson }[]; theme: ReturnType<typeof useTheme> }) {
  if (!entries || entries.length === 0) return null;
  return (
    <View style={styles.role}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.roleLabel}>
        {label}
      </ThemedText>
      <View style={styles.chipRow}>
        {entries.map((e) => (
          <PersonChip key={e.person.uuid} person={e.person} theme={theme} />
        ))}
      </View>
    </View>
  );
}

export default function CastCrewSection({ mediaId }: { mediaId: string }) {
  const theme = useTheme();
  const [credits, setCredits] = useState<MediaCredits | null>(null);
  const [castExpanded, setCastExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const data = await getMediaCredits(mediaId);
      if (!cancelled) setCredits(data);
    })();
    return () => {
      cancelled = true;
    };
  }, [mediaId]);

  if (!credits) return null;
  const hasAny = credits.cast.length > 0 || credits.writers.length > 0 || credits.translators.length > 0;
  if (!hasAny) return null;

  const hidden = credits.cast.length - CAST_PREVIEW_COUNT;
  const collapsible = hidden > 1;
  const visibleCast = collapsible && !castExpanded ? credits.cast.slice(0, CAST_PREVIEW_COUNT) : credits.cast;

  return (
    <View style={styles.section}>
      {credits.cast.length > 0 && (
        <View style={styles.role}>
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.roleLabel}>
            Cast
          </ThemedText>
          {/* layout={LinearTransition}: RN doesn't animate layout changes the
              way CSS transitions do on web, so expanding the cast used to
              snap the page to its new height. This eases the row's reflow and
              fades the newly revealed chips in. */}
          <Animated.View layout={LinearTransition.duration(220)} style={styles.chipRow}>
            {visibleCast.map((c, i) => (
              <Animated.View
                key={c.person.uuid}
                layout={LinearTransition.duration(220)}
                // Only the chips revealed by expanding animate in; the first
                // seven are already on screen and shouldn't re-fade.
                entering={i >= CAST_PREVIEW_COUNT ? FadeIn.duration(180) : undefined}>
                <PersonChip person={c.person} sub={c.character} theme={theme} />
              </Animated.View>
            ))}
            {/* Unlike web's one-way "+N more", this toggles back — a long cast
                otherwise pushes the rest of the page down with no way to undo. */}
            {collapsible && (
              <Animated.View layout={LinearTransition.duration(220)}>
                <Pressable
                  onPress={() => setCastExpanded((v) => !v)}
                  style={[styles.moreChip, { borderColor: theme.backgroundSelected }]}>
                  <Text style={[styles.moreChipText, { color: theme.textSecondary }]}>
                    {castExpanded ? 'Show less' : `+${hidden} more`}
                  </Text>
                  <Ionicons
                    name={castExpanded ? 'chevron-up' : 'chevron-down'}
                    color={theme.textSecondary}
                    size={12}
                  />
                </Pressable>
              </Animated.View>
            )}
          </Animated.View>
        </View>
      )}
      <RoleRow label="Writers" entries={credits.writers} theme={theme} />
      <RoleRow label="Translators" entries={credits.translators} theme={theme} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    alignSelf: 'stretch',
    marginTop: Spacing.three,
    gap: Spacing.three,
  },
  role: {
    gap: Spacing.two,
  },
  roleLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 5,
    paddingRight: Spacing.three,
    paddingLeft: 5,
    maxWidth: 240,
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 12,
    fontWeight: '600',
    color: '#ffffff',
  },
  chipLabel: {
    flexShrink: 1,
  },
  chipName: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 15,
  },
  chipSub: {
    fontSize: 11,
    lineHeight: 14,
  },
  moreChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    // Matches the two-line chips' height so the toggle sits flush in the row
    // rather than floating short against them.
    paddingVertical: Spacing.two + 1,
  },
  moreChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
});

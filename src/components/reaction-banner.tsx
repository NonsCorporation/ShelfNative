import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import BoringAvatar from '@/components/boring-avatar';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ReactionPayload } from '@/lib/activity';

const REACTION_LABEL: Record<ReactionPayload['type'], string> = {
  like: 'liked this',
  comment: 'commented on this',
};

// Sits inside a post's own card, above the post author's row — "<Name> liked
// this" / "<Name> commented on this". Port of nons-library's ReactionBanner.tsx
// (including its IoChevronUp/IoChatbubbleOutline icons via Ionicons, and
// BoringAvatar as the actor's avatar fallback).
export function ReactionBanner({ payload }: { payload: ReactionPayload }) {
  const theme = useTheme();

  return (
    <Link href={{ pathname: '/u/[id]/library', params: { id: payload.actorUsername } }} asChild>
      <Pressable
        style={StyleSheet.flatten([styles.pill, { borderColor: theme.backgroundSelected, backgroundColor: theme.background }])}>
        {payload.actorAvatar ? (
          <Image source={{ uri: payload.actorAvatar }} style={styles.avatar} contentFit="cover" />
        ) : (
          <BoringAvatar size={16} name={payload.actorName} />
        )}
        <Text style={[styles.text, { color: theme.textSecondary }]} numberOfLines={1}>
          <Text style={[styles.bold, { color: theme.text }]}>{payload.actorName}</Text> {REACTION_LABEL[payload.type]}
        </Text>
        <Ionicons
          name={payload.type === 'like' ? 'chevron-up' : 'chatbubble-outline'}
          color={theme.textSecondary}
          size={12}
        />
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one,
    maxWidth: '100%',
    borderWidth: 1,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
    marginBottom: Spacing.two,
  },
  avatar: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  text: {
    fontSize: 11,
    flexShrink: 1,
  },
  bold: {
    fontWeight: '700',
  },
});

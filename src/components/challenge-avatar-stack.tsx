import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { colorFor } from '@/lib/reviews';
import type { Challenge } from '@/services/challengeService';

const AVATAR_STACK_CAP = 4;

export type ChallengeViewer = { id: number; name: string; avatarUrl?: string };

// Overlapping participant avatars with a "+N" overflow chip — port of
// nons-library's ChallengeAvatarStack.tsx. The viewer (if joined/previewed)
// leads, then other participants, capped at AVATAR_STACK_CAP; the chip counts
// everyone not shown. Avatarless participants fall back to a colored initial,
// same as this app's ReviewerAvatar (lib/reviews colorFor).
export function ChallengeAvatarStack({
  challenge,
  viewer,
  size = 24,
}: {
  challenge: Challenge;
  viewer?: ChallengeViewer | null;
  size?: number;
}) {
  const theme = useTheme();
  const preview = challenge.participant_preview ?? [];
  const selfInPreview = preview.some((p) => p.id === viewer?.id);
  const others = preview.filter((p) => p.id !== viewer?.id);

  const stack: ChallengeViewer[] = [];
  if (viewer && (challenge.joined || selfInPreview)) stack.push(viewer);
  for (const p of others) {
    if (stack.length >= AVATAR_STACK_CAP) break;
    stack.push({ id: p.id, name: p.name, avatarUrl: p.avatar_url });
  }

  const overflow = Math.max(0, challenge.participants - stack.length);
  if (stack.length === 0) return null;

  return (
    <View style={styles.row}>
      {stack.map((p, i) => (
        <View
          key={p.id}
          style={[
            styles.avatarWrap,
            { width: size, height: size, borderRadius: size / 2, marginLeft: i === 0 ? 0 : -size / 4, borderColor: theme.backgroundElement },
          ]}>
          {p.avatarUrl ? (
            <Image source={{ uri: p.avatarUrl }} style={styles.avatar} contentFit="cover" />
          ) : (
            <View style={[styles.avatarFallback, { backgroundColor: colorFor(String(p.id)) }]}>
              <Text style={[styles.avatarInitial, { fontSize: size * 0.42 }]}>{(p.name[0] ?? '?').toUpperCase()}</Text>
            </View>
          )}
        </View>
      ))}
      {overflow > 0 && (
        <View
          style={[
            styles.overflow,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              marginLeft: -size / 4,
              backgroundColor: theme.backgroundSelected,
              borderColor: theme.backgroundElement,
            },
          ]}>
          <Text style={[styles.overflowText, { color: theme.textSecondary, fontSize: size * 0.38 }]}>+{overflow}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarWrap: {
    overflow: 'hidden',
    borderWidth: 2,
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  avatarFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: '#ffffff',
    fontWeight: '700',
  },
  overflow: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  overflowText: {
    fontWeight: '700',
  },
});

import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Tappable } from '@/components/tappable';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ActivityEvent, challengeEventGoalText, challengeEventTitle, relativeTime } from '@/lib/activity';
import { NONS_PRIMARY } from '@/lib/media';

import type { FriendInfo } from './activity-card';

const RIBBON_ICON = { ios: 'rosette' as const, android: 'military_tech' as const, web: 'military_tech' as const };
const HEART_FILLED_ICON = { ios: 'heart.fill' as const, android: 'favorite' as const, web: 'favorite' as const };
const HEART_OUTLINE_ICON = { ios: 'heart' as const, android: 'favorite_border' as const, web: 'favorite_border' as const };
const COMMENT_ICON = { ios: 'bubble.left' as const, android: 'chat_bubble_outline' as const, web: 'chat_bubble_outline' as const };

// Feed card for 'challenge_joined' events — mirrors nons-library's
// ChallengeActivityCard.tsx: same avatar/name/timestamp header as
// ActivityCard but with a fixed "joined" verb (challenges have no media
// object for the sentence to name), then a ribbon-icon tile naming the
// challenge, an Official/Challenges eyebrow, and an optional numeric-goal
// pill. No progress bar here — that only shows in the challenge widget/detail
// page on web, and this event only fires once, at join time.
export function ChallengeActivityCard({
  event,
  friend,
  isMe,
  myAvatar,
}: {
  event: ActivityEvent;
  friend?: FriendInfo;
  isMe: boolean;
  myAvatar?: string;
}) {
  const theme = useTheme();
  const [liked, setLiked] = useState(false);
  const challenge = event.challenge;
  if (!challenge) return null;

  const displayName = isMe ? 'You' : friend?.name || friend?.username || 'Someone';
  const avatarUrl = isMe ? myAvatar : friend?.avatar;
  const title = challengeEventTitle(challenge);
  const goalText = challengeEventGoalText(event);

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.header}>
        <Image
          source={avatarUrl ? { uri: avatarUrl } : undefined}
          style={[styles.avatar, { backgroundColor: theme.backgroundSelected }]}
          contentFit="cover"
        />
        <View style={styles.headerText}>
          <Text>
            <Text style={[styles.bold, { color: theme.text }]}>{displayName}</Text>
            <Text style={{ color: theme.textSecondary }}> joined a challenge</Text>
          </Text>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {relativeTime(event.at)}
        </ThemedText>
      </View>

      {/* Tile links to the challenge's detail page, same as web's card. */}
      <Link href={{ pathname: '/challenge/[uuid]', params: { uuid: challenge.uuid } }} asChild>
        <Tappable
          scaleTo={0.97}
          style={StyleSheet.flatten([styles.tile, { borderColor: theme.backgroundSelected, backgroundColor: theme.background }])}>
          <View style={[styles.iconWrap, { backgroundColor: `${NONS_PRIMARY}22` }]}>
            <SymbolView name={RIBBON_ICON} tintColor={NONS_PRIMARY} size={18} />
          </View>
          <View style={styles.tileBody}>
            <Text style={[styles.tileTitle, { color: theme.text }]} numberOfLines={1}>
              {title}
            </Text>
            <Text style={[styles.tileEyebrow, { color: theme.textSecondary }]}>
              {challenge.official ? 'Official' : 'Challenges'}
            </Text>
            {goalText && (
              <View style={[styles.goalPill, { backgroundColor: `${NONS_PRIMARY}22` }]}>
                <Text style={[styles.goalPillText, { color: NONS_PRIMARY }]}>{goalText}</Text>
              </View>
            )}
          </View>
        </Tappable>
      </Link>

      <View style={[styles.footer, { borderTopColor: theme.backgroundSelected }]}>
        <Tappable onPress={() => setLiked((v) => !v)} scaleTo={0.9} style={styles.footerButton}>
          <SymbolView name={liked ? HEART_FILLED_ICON : HEART_OUTLINE_ICON} tintColor={liked ? NONS_PRIMARY : theme.textSecondary} size={16} />
          <Text style={[styles.footerButtonText, { color: liked ? NONS_PRIMARY : theme.textSecondary }]}>Like</Text>
        </Tappable>
        <Pressable style={styles.footerButton}>
          <SymbolView name={COMMENT_ICON} tintColor={theme.textSecondary} size={16} />
          <Text style={[styles.footerButtonText, { color: theme.textSecondary }]}>Comment</Text>
        </Pressable>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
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
  },
  bold: {
    fontWeight: '700',
  },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.two,
    borderWidth: 1,
    padding: Spacing.two + 2,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: Spacing.one,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  tileTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  tileEyebrow: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  goalPill: {
    alignSelf: 'flex-start',
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
    marginTop: 2,
  },
  goalPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.four,
    borderTopWidth: 1,
    paddingTop: Spacing.two,
  },
  footerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  footerButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
});

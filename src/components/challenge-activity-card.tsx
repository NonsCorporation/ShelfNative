import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import CommentSheet from '@/components/comment-sheet';
import { ReactionBanner } from '@/components/reaction-banner';
import { Tappable } from '@/components/tappable';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ActivityEvent, ReactionPayload, challengeEventGoalText, challengeEventTitle, relativeTime } from '@/lib/activity';
import { getCommentCounts } from '@/lib/comments';
import { addLike, getLikeStatus, removeLike } from '@/lib/likes';
import { NONS_PRIMARY } from '@/lib/media';

import type { FriendInfo } from './activity-card';

const RIBBON_ICON = { ios: 'rosette' as const, android: 'military_tech' as const, web: 'military_tech' as const };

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
  reactionPayload,
  fullBleed = false,
}: {
  event: ActivityEvent;
  friend?: FriendInfo;
  isMe: boolean;
  myAvatar?: string;
  /** Someone the viewer knows liked/commented on this (someone else's) post —
   *  rendered as a banner above the author row, same as web's ReactionBanner. */
  reactionPayload?: ReactionPayload;
  /** Edge-to-edge feed variant — see ActivityCard's own `fullBleed`. */
  fullBleed?: boolean;
}) {
  const theme = useTheme();
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [likeBusy, setLikeBusy] = useState(false);
  const [commentCount, setCommentCount] = useState(0);
  const [commentSheetOpen, setCommentSheetOpen] = useState(false);
  const challenge = event.challenge;

  useEffect(() => {
    let cancelled = false;
    getLikeStatus(event.post_id).then((s) => {
      if (cancelled) return;
      setLiked(s.liked);
      setLikeCount(s.count);
    });
    getCommentCounts([event.post_id]).then((counts) => {
      if (cancelled) return;
      setCommentCount(counts[String(event.post_id)] ?? 0);
    });
    return () => {
      cancelled = true;
    };
  }, [event.post_id]);

  const toggleLike = useCallback(async () => {
    if (likeBusy) return;
    setLikeBusy(true);
    const next = !liked;
    setLiked(next);
    setLikeCount((c) => c + (next ? 1 : -1));
    try {
      await (next ? addLike(event.post_id) : removeLike(event.post_id));
    } catch {
      setLiked(!next);
      setLikeCount((c) => c + (next ? -1 : 1));
    } finally {
      setLikeBusy(false);
    }
  }, [liked, likeBusy, event.post_id]);

  if (!challenge) return null;

  const displayName = isMe ? 'You' : friend?.name || friend?.username || 'Someone';
  const avatarUrl = isMe ? myAvatar : friend?.avatar;
  const title = challengeEventTitle(challenge);
  const goalText = challengeEventGoalText(event);

  return (
    <>
    <ThemedView type="backgroundElement" style={[styles.card, fullBleed && styles.cardFullBleed]}>
      {reactionPayload && <ReactionBanner payload={reactionPayload} />}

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
        <Tappable onPress={toggleLike} scaleTo={0.9} style={styles.footerButton}>
          <Ionicons
            name="chevron-up"
            color={liked ? NONS_PRIMARY : theme.textSecondary}
            size={16}
            style={liked && styles.likedIconShift}
          />
          {likeCount > 0 && (
            <Text style={[styles.footerButtonText, { color: liked ? NONS_PRIMARY : theme.textSecondary }]}>{likeCount}</Text>
          )}
        </Tappable>
        <Pressable onPress={() => setCommentSheetOpen(true)} style={styles.footerButton}>
          <Ionicons name="chatbubble-outline" color={theme.textSecondary} size={16} />
          {commentCount > 0 && <Text style={[styles.footerButtonText, { color: theme.textSecondary }]}>{commentCount}</Text>}
        </Pressable>
      </View>
    </ThemedView>

    <CommentSheet
      postId={event.post_id}
      visible={commentSheetOpen}
      onClose={() => setCommentSheetOpen(false)}
      onCountChange={setCommentCount}
    />
    </>
  );
}

const styles = StyleSheet.create({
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
    // Centered, not top-aligned — matches ActivityCard's header so the two
    // card types line up when interleaved in the same feed.
    alignItems: 'center',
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
  likedIconShift: {
    transform: [{ translateY: -2 }],
  },
});

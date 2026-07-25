import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import CommentSheet from '@/components/comment-sheet';
import FinishSheet from '@/components/finish-sheet';
import { ReactionBanner } from '@/components/reaction-banner';
import { StarRow } from '@/components/star-row';
import { Tappable } from '@/components/tappable';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import { ACTIVITY_VERB, ActivityEvent, ReactionPayload, progressBadgeText, relativeTime } from '@/lib/activity';
import { getCommentCounts } from '@/lib/comments';
import { addLike, getLikeStatus, removeLike } from '@/lib/likes';
import { NONS_PRIMARY, shelfOptionLabel, ShelfStatus, STATUS_COLOR, TYPE_SYMBOL } from '@/lib/media';

const CHEVRON_DOWN_ICON = { ios: 'chevron.down' as const, android: 'expand_more' as const, web: 'expand_more' as const };
const ADD_ICON = { ios: 'plus' as const, android: 'add' as const, web: 'add' as const };
const CHECK_ICON = { ios: 'checkmark' as const, android: 'check' as const, web: 'check' as const };
const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };

const TYPE_LABEL: Record<'book' | 'movie' | 'series', string> = { book: 'Book', movie: 'Film', series: 'Series' };
const STATUS_ORDER: ShelfStatus[] = ['wishlist', 'active', 'done', 'dnf'];

export interface FriendInfo {
  username: string;
  name: string;
  avatar: string;
}

// Ported from nons-library's ActivityCard.tsx — same header sentence, stars,
// progress badge, review text, cover+details body (incl. a "your shelf"
// quick-glance button + inline status popover, mirroring media/[id].tsx's
// status sheet minus collections), a like/comment footer backed by the
// same /api/feed/posts/:id/like and /api/feed/comments endpoints as web
// (see lib/likes.ts, lib/comments.ts, comment-sheet.tsx), and an optional
// reaction banner ("<Name> liked this") when someone the viewer knows
// reacted to this post (see reaction-banner.tsx).
export function ActivityCard({
  event,
  friend,
  isMe,
  myAvatar,
  myStatus,
  onStatusChange,
  reactionPayload,
}: {
  event: ActivityEvent;
  friend?: FriendInfo;
  isMe: boolean;
  /** The viewer's own avatar — `friend` only covers other people, so "your"
   *  own activity would otherwise render with a blank avatar. */
  myAvatar?: string;
  myStatus?: ShelfStatus;
  /** Notifies the caller after a successful status change, so it can update
   *  whatever map it derived `myStatus` from (e.g. home.tsx's myShelf). */
  onStatusChange?: (mediaId: number, status: ShelfStatus) => void;
  /** Someone the viewer knows liked/commented on this (someone else's) post —
   *  rendered as a banner above the author row, same as web's ReactionBanner. */
  reactionPayload?: ReactionPayload;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [likeBusy, setLikeBusy] = useState(false);
  const [commentCount, setCommentCount] = useState(0);
  const [commentSheetOpen, setCommentSheetOpen] = useState(false);
  const [status, setStatus] = useState<ShelfStatus | undefined>(myStatus);
  const [statusSheetOpen, setStatusSheetOpen] = useState(false);
  const [finishSheetOpen, setFinishSheetOpen] = useState(false);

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

  // Optimistic add/remove with rollback on failure — mirrors nons-library's
  // LikeButton.tsx toggle.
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
  const displayName = isMe ? 'You' : friend?.name || friend?.username || 'Someone';
  const avatarUrl = isMe ? myAvatar : friend?.avatar;
  const verb = ACTIVITY_VERB[event.type];
  const progressText = event.type === 'progress' ? progressBadgeText(event) : null;
  const rated = (event.value ?? 0) > 0;
  const reviewed = event.type === 'reviewed' && !!event.note?.trim();
  const media = event.media;
  const byline = media ? (media.type === 'book' ? media.author : media.director) : null;
  const displayStatus = status ?? myStatus;

  // Mirrors media/[id].tsx's changeStatus — PUT the new status, optimistic
  // local update, "done" defers to FinishSheet instead of applying directly.
  const changeStatus = useCallback(
    async (next: ShelfStatus) => {
      if (!media) return;
      setStatus(next);
      setStatusSheetOpen(false);
      onStatusChange?.(media.id, next);
      try {
        await libraryFetch(`/api/shelf/${media.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: next }),
        });
      } catch {
        // best-effort — a refresh of this list will show the true state
      }
    },
    [media, onStatusChange]
  );

  return (
    <>
    <ThemedView type="backgroundElement" style={styles.card}>
      {reactionPayload && <ReactionBanner payload={reactionPayload} />}

      {/* Header: avatar + "<Name> <verb> <Title>" + stars/progress + timestamp. */}
      <View style={styles.header}>
        <Image
          source={avatarUrl ? { uri: avatarUrl } : undefined}
          style={[styles.avatar, { backgroundColor: theme.backgroundSelected }]}
          contentFit="cover"
        />
        <View style={styles.headerText}>
          <Text>
            <Text style={[styles.bold, { color: theme.text }]}>{displayName}</Text>
            <Text style={{ color: theme.textSecondary }}> {verb} </Text>
            {media && <Text style={[styles.bold, { color: theme.text }]}>{media.title}</Text>}
          </Text>
          {(rated || progressText) && (
            <View style={styles.metaRow}>
              {rated && <StarRow value={event.value ?? 0} size={14} />}
              {progressText && (
                <View style={[styles.progressBadge, { backgroundColor: theme.backgroundSelected }]}>
                  <Text style={[styles.progressBadgeText, { color: theme.text }]}>{progressText}</Text>
                </View>
              )}
            </View>
          )}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {relativeTime(event.at)}
        </ThemedText>
      </View>

      {/* Review text, above the media body when present. */}
      {reviewed && (
        <ThemedText style={styles.reviewText} numberOfLines={6}>
          {event.note}
        </ThemedText>
      )}

      {/* Body: cover + details, mirrors the media page's "at a glance" info. */}
      {media && (
        <View style={styles.body}>
          <Link href={{ pathname: '/media/[id]', params: { id: String(media.id) } }} asChild>
            <Tappable scaleTo={0.94} style={styles.coverWrap}>
              <Image
                source={media.cover_url ? { uri: media.cover_url } : undefined}
                style={[styles.cover, { backgroundColor: theme.backgroundSelected }]}
                contentFit="cover"
              />
              <View style={styles.typeBadge}>
                <SymbolView name={TYPE_SYMBOL[media.type]} tintColor="#ffffff" size={12} />
              </View>
            </Tappable>
          </Link>

          <View style={styles.details}>
            <Link href={{ pathname: '/media/[id]', params: { id: String(media.id) } }} asChild>
              <Pressable>
                <ThemedText type="smallBold" style={styles.mediaTitle} numberOfLines={2}>
                  {media.title}
                </ThemedText>
              </Pressable>
            </Link>
            {byline && (
              <ThemedText type="small" themeColor="textSecondary">
                by <ThemedText type="small">{byline}</ThemedText>
              </ThemedText>
            )}
            <ThemedText type="small" themeColor="textSecondary" style={styles.typeYearLine}>
              {TYPE_LABEL[media.type]}
              {media.year ? ` · ${media.year}` : ''}
            </ThemedText>

            {/* "Your shelf" quick-glance — opens an inline status popover,
                same as nons-library's ShelfStatusBar, instead of navigating
                away to the media page. */}
            <Tappable
              scaleTo={0.92}
              onPress={() => setStatusSheetOpen(true)}
              style={{
                ...styles.shelfButton,
                borderColor: displayStatus ? STATUS_COLOR[displayStatus] : theme.backgroundSelected,
              }}>
              <SymbolView
                name={displayStatus ? CHEVRON_DOWN_ICON : ADD_ICON}
                tintColor={displayStatus ? STATUS_COLOR[displayStatus] : theme.textSecondary}
                size={12}
              />
              <Text
                style={[styles.shelfButtonText, { color: displayStatus ? STATUS_COLOR[displayStatus] : theme.text }]}
                numberOfLines={1}>
                {displayStatus ? shelfOptionLabel(displayStatus, media.type === 'book') : 'Add to shelf'}
              </Text>
            </Tappable>

            {media.description && (
              <ThemedText type="small" themeColor="textSecondary" style={styles.description} numberOfLines={3}>
                {media.description}
              </ThemedText>
            )}
          </View>
        </View>
      )}

      {/* Footer: like · comment, backed by lib/likes.ts and lib/comments.ts.
          Same chevron/bubble icons as ReactionBanner (and web's LikeButton/
          ActivityCard), no text label — just an optional count. */}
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

    {/* Status popover — same options as media/[id].tsx's status sheet
        (minus collections, out of scope for a feed quick-glance). */}
    {media && (
      <Modal visible={statusSheetOpen} transparent animationType="slide" onRequestClose={() => setStatusSheetOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setStatusSheetOpen(false)} />
        <View style={styles.sheetWrap} pointerEvents="box-none">
          <ThemedView type="backgroundElement" style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.four }]}>
            <View style={styles.sheetHeader}>
              <ThemedText type="smallBold">Status</ThemedText>
              <Pressable onPress={() => setStatusSheetOpen(false)} hitSlop={8}>
                <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
              </Pressable>
            </View>
            <View style={styles.statusOptionsRow}>
              {STATUS_ORDER.map((s) => {
                const color = STATUS_COLOR[s];
                const isCurrent = displayStatus === s;
                return (
                  <Pressable
                    key={s}
                    onPress={() => {
                      // "Done" doesn't apply immediately — it opens the
                      // rating sheet first, same as media/[id].tsx.
                      if (s === 'done') {
                        setStatusSheetOpen(false);
                        setFinishSheetOpen(true);
                        return;
                      }
                      changeStatus(s);
                    }}
                    style={[styles.statusOption, { borderColor: color, backgroundColor: isCurrent ? `${color}26` : 'transparent' }]}>
                    {isCurrent && <SymbolView name={CHECK_ICON} tintColor={color} size={12} />}
                    <Text style={[styles.statusOptionText, { color }]}>{shelfOptionLabel(s, media.type === 'book')}</Text>
                  </Pressable>
                );
              })}
            </View>
          </ThemedView>
        </View>
      </Modal>
    )}

    <FinishSheet
      visible={finishSheetOpen}
      media={media ? { id: media.id, type: media.type, title: media.title, author: media.author, director: media.director, coverUrl: media.cover_url } : null}
      onClose={() => setFinishSheetOpen(false)}
      onFinished={() => {
        setStatus('done');
        if (media) onStatusChange?.(media.id, 'done');
        setFinishSheetOpen(false);
      }}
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
    gap: 4,
  },
  bold: {
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  progressBadge: {
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 1,
  },
  progressBadgeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  reviewText: {
    fontSize: 14,
    lineHeight: 20,
  },
  body: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  coverWrap: {
    width: 88,
    aspectRatio: 2 / 3,
    borderRadius: Spacing.one,
    overflow: 'hidden',
  },
  cover: {
    width: '100%',
    height: '100%',
  },
  typeBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  details: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  mediaTitle: {
    fontSize: 16,
    lineHeight: 20,
  },
  typeYearLine: {
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    fontSize: 11,
    marginBottom: 2,
  },
  shelfButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one,
    borderRadius: Spacing.two,
    borderWidth: 1,
    paddingHorizontal: Spacing.two,
    paddingVertical: 5,
    marginTop: 2,
    marginBottom: Spacing.one,
    maxWidth: '100%',
  },
  shelfButtonText: {
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  description: {
    fontSize: 13,
    lineHeight: 18,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheetWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.four,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.three,
  },
  statusOptionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  statusOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Spacing.four,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
  },
  statusOptionText: {
    fontSize: 12,
    fontWeight: '600',
  },
});

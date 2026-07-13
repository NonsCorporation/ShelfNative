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
import { ACTIVITY_VERB, ActivityEvent, progressBadgeText, relativeTime } from '@/lib/activity';
import { NONS_PRIMARY, shelfOptionLabel, ShelfStatus, STATUS_COLOR, TYPE_SYMBOL } from '@/lib/media';

const CHEVRON_DOWN_ICON = { ios: 'chevron.down' as const, android: 'expand_more' as const, web: 'expand_more' as const };
const ADD_ICON = { ios: 'plus' as const, android: 'add' as const, web: 'add' as const };
const HEART_FILLED_ICON = { ios: 'heart.fill' as const, android: 'favorite' as const, web: 'favorite' as const };
const HEART_OUTLINE_ICON = { ios: 'heart' as const, android: 'favorite_border' as const, web: 'favorite_border' as const };
const COMMENT_ICON = { ios: 'bubble.left' as const, android: 'chat_bubble_outline' as const, web: 'chat_bubble_outline' as const };

const TYPE_LABEL: Record<'book' | 'movie' | 'series', string> = { book: 'Book', movie: 'Film', series: 'Series' };

export interface FriendInfo {
  username: string;
  name: string;
  avatar: string;
}

// How full star `i` (0-indexed) should read for a 0-10 rating value, at
// half-star steps — mirrors media/[id].tsx's starFraction().
function starFraction(value: number, i: number): number {
  const starValue = (i + 1) * 2;
  if (value >= starValue) return 1;
  if (value === starValue - 1) return 0.5;
  return 0;
}

// A single star rendered as a plain "★" character with a color-clipped
// overlay, rather than swapping between separate filled/half/outline glyphs
// from expo-symbols. On Android, expo-symbols only exposes a font *weight*
// axis for Material Symbols (no fill toggle), so "filled" vs "outline" star
// codepoints can render visually identical there regardless of tintColor —
// this sidesteps that entirely by using ordinary Text color, which always
// applies reliably on every platform. Port of media/[id].tsx's StarCell
// (kept as its own copy since that one isn't exported).
function StarCell({ fraction, size, theme }: { fraction: number; size: number; theme: ReturnType<typeof useTheme> }) {
  return (
    <View style={{ width: size, height: size }}>
      <Text style={[styles.starGlyph, { width: size, fontSize: size, lineHeight: size, color: theme.textSecondary }]}>★</Text>
      {fraction > 0 && (
        <View style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: size * fraction, overflow: 'hidden' }}>
          <Text style={[styles.starGlyph, { width: size, fontSize: size, lineHeight: size, color: NONS_PRIMARY }]}>★</Text>
        </View>
      )}
    </View>
  );
}

function StarRow({ value }: { value: number }) {
  const theme = useTheme();
  return (
    <View style={styles.starRow}>
      {[0, 1, 2, 3, 4].map((i) => (
        <StarCell key={i} fraction={starFraction(value, i)} size={14} theme={theme} />
      ))}
    </View>
  );
}

// Ported from nons-library's ActivityCard.tsx — same header sentence, stars,
// progress badge, review text, cover+details body (incl. a "your shelf"
// quick-glance button), and a like/comment footer. Two intentional
// simplifications: the shelf button navigates to the media page instead of
// opening an inline status popover (that popover already lives there — see
// media/[id].tsx), and comments have no thread UI yet (no API integration),
// so that button is a placeholder. "Like" isn't persisted here either —
// nons-library's own liked state isn't wired to an API in this component.
export function ActivityCard({
  event,
  friend,
  isMe,
  myAvatar,
  myStatus,
}: {
  event: ActivityEvent;
  friend?: FriendInfo;
  isMe: boolean;
  /** The viewer's own avatar — `friend` only covers other people, so "your"
   *  own activity would otherwise render with a blank avatar. */
  myAvatar?: string;
  myStatus?: ShelfStatus;
}) {
  const theme = useTheme();
  const [liked, setLiked] = useState(false);
  const displayName = isMe ? 'You' : friend?.name || friend?.username || 'Someone';
  const avatarUrl = isMe ? myAvatar : friend?.avatar;
  const verb = ACTIVITY_VERB[event.type];
  const progressText = event.type === 'progress' ? progressBadgeText(event) : null;
  const rated = (event.value ?? 0) > 0;
  const reviewed = event.type === 'reviewed' && !!event.note?.trim();
  const media = event.media;
  const byline = media ? (media.type === 'book' ? media.author : media.director) : null;

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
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
              {rated && <StarRow value={event.value ?? 0} />}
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

            {/* "Your shelf" quick-glance — taps through to the real status
                editor on the media page rather than an inline popover here. */}
            <Link href={{ pathname: '/media/[id]', params: { id: String(media.id) } }} asChild>
              <Tappable scaleTo={0.92} style={{ ...styles.shelfButton, borderColor: theme.backgroundSelected }}>
                <SymbolView
                  name={myStatus ? CHEVRON_DOWN_ICON : ADD_ICON}
                  tintColor={theme.textSecondary}
                  size={12}
                />
                <Text style={[styles.shelfButtonText, { color: theme.text }]} numberOfLines={1}>
                  {myStatus ? shelfOptionLabel(myStatus, media.type === 'book') : 'Add to shelf'}
                </Text>
                {myStatus && <View style={[styles.shelfDot, { borderColor: STATUS_COLOR[myStatus] }]} />}
              </Tappable>
            </Link>

            {media.description && (
              <ThemedText type="small" themeColor="textSecondary" style={styles.description} numberOfLines={3}>
                {media.description}
              </ThemedText>
            )}
          </View>
        </View>
      )}

      {/* Footer: like · comment — visual only for now, see comment above. */}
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
  starRow: {
    flexDirection: 'row',
    gap: 1,
  },
  starGlyph: {
    textAlign: 'center',
    includeFontPadding: false,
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
  shelfDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    borderWidth: 1.5,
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
});

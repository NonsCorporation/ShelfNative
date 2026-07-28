import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CommentSkeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { relativeTime } from '@/lib/activity';
import { addComment, deleteComment, FeedComment, getComments } from '@/lib/comments';
import { NONS_PRIMARY } from '@/lib/media';

const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };
const TRASH_ICON = { ios: 'trash' as const, android: 'delete' as const, web: 'delete' as const };
const SEND_ICON = { ios: 'arrow.up' as const, android: 'arrow_upward' as const, web: 'arrow_upward' as const };

// Stop indenting past this depth so deep reply chains don't march off-screen
// on a phone-width sheet. Mirrors nons-library's CommentThread MAX_DEPTH.
const MAX_DEPTH = 3;

type Props = {
  postId: number;
  visible: boolean;
  onClose: () => void;
  // Reports the total (thread + replies) count back to the caller, so a feed
  // card's footer badge stays in sync without a separate fetch.
  onCountChange?: (count: number) => void;
};

// Threaded comment sheet for one feed post. Port of nons-library's
// CommentThread.tsx to a full-screen modal sheet — same avatar/byline/reply
// shape, flat API list turned into a tree by parent_id, replies capped at
// MAX_DEPTH indentation levels.
export default function CommentSheet({ postId, visible, onClose, onCountChange }: Props) {
  const theme = useTheme();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [comments, setComments] = useState<FeedComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  // Mirrors `body` on every keystroke, ahead of React state. On Android the
  // just-typed text can still be in the IME's composing region when send is
  // tapped, so `body` state is momentarily stale/empty; reading this ref
  // (after a one-frame flush) instead lets that in-flight onChangeText land.
  // Mirrors nons-native's chat-thread-screen.tsx handleSend.
  const bodyRef = useRef('');
  const [posting, setPosting] = useState(false);
  const [replyTo, setReplyTo] = useState<number | null>(null);
  // KeyboardAvoidingView is unreliable inside a react-native <Modal>: on
  // Android the Modal is a separate Dialog window that never gets the main
  // Activity's windowSoftInputMode="adjustResize", so nothing resizes for
  // KAV to react to; and on iOS a fixed-height sheet plus KAV's padding just
  // overflows. So we drive the layout ourselves: measure the keyboard height
  // directly from Keyboard events (both platforms), then (1) shrink the sheet
  // so it always fits in the space *above* the keyboard — no overflow, which
  // is what made the earlier padding-push do nothing — and (2) push it up by
  // exactly that height. iOS uses the will* events (they fire in step with
  // the keyboard animation); Android only reliably emits the did* events.
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  // With Android edge-to-edge (the Expo default), the keyboard height reported
  // by keyboardDidShow is measured in a coordinate space that excludes the
  // bottom gesture/navigation bar — so lifting the sheet by keyboardHeight
  // alone leaves the composer short by roughly that bar's height (the
  // "almost hidden behind the keyboard" gap). We add the resting bottom inset
  // back to close it. It's held in state (not read from insets.bottom live)
  // because insets.bottom collapses toward 0 while the keyboard is open.
  const [restingBottomInset, setRestingBottomInset] = useState(insets.bottom);
  useEffect(() => {
    // IIFE, not a direct call: react-hooks/set-state-in-effect flags a
    // setState invoked straight from an effect body (same convention as
    // finish-sheet.tsx). Only records the inset while the keyboard is down.
    (() => {
      if (keyboardHeight === 0 && insets.bottom > 0) setRestingBottomInset(insets.bottom);
    })();
  }, [keyboardHeight, insets.bottom]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (e) => setKeyboardHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const keyboardVisible = keyboardHeight > 0;
  // How far to lift the sheet so the composer clears the keyboard. iOS's
  // reported height already spans to the screen edge, so no inset correction
  // is needed there — only Android's edge-to-edge measurement is short.
  const keyboardLift =
    keyboardHeight > 0 && Platform.OS === 'android' ? keyboardHeight + restingBottomInset : keyboardHeight;

  // The sheet's height must be a concrete number (a '%' string can't resolve —
  // its parent has no definite height for Yoga to measure against), and it's
  // capped so the sheet always sits fully in the space above the keyboard.
  // When the keyboard is closed this is just 85% of the window (spans nicely
  // to the bottom); when open it's whatever fits between the top inset and the
  // keyboard, so the composer stays visible and nothing overflows.
  const sheetHeight = Math.min(windowHeight * 0.85, windowHeight - keyboardLift - insets.top - Spacing.two);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    (() => {
      setLoading(true);
      setReplyTo(null);
    })();
    getComments(postId).then((rows) => {
      if (cancelled) return;
      setComments(rows);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [visible, postId]);

  const childrenOf = useMemo(() => {
    const map = new Map<number | null, FeedComment[]>();
    for (const c of comments) {
      const arr = map.get(c.parent_id) ?? [];
      arr.push(c);
      map.set(c.parent_id, arr);
    }
    return map;
  }, [comments]);

  // So a reply can show "@parent-author" derived from the tree, without that
  // mention ever being baked into the stored comment body.
  const byId = useMemo(() => new Map(comments.map((c) => [c.id, c])), [comments]);

  const post = async (text: string, parentId?: number) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setPosting(true);
    try {
      const created = await addComment(postId, trimmed, parentId);
      const next = [...comments, created];
      setComments(next);
      onCountChange?.(next.length);
      if (parentId) setReplyTo(null);
      else setBody('');
    } finally {
      setPosting(false);
    }
  };

  // Composer send. Waits one frame so a just-typed final word (or the whole
  // string, if the IME was still composing it when the tap blurred the input)
  // has committed via onChangeText, then reads bodyRef — not `body` state,
  // which can be stale at tap time. This is why the button isn't gated on
  // `body`: doing so let an empty-but-composing state disable it, so the first
  // tap only blurred/committed the text and a second was needed to actually
  // send. Mirrors nons-native's chat-thread-screen.tsx handleSend.
  const handleSend = async () => {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const content = bodyRef.current.trim();
    if (!content || posting) return;
    bodyRef.current = '';
    await post(content);
  };

  const remove = async (id: number) => {
    // Drop the comment and every reply nested beneath it (mirrors the server).
    const toRemove = new Set<number>([id]);
    for (let changed = true; changed; ) {
      changed = false;
      for (const c of comments) {
        if (c.parent_id != null && toRemove.has(c.parent_id) && !toRemove.has(c.id)) {
          toRemove.add(c.id);
          changed = true;
        }
      }
    }
    await deleteComment(id);
    const next = comments.filter((c) => !toRemove.has(c.id));
    setComments(next);
    onCountChange?.(next.length);
  };

  const topLevel = childrenOf.get(null) ?? [];

  const sheetContent = (
    <>
      <View style={styles.headerRow}>
        <ThemedText type="smallBold">Comments</ThemedText>
        <Pressable onPress={onClose} hitSlop={8}>
          <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
        </Pressable>
      </View>

      {/* flex:1 (not a maxHeight cap) so the thread fills every bit of
          vertical space between the header and the composer — otherwise a
          short thread leaves a dead gap above the composer instead of the
          sheet reading as one continuous panel down to the bottom. */}
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {loading ? (
          <View>
            {Array.from({ length: 3 }).map((_, i) => (
              <CommentSkeleton key={i} />
            ))}
          </View>
        ) : topLevel.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            No comments yet — be the first.
          </ThemedText>
        ) : (
          <View style={styles.thread}>
            {topLevel.map((c) => (
              <CommentNode
                key={c.id}
                comment={c}
                childrenOf={childrenOf}
                byId={byId}
                depth={0}
                replyTo={replyTo}
                setReplyTo={setReplyTo}
                onReply={post}
                onDelete={remove}
                posting={posting}
                meId={user ? Number(user.id) : undefined}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {user && (
        <View
          style={[
            styles.composerRow,
            {
              borderTopColor: theme.backgroundSelected,
              paddingBottom: keyboardVisible ? Spacing.two : Math.max(insets.bottom, Spacing.two),
            },
          ]}>
          <Avatar avatarUrl={user.avatar} name={user.firstName || user.username} />
          <TextInput
            value={body}
            onChangeText={(value) => {
              bodyRef.current = value;
              setBody(value);
            }}
            placeholder="Write a comment…"
            placeholderTextColor={theme.textSecondary}
            multiline
            style={[styles.composerInput, { backgroundColor: theme.backgroundSelected, color: theme.text }]}
          />
          {/* onPressIn, not onPress: tapping send dismisses the keyboard, which
              grows the sheet and moves this button — a move that can cancel an
              onPress (it only fires on release) mid-touch. Acting on touch-down
              sidesteps that. Gated only on `posting`, never on `body` — see
              handleSend for why gating on the (Android-composing-stale) body
              text caused the two-tap send. Greyed when empty, still tappable. */}
          <Pressable
            onPressIn={handleSend}
            disabled={posting}
            style={[styles.sendButton, { backgroundColor: NONS_PRIMARY, opacity: posting || !body.trim() ? 0.5 : 1 }]}>
            <SymbolView name={SEND_ICON} tintColor="#ffffff" size={14} />
          </Pressable>
        </View>
      )}
    </>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* The backdrop is an absolute fill *behind* the sheet, not a flex
          sibling — as a `flex: 1` sibling it stole half the modal height, so
          the sheet overflowed its own container and the keyboard push had
          nothing clean to move. Now the padded flex column owns the full
          window: it bottom-anchors the sheet, and its paddingBottom lifts the
          whole thing above the keyboard by the measured amount. box-none lets
          taps in the empty area above the sheet fall through to the backdrop. */}
      <Pressable style={styles.modalBackdrop} onPress={onClose} />
      <View style={[styles.sheetWrap, { paddingBottom: keyboardLift }]} pointerEvents="box-none">
        <ThemedView type="backgroundElement" style={[styles.sheet, { height: sheetHeight }]}>
          {sheetContent}
        </ThemedView>
      </View>
    </Modal>
  );
}

function Avatar({ avatarUrl, name, small }: { avatarUrl?: string; name: string; small?: boolean }) {
  const theme = useTheme();
  const size = small ? 28 : 32;
  return (
    <Image
      source={avatarUrl ? { uri: avatarUrl } : undefined}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: theme.backgroundSelected }}
      contentFit="cover"
    />
  );
}

function CommentNode({
  comment,
  childrenOf,
  byId,
  depth,
  replyTo,
  setReplyTo,
  onReply,
  onDelete,
  posting,
  meId,
}: {
  comment: FeedComment;
  childrenOf: Map<number | null, FeedComment[]>;
  byId: Map<number, FeedComment>;
  depth: number;
  replyTo: number | null;
  setReplyTo: (id: number | null) => void;
  onReply: (body: string, parentId?: number) => Promise<void>;
  onDelete: (id: number) => void;
  posting: boolean;
  meId?: number;
}) {
  const theme = useTheme();
  const [replyBody, setReplyBody] = useState('');
  const replies = childrenOf.get(comment.id) ?? [];
  const replying = replyTo === comment.id;
  const isOwn = meId != null && comment.author.id === meId;
  // Derived from the tree (parent_id → parent comment), not stored in the
  // body — so the mention always reflects the current username.
  const replyingToComment = comment.parent_id != null ? byId.get(comment.parent_id) : undefined;
  const childIndent = depth + 1 < MAX_DEPTH;

  return (
    <View>
      <View style={styles.nodeRow}>
        <Link href={{ pathname: '/u/[id]/library', params: { id: comment.author.username } }} asChild>
          <Pressable>
            <Avatar avatarUrl={comment.author.avatar_url} name={comment.author.name} small />
          </Pressable>
        </Link>
        <View style={styles.nodeBody}>
          <View style={styles.nodeHeaderRow}>
            <Link href={{ pathname: '/u/[id]/library', params: { id: comment.author.username } }} asChild>
              <Pressable style={styles.nodeByline}>
                <ThemedText type="small" style={styles.nodeAuthorName} numberOfLines={1}>
                  {comment.author.name}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  · {relativeTime(comment.created_at)}
                </ThemedText>
              </Pressable>
            </Link>
            {isOwn && (
              <Pressable onPress={() => onDelete(comment.id)} hitSlop={8}>
                <SymbolView name={TRASH_ICON} tintColor={theme.textSecondary} size={14} />
              </Pressable>
            )}
          </View>

          <ThemedText type="small" style={styles.nodeText}>
            {replyingToComment && (
              <ThemedText type="small" style={{ color: NONS_PRIMARY, fontWeight: '600' }}>
                @{replyingToComment.author.username}{' '}
              </ThemedText>
            )}
            {comment.body}
          </ThemedText>

          <Pressable onPress={() => setReplyTo(replying ? null : comment.id)} style={styles.replyButton}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.replyButtonText}>
              Reply
            </ThemedText>
          </Pressable>

          {replying && (
            <View style={styles.replyBox}>
              <TextInput
                autoFocus
                value={replyBody}
                onChangeText={setReplyBody}
                placeholder={`Reply to @${comment.author.username}…`}
                placeholderTextColor={theme.textSecondary}
                multiline
                style={[styles.replyInput, { backgroundColor: theme.backgroundSelected, color: theme.text }]}
              />
              <View style={styles.replyActionsRow}>
                <Pressable
                  onPress={() => {
                    setReplyTo(null);
                    setReplyBody('');
                  }}
                  style={styles.replyCancelButton}>
                  <ThemedText type="small" themeColor="textSecondary">
                    Cancel
                  </ThemedText>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    await onReply(replyBody, comment.id);
                    setReplyBody('');
                  }}
                  disabled={posting || !replyBody.trim()}
                  style={[
                    styles.replyPostButton,
                    { backgroundColor: NONS_PRIMARY, opacity: posting || !replyBody.trim() ? 0.5 : 1 },
                  ]}>
                  <ThemedText type="small" style={{ color: '#ffffff', fontWeight: '600' }}>
                    Post
                  </ThemedText>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </View>

      {replies.length > 0 && (
        <View style={[styles.repliesWrap, childIndent && { marginLeft: Spacing.four, borderLeftWidth: 1, borderLeftColor: theme.backgroundSelected, paddingLeft: Spacing.two }]}>
          {replies.map((r) => (
            <CommentNode
              key={r.id}
              comment={r}
              childrenOf={childrenOf}
              byId={byId}
              depth={depth + 1}
              replyTo={replyTo}
              setReplyTo={setReplyTo}
              onReply={onReply}
              onDelete={onDelete}
              posting={posting}
              meId={meId}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheetWrap: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.three,
  },
  scroll: {
    flex: 1,
  },
  thread: {
    gap: Spacing.three,
    paddingBottom: Spacing.two,
  },
  nodeRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  nodeBody: {
    flex: 1,
    minWidth: 0,
  },
  nodeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  nodeByline: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    flexShrink: 1,
  },
  nodeAuthorName: {
    fontWeight: '700',
  },
  nodeText: {
    marginTop: 2,
    lineHeight: 19,
  },
  replyButton: {
    marginTop: Spacing.one,
    alignSelf: 'flex-start',
  },
  replyButtonText: {
    fontWeight: '600',
  },
  replyBox: {
    marginTop: Spacing.two,
    gap: Spacing.one + 2,
  },
  replyInput: {
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one + 2,
    fontSize: 13,
    lineHeight: 18,
    minHeight: 40,
    textAlignVertical: 'top',
  },
  replyActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.two,
  },
  replyCancelButton: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  replyPostButton: {
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  repliesWrap: {
    marginTop: Spacing.three,
    gap: Spacing.three,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    borderTopWidth: 1,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
  },
  composerInput: {
    flex: 1,
    borderRadius: Spacing.two + 4,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one + 4,
    fontSize: 13,
    lineHeight: 18,
    maxHeight: 90,
  },
  sendButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

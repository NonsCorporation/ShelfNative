import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type GestureResponderEvent,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SkeletonBlock } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import { MediaType, NONS_PRIMARY } from '@/lib/media';

const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };
const CHEVRON_DOWN_ICON = { ios: 'chevron.down' as const, android: 'expand_more' as const, web: 'expand_more' as const };
const INFO_ICON = { ios: 'info.circle' as const, android: 'info' as const, web: 'info' as const };
const FINISH_ICON = { ios: 'checkmark.circle.fill' as const, android: 'done_all' as const, web: 'done_all' as const };

// Approximates the iOS keyboard's own animation curve, so the sheet travels
// with the keyboard instead of easing on a visibly different arc.
const KEYBOARD_EASING = Easing.bezier(0.17, 0.59, 0.4, 0.77);
// Android's keyboardDidShow fires once the keyboard is already up and carries
// no duration, so we animate over a close-enough default instead.
const ANDROID_KEYBOARD_DURATION = 220;

// Series episodes from GET /api/media/:id/episodes (grouped by season) —
// mirrors nons-library-server's media_model.Episode / MediaOne.tsx's Episode.
export interface Episode {
  id: number;
  season: number;
  number: number;
  title?: string;
  overview?: string;
  air_date?: string;
  runtime_min?: number;
  still_url?: string;
}
export interface EpisodesResponse {
  seasons: { season: number; episodes: Episode[] }[];
  watched: Record<string, number>;
  watched_count: number;
  total: number;
}

export interface ProgressUpdate {
  page?: number;
  watchedCount?: number;
  totalEpisodes?: number;
}

// 1:1 port of nons-library's ProgressModal.tsx: where am I in this book/
// series? Books track the current page or percent (switchable); series tick
// off watched episodes, each with an info card (still/overview/air date).
// Either way a short note can be logged alongside, optionally shared to the
// feed. "I'm finished" hands off to the caller's own ending flow (rate/
// review/dates — FinishSheet). Self-contained (fetches/persists its own page
// & episode state on open) so it's reusable anywhere an item can be "in
// progress" — the media detail screen and the feed's "In progress" widget
// alike.
export function ProgressSheet({
  visible,
  mediaId,
  mediaType,
  title,
  totalPages,
  onClose,
  onFinish,
  onProgressChange,
}: {
  visible: boolean;
  mediaId: number;
  mediaType: MediaType;
  title?: string;
  /** Total pages to measure against — the selected edition's, when set. */
  totalPages?: number;
  onClose: () => void;
  /** Called when the user hits "I'm finished" — the caller swaps in its own
   *  ending (rate/review/dates) flow. */
  onFinish: () => void;
  /** Notifies the caller after a successful save/toggle, so it can update
   *  whatever progress display it derived from its own last fetch (e.g. the
   *  feed's percentage bar) without waiting on a full reload. */
  onProgressChange?: (update: ProgressUpdate) => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isBook = mediaType === 'book';
  // Scrolls the note field into view once the sheet has shrunk around the
  // keyboard (see below) — the note card is the last thing in the body, so
  // scrollToEnd puts it right above the keyboard.
  const bodyRef = useRef<ScrollView>(null);

  const [mode, setMode] = useState<'pages' | 'pct'>('pages');
  const [page, setPage] = useState('');
  const [note, setNote] = useState('');
  const [share, setShare] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [episodes, setEpisodes] = useState<EpisodesResponse | null>(null);
  const [episodesLoading, setEpisodesLoading] = useState(false);
  // Explicit expand/collapse per season; unset seasons default to collapsed
  // when fully watched (so a 15-season show isn't an endless wall of episodes).
  const [openSeasons, setOpenSeasons] = useState<Record<number, boolean>>({});
  // The episode whose info card is showing, anchored to the tapped corner
  // button.
  const [info, setInfo] = useState<{ ep: Episode; x: number; y: number } | null>(null);

  // Keyboard handling, same approach (and for the same reasons) as
  // comment-sheet.tsx: KeyboardAvoidingView is unreliable inside a RN <Modal>
  // — on Android the Modal is its own Dialog window that never receives the
  // Activity's adjustResize, and on iOS a fixed-height sheet plus KAV padding
  // just overflows. So we measure the keyboard ourselves, then shrink the
  // sheet to fit above it and lift it by that amount, which keeps the note
  // field visible instead of buried behind the keyboard.
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  // Android's edge-to-edge keyboard height excludes the gesture/nav bar, so
  // lifting by it alone leaves the field short by that bar's height. Held in
  // state rather than read live because insets.bottom collapses toward 0
  // while the keyboard is open.
  const [restingBottomInset, setRestingBottomInset] = useState(insets.bottom);
  useEffect(() => {
    // IIFE, not a direct call: react-hooks/set-state-in-effect flags setState
    // invoked straight from an effect body (same convention as comment-sheet).
    (() => {
      if (keyboardHeight === 0 && insets.bottom > 0) setRestingBottomInset(insets.bottom);
    })();
  }, [keyboardHeight, insets.bottom]);

  // How long the keyboard itself takes to travel — iOS reports it on the
  // will* events, so the sheet can animate over exactly the same window. Held
  // in a ref (not state) because it's only ever read when starting the
  // animation below, and shouldn't itself trigger a render.
  const keyboardDurationRef = useRef(250);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (e) => {
      keyboardDurationRef.current = e.duration || ANDROID_KEYBOARD_DURATION;
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hide = Keyboard.addListener(hideEvent, (e) => {
      keyboardDurationRef.current = e?.duration || ANDROID_KEYBOARD_DURATION;
      setKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const keyboardLift =
    keyboardHeight > 0 && Platform.OS === 'android' ? keyboardHeight + restingBottomInset : keyboardHeight;

  // The sheet's resize/lift runs on the UI thread via Reanimated rather than
  // as a plain re-render — a re-render snaps to the new layout in one frame
  // while the keyboard is still sliding, which is the jump this smooths out.
  // `lift` is the travel in px; `openness` (0→1) drives everything that just
  // needs to cross-fade between the closed and open resting states.
  const lift = useSharedValue(0);
  const openness = useSharedValue(0);
  useEffect(() => {
    const config = { duration: keyboardDurationRef.current, easing: KEYBOARD_EASING };
    lift.value = withTiming(keyboardLift, config);
    openness.value = withTiming(keyboardLift > 0 ? 1 : 0, config);
  }, [keyboardLift, lift, openness]);

  // Heights are concrete numbers, never '%' strings — the parent has no
  // definite height for Yoga to resolve a percentage against. Closed
  // keyboard: a generous 88% of the window. Open: exactly what fits between
  // the top inset and the keyboard, so the sheet never overflows and the note
  // stays on screen.
  const maxSheetHeight = windowHeight * 0.88;
  const restingBottomPadding = Math.max(restingBottomInset, Spacing.three);
  const wrapAnimatedStyle = useAnimatedStyle(() => ({ paddingBottom: lift.value }));
  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    height: Math.min(maxSheetHeight, windowHeight - lift.value - insets.top - Spacing.two),
    // Eased rather than switched, so the safe-area padding the sheet no longer
    // needs once it's lifted clear of the bottom edge fades out in step.
    paddingBottom: interpolate(openness.value, [0, 1], [restingBottomPadding, Spacing.three], Extrapolation.CLAMP),
  }));

  useEffect(() => {
    if (!visible) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMode('pages');
    setPage('');
    setNote('');
    setShare(true);
    setSaved(false);
    setEpisodes(null);
    setOpenSeasons({});
    setInfo(null);
    let cancelled = false;

    if (mediaType === 'book') {
      libraryFetch(`/api/activity/progress?media_id=${mediaId}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (cancelled) return;
          const latest = data?.items?.[0];
          if (!latest) return;
          if (latest.page > 0) {
            setMode('pages');
            setPage(String(latest.page));
          } else if (latest.progress_pct > 0) {
            setMode('pct');
            setPage(String(latest.progress_pct));
          }
        })
        .catch(() => {});
    } else {
      setEpisodesLoading(true);
      libraryFetch(`/api/media/${mediaId}/episodes`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data) setEpisodes(data);
        })
        .finally(() => {
          if (!cancelled) setEpisodesLoading(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [visible, mediaId, mediaType]);

  const total = totalPages ?? 0;
  const inputNum = parseFloat(page);
  const validInput = !Number.isNaN(inputNum) && inputNum >= 0;

  // Derive pct and pageNum from whichever mode is active.
  const pct = !validInput ? 0 : mode === 'pct' ? Math.min(inputNum, 100) : total > 0 ? Math.min(100, (inputNum / total) * 100) : 0;
  const pageNum = !validInput ? 0 : mode === 'pages' ? Math.round(inputNum) : total > 0 ? Math.round((inputNum / 100) * total) : 0;
  const isOver = mode === 'pages' && total > 0 && inputNum > total;

  const switchMode = useCallback(
    (m: 'pages' | 'pct') => {
      if (m === mode) return;
      setSaved(false);
      const cur = parseFloat(page);
      if (!Number.isNaN(cur) && cur > 0) {
        if (m === 'pct') {
          const computed = total > 0 ? Math.min(100, Math.round((cur / total) * 100)) : 0;
          setPage(computed > 0 ? String(computed) : '');
        } else {
          const computed = total > 0 ? Math.round((cur / 100) * total) : 0;
          setPage(computed > 0 ? String(computed) : '');
        }
      }
      setMode(m);
    },
    [mode, page, total]
  );

  const savePage = useCallback(async () => {
    if (!validInput || inputNum <= 0) return;
    setSaving(true);
    setSaved(false);
    try {
      await libraryFetch('/api/activity/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ media_id: mediaId, page: pageNum, progress_pct: Math.round(pct), note, share }),
      });
      setSaved(true);
      onProgressChange?.({ page: pageNum });
    } finally {
      setSaving(false);
    }
  }, [validInput, inputNum, mediaId, pageNum, pct, note, share, onProgressChange]);

  // Series have no single "save" step (each episode toggle saves itself
  // immediately) — a note needs its own action, logged against the current
  // watched percentage so it reads the same as a book's "30% — seems boring".
  const saveSeriesNote = useCallback(async () => {
    if (!note.trim()) return;
    setSaving(true);
    setSaved(false);
    try {
      const notePct = episodes && episodes.total > 0 ? Math.round((episodes.watched_count / episodes.total) * 100) : 0;
      await libraryFetch('/api/activity/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ media_id: mediaId, progress_pct: notePct, note, share }),
      });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }, [note, episodes, mediaId, share]);

  // Opens/moves the episode info card to the tapped corner button (toggles
  // off if the same episode is tapped again).
  const showInfo = useCallback((e: GestureResponderEvent, ep: Episode) => {
    const { pageX, pageY } = e.nativeEvent;
    setInfo((cur) => (cur?.ep.id === ep.id ? null : { ep, x: pageX, y: pageY }));
  }, []);

  const toggleEpisode = useCallback(
    async (episodeId: number, watched: boolean) => {
      if (!episodes) return;
      const nextWatched = { ...episodes.watched };
      if (watched) nextWatched[episodeId] = Math.floor(Date.now() / 1000);
      else delete nextWatched[episodeId];
      const nextCount = Object.keys(nextWatched).length;
      setEpisodes({ ...episodes, watched: nextWatched, watched_count: nextCount });
      onProgressChange?.({ watchedCount: nextCount, totalEpisodes: episodes.total });
      try {
        await libraryFetch(`/api/episodes/${episodeId}/watch`, { method: watched ? 'PUT' : 'DELETE' });
      } catch {
        // best-effort
      }
    },
    [episodes, onProgressChange]
  );

  const overColor = '#e07070';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* Backdrop is an absolute fill *behind* the sheet, not a flex sibling —
          as a flex:1 sibling it would steal half the modal height, leaving the
          sheet to overflow its container with nothing clean for the keyboard
          lift to move. The padded flex column below owns the full window:
          it bottom-anchors the sheet and lifts it clear of the keyboard. */}
      <Pressable style={styles.modalBackdrop} onPress={onClose} />
      <Animated.View style={[styles.sheetWrap, wrapAnimatedStyle]} pointerEvents="box-none">
        {/* Animated.View rather than ThemedView — the height/padding here are
            driven on the UI thread, so the background colour is applied
            directly instead of going through the themed wrapper. */}
        <Animated.View
          style={[styles.sheet, { backgroundColor: theme.backgroundElement }, sheetAnimatedStyle]}>
          <View style={styles.sheetHeader}>
            <View style={styles.sheetHeaderText}>
              <ThemedText type="smallBold" style={styles.sheetTitle}>
                Update progress
              </ThemedText>
              {title ? (
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {title}
                </ThemedText>
              ) : null}
            </View>
            {/* Compact "done with it" chip, right in the header — the thing
                people most often open this sheet to reach, so it shouldn't
                take scrolling past progress/notes to find. */}
            <Pressable
              onPress={onFinish}
              style={[styles.finishChip, { borderColor: NONS_PRIMARY, backgroundColor: `${NONS_PRIMARY}1a` }]}>
              <SymbolView name={FINISH_ICON} tintColor={NONS_PRIMARY} size={14} />
              <Text style={[styles.finishChipText, { color: NONS_PRIMARY }]}>Finished</Text>
            </Pressable>
            <Pressable onPress={onClose} hitSlop={8} style={styles.sheetCloseButton}>
              <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
            </Pressable>
          </View>

          {/* flex:1 (not a maxHeight cap) — the sheet above now has a concrete
              height, so the body fills exactly the space left under the
              header, and shrinks with the sheet when the keyboard opens. */}
          <ScrollView
            ref={bodyRef}
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled">
            {/* Book: current page/percent + progress bar. */}
            {isBook && (
              <View style={[styles.card, { backgroundColor: theme.background }]}>
                <View style={styles.modeRow}>
                  <ThemedText type="small" style={styles.modeLabel}>
                    {mode === 'pages' ? 'Current page' : 'Percent'}
                  </ThemedText>
                  <View style={[styles.modeToggle, { backgroundColor: theme.backgroundSelected }]}>
                    {(['pages', 'pct'] as const).map((m) => (
                      <Pressable
                        key={m}
                        onPress={() => switchMode(m)}
                        style={[styles.modeButton, mode === m && { backgroundColor: theme.backgroundElement }]}>
                        <Text style={[styles.modeButtonText, { color: theme.text, fontWeight: mode === m ? '700' : '500' }]}>
                          {m === 'pages' ? 'Pages' : '%'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <View style={styles.progressInputRow}>
                  <TextInput
                    value={page}
                    onChangeText={(v) => {
                      setPage(v);
                      setSaved(false);
                    }}
                    keyboardType="number-pad"
                    placeholder={mode === 'pct' ? '0 – 100' : total ? `0 – ${total}` : 'Page'}
                    placeholderTextColor={theme.textSecondary}
                    style={[
                      styles.progressInput,
                      { backgroundColor: theme.backgroundSelected, color: theme.text, borderColor: isOver ? overColor : 'transparent' },
                    ]}
                  />
                  {mode === 'pages' && total > 0 && (
                    <Text style={[styles.progressInputSuffix, { color: isOver ? overColor : theme.textSecondary }]}> / {total}</Text>
                  )}
                  {mode === 'pct' && validInput && (
                    <Text style={[styles.progressInputSuffix, { color: theme.textSecondary }]}>{Math.round(pct)}%</Text>
                  )}
                </View>

                <View style={[styles.progressTrack, { backgroundColor: theme.backgroundSelected }]}>
                  <View style={[styles.progressFill, { width: `${Math.min(pct, 100)}%`, backgroundColor: isOver ? overColor : NONS_PRIMARY }]} />
                </View>
              </View>
            )}

            {/* Series: tick off watched episodes. */}
            {!isBook && (
              <View style={styles.seriesSection}>
                {episodesLoading ? (
                  <>
                    <SkeletonBlock style={{ height: 14, width: '50%', marginBottom: Spacing.two }} />
                    <SkeletonBlock style={{ height: 14, width: '40%' }} />
                  </>
                ) : episodes && episodes.total > 0 ? (
                  <>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.watchedSummary}>
                      {episodes.watched_count} of {episodes.total} watched
                    </ThemedText>
                    {episodes.seasons.map((s) => {
                      const seen = s.episodes.filter((ep) => episodes.watched[ep.id]).length;
                      const full = s.episodes.length > 0 && seen === s.episodes.length;
                      const open = openSeasons[s.season] ?? !full;
                      return (
                        <View key={s.season} style={[styles.seasonCard, { backgroundColor: theme.background }]}>
                          <Pressable
                            onPress={() => setOpenSeasons((prev) => ({ ...prev, [s.season]: !open }))}
                            style={styles.seasonHeaderRow}>
                            <View style={styles.seasonHeaderLeft}>
                              <SymbolView
                                name={CHEVRON_DOWN_ICON}
                                tintColor={theme.textSecondary}
                                size={14}
                                style={{ transform: [{ rotate: open ? '0deg' : '-90deg' }] }}
                              />
                              <ThemedText type="smallBold">Season {s.season}</ThemedText>
                            </View>
                            <Text style={[styles.seasonCount, { color: full ? NONS_PRIMARY : theme.textSecondary }]}>
                              {seen}/{s.episodes.length}
                              {full ? ' ✓' : ''}
                            </Text>
                          </Pressable>
                          {open && (
                            <View style={styles.episodeGrid}>
                              {s.episodes.map((ep) => {
                                const watched = !!episodes.watched[ep.id];
                                return (
                                  <View key={ep.id} style={styles.episodeCellWrap}>
                                    <Pressable
                                      onPress={() => toggleEpisode(ep.id, !watched)}
                                      style={[
                                        styles.episodeCell,
                                        watched
                                          ? { backgroundColor: `${NONS_PRIMARY}33`, borderColor: NONS_PRIMARY }
                                          : { borderColor: theme.backgroundElement },
                                      ]}>
                                      <Text style={{ color: watched ? NONS_PRIMARY : theme.textSecondary, fontSize: 14, fontWeight: '600' }}>
                                        {ep.number}
                                      </Text>
                                    </Pressable>
                                    <Pressable
                                      onPress={(e) => showInfo(e, ep)}
                                      hitSlop={6}
                                      style={[styles.episodeInfoButton, { backgroundColor: theme.backgroundElement }]}>
                                      <SymbolView
                                        name={INFO_ICON}
                                        tintColor={info?.ep.id === ep.id ? NONS_PRIMARY : theme.textSecondary}
                                        size={11}
                                      />
                                    </Pressable>
                                  </View>
                                );
                              })}
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </>
                ) : (
                  <ThemedText themeColor="textSecondary">No episodes yet</ThemedText>
                )}
              </View>
            )}

            {/* Note — a short thought at this point in the book/series, plus
                the save action: books update page/percent + note together;
                series (no single save step) get their own small save action
                for just the note, logged against the current watched
                percentage. */}
            <View style={[styles.card, { backgroundColor: theme.background }]}>
              <ThemedText type="small" style={styles.noteLabel}>
                Progress note
              </ThemedText>
              <TextInput
                value={note}
                onChangeText={(v) => {
                  setNote(v);
                  setSaved(false);
                }}
                placeholder="A quick thought at this point…"
                placeholderTextColor={theme.textSecondary}
                // The note card is the last thing in the body, so scrolling to
                // the end parks it just above the keyboard. Deferred until the
                // sheet has finished shrinking around the keyboard — scrolling
                // mid-animation lands against a layout that's still moving.
                onFocus={() =>
                  setTimeout(() => bodyRef.current?.scrollToEnd({ animated: true }), keyboardDurationRef.current)
                }
                multiline
                numberOfLines={2}
                style={[styles.noteInput, { backgroundColor: theme.backgroundSelected, color: theme.text }]}
              />
              {isBook ? (
                <Pressable
                  onPress={savePage}
                  disabled={saving || !validInput || inputNum <= 0}
                  style={[
                    styles.saveButton,
                    { borderColor: theme.backgroundSelected, opacity: saving || !validInput || inputNum <= 0 ? 0.5 : 1 },
                  ]}>
                  <Text style={[styles.saveButtonText, { color: theme.text }]}>
                    {saving ? 'Saving…' : saved ? 'Saved' : 'Update progress'}
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={saveSeriesNote}
                  disabled={saving || !note.trim()}
                  style={[styles.saveButton, { borderColor: theme.backgroundSelected, opacity: saving || !note.trim() ? 0.5 : 1 }]}>
                  <Text style={[styles.saveButtonText, { color: theme.text }]}>{saving ? 'Saving…' : saved ? 'Saved' : 'Save note'}</Text>
                </Pressable>
              )}
              <View style={styles.shareRow}>
                <ThemedText type="small">Share to feed</ThemedText>
                <Switch value={share} onValueChange={setShare} trackColor={{ true: NONS_PRIMARY }} />
              </View>
            </View>
          </ScrollView>
        </Animated.View>
      </Animated.View>

      {/* Episode info card, anchored to the tapped corner button, clamped to
          the screen. A transparent backdrop dismisses it on a tap anywhere. */}
      {info && (
        <>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setInfo(null)} />
          <View
            style={[
              styles.infoCard,
              {
                left: Math.min(Math.max(info.x - 8, 8), windowWidth - 232),
                top: Math.min(info.y + 6, windowHeight - 200),
                backgroundColor: theme.backgroundElement,
                borderColor: theme.backgroundSelected,
              },
            ]}>
            {info.ep.still_url ? <Image source={{ uri: info.ep.still_url }} style={styles.infoCardImage} contentFit="cover" /> : null}
            <View style={styles.infoCardBody}>
              <ThemedText type="smallBold" numberOfLines={2}>
                {info.ep.title || `S${info.ep.season}E${info.ep.number}`}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.infoCardMeta}>
                S{info.ep.season} · E{info.ep.number}
                {info.ep.air_date ? ` · ${info.ep.air_date}` : ''}
              </ThemedText>
              {info.ep.overview ? (
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={4} style={styles.infoCardOverview}>
                  {info.ep.overview}
                </ThemedText>
              ) : null}
            </View>
          </View>
        </>
      )}
    </Modal>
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
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  sheetHeaderText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  sheetTitle: {
    fontSize: 17,
    lineHeight: 22,
  },
  sheetCloseButton: {
    padding: Spacing.one,
  },
  body: {
    flex: 1,
  },
  // Lets the note card scroll clear of the keyboard even when the content is
  // otherwise short enough to fit — without it scrollToEnd has nowhere to go.
  bodyContent: {
    paddingBottom: Spacing.three,
  },
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  modeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modeLabel: {
    fontWeight: '600',
  },
  modeToggle: {
    flexDirection: 'row',
    borderRadius: Spacing.two,
    padding: 2,
    gap: 2,
  },
  modeButton: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
    borderRadius: Spacing.one + 2,
  },
  modeButtonText: {
    fontSize: 13,
  },
  progressInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  progressInput: {
    width: 130,
    height: 48,
    borderRadius: Spacing.two,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: 0,
    fontSize: 17,
    fontWeight: '600',
    textAlignVertical: 'center',
  },
  progressInputSuffix: {
    fontSize: 15,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  seriesSection: {
    marginBottom: Spacing.three,
    gap: Spacing.two,
  },
  watchedSummary: {
    marginBottom: Spacing.one,
  },
  seasonCard: {
    borderRadius: Spacing.two,
  },
  seasonHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  seasonHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  seasonCount: {
    fontSize: 12,
    fontWeight: '600',
  },
  episodeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
  },
  episodeCellWrap: {
    position: 'relative',
  },
  episodeCell: {
    width: 46,
    height: 44,
    borderRadius: Spacing.one + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  episodeInfoButton: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteLabel: {
    fontWeight: '600',
  },
  noteInput: {
    minHeight: 64,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  saveButton: {
    alignSelf: 'flex-start',
    borderRadius: Spacing.two,
    borderWidth: 1,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two + 4,
  },
  saveButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.one,
  },
  finishChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Spacing.four,
    borderWidth: 1,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one + 2,
  },
  finishChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  infoCard: {
    position: 'absolute',
    width: 224,
    borderRadius: Spacing.three,
    borderWidth: 1,
    overflow: 'hidden',
  },
  infoCardImage: {
    width: '100%',
    aspectRatio: 16 / 9,
  },
  infoCardBody: {
    padding: Spacing.two + 2,
    gap: 2,
  },
  infoCardMeta: {
    marginTop: 2,
  },
  infoCardOverview: {
    marginTop: Spacing.one,
    lineHeight: 16,
  },
});

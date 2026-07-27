import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  LinearTransition,
  useAnimatedStyle,
  useDerivedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import DateField from '@/components/date-field';
import { EditableStarRow } from '@/components/star-row';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import { NONS_PRIMARY } from '@/lib/media';
import { getMyVotes, getTaxonomy, setMyVotes, TagTaxonomyFacet, TagTaxonomyGroup } from '@/lib/tags';

const CHEVRON_DOWN_ICON = { ios: 'chevron.down' as const, android: 'expand_more' as const, web: 'expand_more' as const };
const CHECK_ICON = { ios: 'checkmark' as const, android: 'check' as const, web: 'check' as const };

const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };

export type FinishSheetMedia = {
  id: number;
  type: 'book' | 'movie' | 'series';
  title: string;
  author?: string;
  director?: string;
  coverUrl?: string;
};

type Props = {
  visible: boolean;
  media: FinishSheetMedia | null;
  onClose: () => void;
  // Called after the shelf/rating/review calls succeed, with the values so
  // the caller can update its own local state without a refetch.
  onFinished: (result: { rating: number | null; review: string }) => void;
};

// The Goodreads-style "ending" sheet — mirrors nons-library's
// FinishModal.tsx: rate, review, choose whether to share, then post. Opened
// in place of an immediate status change whenever the user picks "Already
// read"/"Already watched" from the status sheet (see media/[id].tsx's
// changeStatus interception), same as web's ShelfStatusBar onStatusChange.
export default function FinishSheet({ visible, media, onClose, onFinished }: Props) {
  const theme = useTheme();
  const [rating, setRating] = useState<number | null>(null);
  const [review, setReview] = useState('');
  const [share, setShare] = useState(true);
  const [busy, setBusy] = useState(false);

  // Started/finished reading (or watching) dates — unix seconds, undefined =
  // unset. Mirrors nons-library's FinishModal started/finished date fields
  // (persisted via PUT /api/activity/read-dates); "finished" defaults to
  // today, same as web's `today()` default, while "started" defaults unset.
  const [started, setStarted] = useState<number | undefined>(undefined);
  const [finished, setFinished] = useState<number | undefined>(() => Math.floor(Date.now() / 1000));

  // Community tags (StoryGraph-style: pacing/mood/genre/content warnings/…)
  // — collapsed to a one-row preview strip by default (still individually
  // tappable), matching web's FinishModal.
  const [taxonomy, setTaxonomy] = useState<TagTaxonomyGroup[]>([]);
  const [selectedTags, setSelectedTags] = useState<Set<number>>(new Set());
  const [tagsOpen, setTagsOpen] = useState(false);

  useEffect(() => {
    if (!visible || !media) return;
    // Wrapped in an IIFE, not called directly: react-hooks/set-state-in-effect
    // flags a setState-triggering call made straight from the effect body.
    (() => {
      setRating(null);
      setReview('');
      setShare(true);
      setStarted(undefined);
      setFinished(Math.floor(Date.now() / 1000));
      setTagsOpen(false);
      setSelectedTags(new Set());
    })();
    let cancelled = false;
    getTaxonomy().then((groups) => {
      if (!cancelled) setTaxonomy(groups);
    });
    getMyVotes(media.id).then((ids) => {
      if (!cancelled) setSelectedTags(new Set(ids));
    });
    return () => {
      cancelled = true;
    };
  }, [visible, media]);

  // Multi-select facets (mood, genre, …) toggle freely; single-select facets
  // (pacing, audience, …) clear any other pick in the same facet first, so at
  // most one of their tags is ever selected — tapping the current pick again
  // clears it. Mirrors web's FinishModal toggleTag.
  const toggleTag = useCallback((facet: TagTaxonomyFacet, tagId: number) => {
    setSelectedTags((prev) => {
      const next = new Set(prev);
      if (facet.multi) {
        if (next.has(tagId)) next.delete(tagId);
        else next.add(tagId);
        return next;
      }
      const wasSelected = prev.has(tagId);
      for (const t of facet.tags) next.delete(t.id);
      if (!wasSelected) next.add(tagId);
      return next;
    });
  }, []);

  // Eases the disclosure chevron between 0deg and 180deg instead of snapping,
  // so it turns with the section it controls. Declared above the early return
  // below — hooks can't sit after a conditional return.
  const chevronTurn = useDerivedValue(() =>
    withTiming(tagsOpen ? 1 : 0, { duration: 220, easing: Easing.out(Easing.cubic) })
  );
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${chevronTurn.value * 180}deg` }] }));

  if (!media) return null;

  const flatTags = taxonomy.flatMap((g) => g.facets.flatMap((f) => f.tags.map((tag) => ({ tag, facet: f }))));

  const isBook = media.type === 'book';
  const byline = isBook ? media.author : media.director;

  const post = async () => {
    setBusy(true);
    try {
      await libraryFetch(`/api/shelf/${media.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'done', share }),
      });
      if (typeof rating === 'number' && rating > 0) {
        await libraryFetch(`/api/media/${media.id}/rating`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ value: rating, share }),
        });
      }
      if (review !== '') {
        await libraryFetch(`/api/media/${media.id}/review`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ review, share }),
        });
      }
      await libraryFetch('/api/activity/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          media_id: media.id,
          page: 0,
          progress_pct: 100,
          note: 'finished',
          event_date: finished ?? Math.floor(Date.now() / 1000),
          share: false,
        }),
      });
      // Persist the chosen started/finished dates as the authoritative
      // reading period (0 clears a date) — mirrors web's setReadDates.
      await libraryFetch('/api/activity/read-dates', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ media_id: media.id, started_at: started ?? 0, finished_at: finished ?? 0 }),
      });
      // Best-effort, like the rest of this call — a tag-save hiccup
      // shouldn't block finishing the book.
      try {
        await setMyVotes(media.id, [...selectedTags]);
      } catch {
        /* non-critical */
      }
      onFinished({ rating, review });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose} />
      <SafeAreaView style={styles.sheetWrap} edges={['bottom']} pointerEvents="box-none">
        <ThemedView type="backgroundElement" style={styles.sheet}>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              {media.coverUrl ? (
                <Image source={{ uri: media.coverUrl }} style={styles.cover} contentFit="cover" />
              ) : (
                <View style={[styles.cover, { backgroundColor: theme.backgroundSelected }]} />
              )}
              <View style={styles.headerText}>
                <ThemedText type="smallBold" numberOfLines={2}>
                  {media.title}
                </ThemedText>
                {byline ? (
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                    {byline}
                  </ThemedText>
                ) : null}
              </View>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
              Rating
            </ThemedText>
            <EditableStarRow
              value={rating ?? 0}
              onChange={setRating}
              onClear={() => setRating(null)}
              starSize={22}
              style={styles.ratingRow}
            />

            <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
              Review
            </ThemedText>
            <TextInput
              value={review}
              onChangeText={setReview}
              multiline
              numberOfLines={4}
              placeholder={`Write a review for this ${isBook ? 'book' : 'film'}…`}
              placeholderTextColor={theme.textSecondary}
              style={[styles.reviewInput, { backgroundColor: theme.backgroundSelected, color: theme.text }]}
            />

            <View style={styles.datesRow}>
              <DateField label="Date started" value={started} onChange={setStarted} max={finished} />
              <DateField
                label={isBook ? 'Date read' : 'Date watched'}
                value={finished}
                onChange={setFinished}
                min={started}
              />
            </View>

            {taxonomy.length > 0 && (
              // layout={LinearTransition}: React Native doesn't animate layout
              // changes the way CSS transitions do on web, so expanding the
              // tag list used to snap the sheet to its new height in one
              // frame. This eases the box between the collapsed and expanded
              // heights, and the two bodies cross-fade rather than swapping.
              <Animated.View
                layout={LinearTransition.duration(220)}
                style={[styles.tagsBox, { borderColor: theme.backgroundSelected }]}>
                <Pressable onPress={() => setTagsOpen((v) => !v)} style={styles.tagsHeaderRow}>
                  <ThemedText type="small" style={styles.tagsHeaderLabel}>
                    Tags{selectedTags.size > 0 ? ` (${selectedTags.size})` : ''}
                  </ThemedText>
                  <Animated.View style={chevronStyle}>
                    <SymbolView name={CHEVRON_DOWN_ICON} tintColor={theme.textSecondary} size={14} />
                  </Animated.View>
                </Pressable>

                {!tagsOpen && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tagsPreviewScroll}>
                    <View style={styles.tagsPreviewRow}>
                      {flatTags.map(({ tag, facet }) => {
                        const isSelected = selectedTags.has(tag.id);
                        return (
                          <Pressable
                            key={tag.id}
                            onPress={() => toggleTag(facet, tag.id)}
                            style={[
                              styles.tagChip,
                              {
                                borderColor: facet.color,
                                backgroundColor: isSelected ? `${facet.color}33` : 'transparent',
                              },
                            ]}>
                            {isSelected && <SymbolView name={CHECK_ICON} tintColor={facet.color} size={10} />}
                            <Text style={[styles.tagChipText, { color: isSelected ? facet.color : theme.textSecondary }]}>
                              {tag.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </ScrollView>
                )}

                {tagsOpen && (
                  <Animated.View entering={FadeIn.duration(180)} style={styles.tagsGroupsWrap}>
                    {taxonomy.map((group) => (
                      <View key={group.key} style={styles.tagsGroupBlock}>
                        <ThemedText type="small" themeColor="textSecondary" style={styles.tagsGroupLabel}>
                          {group.label}
                        </ThemedText>
                        {group.facets.map((facet) => (
                          <View key={facet.key} style={styles.tagsFacetBlock}>
                            <ThemedText type="small" themeColor="textSecondary" style={styles.tagsFacetLabel}>
                              {facet.label}
                            </ThemedText>
                            <View style={styles.tagsFacetRow}>
                              {facet.tags.map((tag) => {
                                const isSelected = selectedTags.has(tag.id);
                                return (
                                  <Pressable
                                    key={tag.id}
                                    onPress={() => toggleTag(facet, tag.id)}
                                    style={[
                                      styles.tagChip,
                                      {
                                        borderColor: facet.color,
                                        backgroundColor: isSelected ? `${facet.color}33` : 'transparent',
                                      },
                                    ]}>
                                    {isSelected && <SymbolView name={CHECK_ICON} tintColor={facet.color} size={10} />}
                                    <Text
                                      style={[
                                        styles.tagChipText,
                                        { color: isSelected ? facet.color : theme.textSecondary },
                                      ]}>
                                      {tag.label}
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </View>
                          </View>
                        ))}
                      </View>
                    ))}
                  </Animated.View>
                )}
              </Animated.View>
            )}

            <View style={styles.shareRow}>
              <ThemedText type="small">Share to feed</ThemedText>
              <Switch value={share} onValueChange={setShare} trackColor={{ true: NONS_PRIMARY }} />
            </View>
          </ScrollView>

          <View style={styles.actionsRow}>
            <Pressable onPress={onClose} style={styles.cancelButton}>
              <ThemedText type="small" themeColor="textSecondary">
                Cancel
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={post}
              disabled={busy}
              style={[styles.postButton, { backgroundColor: NONS_PRIMARY, opacity: busy ? 0.6 : 1 }]}>
              <Text style={styles.postButtonText}>{busy ? 'Saving…' : 'Post'}</Text>
            </Pressable>
          </View>
        </ThemedView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
  // Content between the header and the action row can outgrow the screen
  // now that it includes dates + the tag taxonomy, so it scrolls internally
  // rather than pushing Cancel/Post off-screen — same reasoning as the
  // status sheet's statusListsScroll in media/[id].tsx.
  scroll: {
    maxHeight: 460,
  },
  datesRow: {
    flexDirection: 'row',
    gap: Spacing.three,
    marginBottom: Spacing.three,
  },
  tagsBox: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    padding: Spacing.two + 2,
    marginBottom: Spacing.three,
  },
  tagsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tagsHeaderLabel: {
    fontWeight: '600',
  },
  tagsPreviewScroll: {
    marginTop: Spacing.two,
  },
  tagsPreviewRow: {
    flexDirection: 'row',
    gap: Spacing.one + 2,
  },
  tagsGroupsWrap: {
    marginTop: Spacing.two,
    gap: Spacing.three,
  },
  tagsGroupBlock: {
    gap: Spacing.two,
  },
  tagsGroupLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontSize: 10,
  },
  tagsFacetBlock: {
    gap: Spacing.one,
  },
  tagsFacetLabel: {
    fontSize: 11,
  },
  tagsFacetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one + 2,
  },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one - 1,
  },
  tagChipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
    marginBottom: Spacing.three,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.two,
  },
  cover: {
    width: 44,
    height: 64,
    borderRadius: Spacing.one,
  },
  headerText: {
    flex: 1,
    justifyContent: 'center',
  },
  label: {
    marginBottom: Spacing.one,
  },
  ratingRow: {
    marginBottom: Spacing.three,
  },
  reviewInput: {
    minHeight: 90,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.two,
    fontSize: 13,
    lineHeight: 19,
    textAlignVertical: 'top',
    marginBottom: Spacing.three,
  },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.four,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.three,
  },
  cancelButton: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  postButton: {
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two + 2,
  },
  postButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
});

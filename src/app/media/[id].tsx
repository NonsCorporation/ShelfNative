import { Image } from 'expo-image';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image as RNImage,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import AwardsSection from '@/components/awards-section';
import CastCrewSection from '@/components/cast-crew-section';
import FinishSheet from '@/components/finish-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useCollections } from '@/contexts/collection-context';
import { useLists } from '@/contexts/list-context';
import { useTheme } from '@/hooks/use-theme';
import { relativeTime } from '@/lib/activity';
import { libraryFetch } from '@/lib/api';
import { creatorLine, MediaType, NONS_PRIMARY, shelfOptionLabel, ShelfStatus, STATUS_COLOR, TYPE_SYMBOL } from '@/lib/media';
import { colorFor, CommunityReview, getFriendIds, getReviews, ReviewSort, ReviewsPage } from '@/lib/reviews';
import { collectionService } from '@/services/collectionService';
import { listService } from '@/services/listService';

const BACK_ICON = { ios: 'chevron.left' as const, android: 'arrow_back' as const, web: 'arrow_back' as const };
const CHEVRON_DOWN_ICON = { ios: 'chevron.down' as const, android: 'expand_more' as const, web: 'expand_more' as const };
const CHEVRON_LEFT_ICON = { ios: 'chevron.left' as const, android: 'chevron_left' as const, web: 'chevron_left' as const };
const CHEVRON_RIGHT_ICON = { ios: 'chevron.right' as const, android: 'chevron_right' as const, web: 'chevron_right' as const };
const ADD_ICON = { ios: 'plus' as const, android: 'add' as const, web: 'add' as const };
const CHECK_ICON = { ios: 'checkmark' as const, android: 'check' as const, web: 'check' as const };
const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };
const LAYERS_ICON = { ios: 'square.stack.3d.up' as const, android: 'layers' as const, web: 'layers' as const };
// Matches nons-library's ShelfStatusBar "update progress" button (IoTrendingUpOutline).
const PROGRESS_ICON = { ios: 'chart.line.uptrend.xyaxis' as const, android: 'trending_up' as const, web: 'trending_up' as const };
// Matches nons-library's private-note section (FiClipboard title icon, IoLockClosedOutline "only visible to you" hint).
const NOTE_ICON = { ios: 'note.text' as const, android: 'description' as const, web: 'description' as const };
const LOCK_ICON = { ios: 'lock' as const, android: 'lock' as const, web: 'lock' as const };

const REVIEW_SORTS: { key: ReviewSort; label: string }[] = [
  { key: 'newest', label: 'Newest' },
  { key: 'oldest', label: 'Oldest' },
  { key: 'high', label: 'High ★' },
  { key: 'low', label: 'Low ★' },
];
const REVIEWS_PER_PAGE = 10;
const EMPTY_REVIEWS_PAGE: ReviewsPage = { items: [], total: 0, average: 0, count: 0 };

// A genre array element as either a plain string or a {name}/{label}-shaped
// object — normalizes to display text, trimmed.
function genreLabel(g: string | { name?: string; label?: string }): string {
  return (typeof g === 'string' ? g : (g?.name ?? g?.label ?? '')).trim();
}

// How full star `i` (0-indexed) should read for a 0-10 rating value, at
// half-star steps — same math as lib/activity.ts's starStates(), just
// expressed as a 0/0.5/1 fill fraction instead of a named state.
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
// applies reliably on every platform.
function StarCell({ fraction, size, theme }: { fraction: number; size: number; theme: ReturnType<typeof useTheme> }) {
  return (
    <View style={{ width: size, height: size }}>
      <Text style={[styles.starGlyph, { width: size, fontSize: size, lineHeight: size, color: theme.textSecondary }]}>★</Text>
      {fraction > 0 && (
        // The clip window's width is fixed pixels, not a percentage — a
        // percentage width here would resize (and re-center) the Text inside
        // it rather than crop a fixed glyph, so a "half" star could render as
        // a complete star squeezed into the left half instead of being cut
        // at the true midpoint. Giving the inner Text the *same* explicit
        // `width: size` as the base layer keeps both glyphs laid out
        // identically; only how much of that fixed glyph the window reveals
        // changes with `fraction`.
        <View style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: size * fraction, overflow: 'hidden' }}>
          <Text style={[styles.starGlyph, { width: size, fontSize: size, lineHeight: size, color: NONS_PRIMARY }]}>★</Text>
        </View>
      )}
    </View>
  );
}

// Read-only five-star row at half-star steps from a 0-10 value — shared by
// the Friends and Community sections below. Mirrors ActivityCard's local
// StarRow (src/components/activity-card.tsx), which renders the same feed
// rating value; kept as its own copy here since that one isn't exported.
function StarRow({ value, size = 13, theme }: { value: number; size?: number; theme: ReturnType<typeof useTheme> }) {
  return (
    <View style={styles.starRow}>
      {[0, 1, 2, 3, 4].map((i) => (
        <StarCell key={i} fraction={starFraction(value, i)} size={size} theme={theme} />
      ))}
    </View>
  );
}

// Avatar with a colored-initial fallback when the reviewer has no avatar_url
// — mirrors nons-library's BoringAvatar fallback (MediaOne.tsx FriendRatingRow
// / Community list), minus the generative pattern (a solid initial reads fine
// at this size and avoids pulling in a whole avatar-generation dependency).
function ReviewerAvatar({ url, seed, name }: { url?: string; seed: string; name: string }) {
  if (url) {
    return <Image source={{ uri: url }} style={styles.reviewerAvatar} contentFit="cover" />;
  }
  return (
    <View style={[styles.reviewerAvatar, styles.reviewerAvatarFallback, { backgroundColor: colorFor(seed) }]}>
      <Text style={styles.reviewerAvatarInitial}>{(name[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
}

// Prev/next pager for the Community section's review list — mirrors
// nons-library's rotated-square page chip, simplified to a plain numeral
// (the skeuomorphic rotation is a web-only flourish, not core to the UI).
function Pager({
  page,
  totalPages,
  onChange,
  theme,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <View style={styles.pagerRow}>
      <Pressable onPress={() => onChange(page - 1)} disabled={page === 0} hitSlop={8} style={{ opacity: page === 0 ? 0.4 : 1 }}>
        <SymbolView name={CHEVRON_LEFT_ICON} tintColor={theme.textSecondary} size={16} />
      </Pressable>
      <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
        Page {page + 1} of {totalPages}
      </Text>
      <Pressable
        onPress={() => onChange(page + 1)}
        disabled={page >= totalPages - 1}
        hitSlop={8}
        style={{ opacity: page >= totalPages - 1 ? 0.4 : 1 }}>
        <SymbolView name={CHEVRON_RIGHT_ICON} tintColor={theme.textSecondary} size={16} />
      </Pressable>
    </View>
  );
}

// Editable five-star row at half-star steps — mirrors nons-library's
// StarsSelector.tsx (each star split into a left/right tap zone for
// half/full increments), built on the same StarCell glyph-overlay as the
// read-only row above rather than expo-symbols icons.
function EditableStarRow({
  value,
  onChange,
  onClear,
  theme,
}: {
  value: number;
  onChange: (value: number) => void;
  onClear?: () => void;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <View style={styles.editableRatingRow}>
      <View style={styles.editableStarsGroup}>
        {[0, 1, 2, 3, 4].map((i) => (
          <View key={i} style={styles.editableStarCell}>
            <StarCell fraction={starFraction(value, i)} size={26} theme={theme} />
            <View style={styles.editableStarHitOverlay}>
              <Pressable style={styles.editableStarHitHalf} onPress={() => onChange(i * 2 + 1)} hitSlop={4} />
              <Pressable style={styles.editableStarHitHalf} onPress={() => onChange(i * 2 + 2)} hitSlop={4} />
            </View>
          </View>
        ))}
      </View>
      {onClear && value > 0 && (
        <Pressable onPress={onClear} hitSlop={8} style={styles.editableStarClear}>
          <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={16} />
        </Pressable>
      )}
    </View>
  );
}

const STATUS_ORDER: ShelfStatus[] = ['wishlist', 'active', 'done', 'dnf'];

// Mirrors nons-library's MediaOne.tsx mobile compact header, which sizes its
// cover at Tailwind's w-24 (96px) rather than filling the screen width.
const COVER_WIDTH = 96;

// Mirrors nons-library-server's Edition JSON (media_model.Edition), same
// fields librarianService.ts's Edition type carries — only the read-only
// display fields the carousel below actually renders.
interface Edition {
  id: number;
  uuid?: string;
  language?: string;
  title?: string;
  isbn13?: string;
  isbn10?: string;
  publisher?: string;
  published_year?: number;
  pages?: number;
  cover_url?: string;
}
interface EditionsResponse {
  editions?: Edition[];
  total?: number;
}

// Series episodes from GET /api/media/:id/episodes (grouped by season) —
// mirrors nons-library-server's media_model.Episode / MediaOne.tsx's Episode.
interface Episode {
  id: number;
  season: number;
  number: number;
  title?: string;
  overview?: string;
  air_date?: string;
  runtime_min?: number;
  still_url?: string;
}
interface EpisodesResponse {
  seasons: { season: number; episodes: Episode[] }[];
  watched: Record<string, number>;
  watched_count: number;
  total: number;
}

// Full nons-library-server Media shape (media_model.Media) — only the fields
// this "main details" pass actually renders are used, the rest just pass
// through untyped-but-present in the fetched JSON.
interface MediaDetail {
  id: number;
  type: MediaType;
  title: string;
  author?: string;
  director?: string;
  // Denormalized primary-maker pointer (nons-library-server's
  // media_model.Media.MakerUUID) — set when a librarian has linked this
  // book's author / film's director to a person record, letting the byline
  // link to /p/<uuid> without a separate lookup.
  maker_uuid?: string;
  year?: number;
  // The server has sent this as a comma-joined string, an array of plain
  // strings, or an array of {name}/{label}-shaped genre objects depending on
  // endpoint/version — normalized below (see genreLabel) rather than
  // trusting any one shape outright.
  genres?: string | (string | { name?: string; label?: string })[];
  cover_url?: string;
  description?: string;
  pages?: number;
  duration_min?: number;
}

// Mirrors nons-library's MediaOne.tsx "at a glance" section (cover, title,
// byline, genre chips, synopsis, editions carousel) plus ShelfStatusBar.tsx
// (status + collection management) and the inline Friends/Community rating
// blocks. "Comments" are represented by the free-text review attached to each
// rating row (nons-library has no separate media-scoped comment thread —
// CommentThread.tsx there is feed-post-scoped only), not a standalone thread.
export default function MediaDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { user } = useAuth();
  const [media, setMedia] = useState<MediaDetail | null>(null);
  const [shelfStatus, setShelfStatus] = useState<ShelfStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The actual cover's own proportions (most aren't a clean 2:3), fetched via
  // getSize before render so the box is right from the start instead of
  // jumping once the image loads. Falls back to 2:3 until then / on error.
  const [coverRatio, setCoverRatio] = useState(2 / 3);

  const [sheetOpen, setSheetOpen] = useState(false);
  // Rating/review "ending" sheet — mirrors nons-library's FinishModal,
  // opened in place of an immediate status change when the user picks
  // "Already read"/"Already watched" (see changeStatus below).
  const [finishSheetOpen, setFinishSheetOpen] = useState(false);
  const { collections, createCollection: createCollectionCtx } = useCollections();
  const [itemCollectionIds, setItemCollectionIds] = useState<number[]>([]);
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const { lists, createList: createListCtx } = useLists();
  const [itemListIds, setItemListIds] = useState<number[]>([]);
  const [creatingList, setCreatingList] = useState(false);
  const [newListTitle, setNewListTitle] = useState('');
  // Enriches the "Reading"/"Watching" label with the latest progress, same as
  // ShelfStatusBar — only fetched once the item is actually active.
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [latestPage, setLatestPage] = useState(0);

  // "Update progress" modal — mirrors nons-library's ProgressModal.tsx (page
  // input for books, an episode watched-grid for series).
  const [progressModalOpen, setProgressModalOpen] = useState(false);
  const [pageInput, setPageInput] = useState('');
  const [savingProgress, setSavingProgress] = useState(false);
  const [episodesData, setEpisodesData] = useState<EpisodesResponse | null>(null);
  const [episodesLoading, setEpisodesLoading] = useState(false);
  // The persistent Episodes section below (not the progress modal) — mirrors
  // nons-library's MediaOne.tsx episodesOpen, collapsed by default so it
  // doesn't push ratings/reviews off-screen on first load.
  const [episodesOpen, setEpisodesOpen] = useState(false);
  // Which season's episode rows are actually mounted — an accordion (one at
  // a time) rather than expanding every season at once, so a long-running
  // series with many seasons/episodes doesn't render hundreds of rows the
  // moment the section opens. Defaults to the season with the first
  // unwatched episode once data loads, so there's usually nothing extra to tap.
  const [openSeason, setOpenSeason] = useState<number | null>(null);

  // Editions (books) — mirrors nons-library's MediaOne.tsx editions carousel,
  // loaded a page at a time.
  const [editions, setEditions] = useState<Edition[]>([]);
  const [editionsTotal, setEditionsTotal] = useState(0);
  const [editionsLoading, setEditionsLoading] = useState(false);
  const [editionsLoadingMore, setEditionsLoadingMore] = useState(false);
  const editionsPageRef = useRef(0);
  const EDITIONS_PER_PAGE = 10;
  // The edition the user has picked as "the one they're reading" — mirrors
  // nons-library's editionId/chooseEdition. Drives the displayed cover/
  // title/page-count, and (when the item is on the shelf) is persisted via
  // PUT /api/shelf/:id/edition so it's remembered next visit.
  const [selectedEditionId, setSelectedEditionId] = useState<number | null>(null);

  // Friends' ratings/reviews for this media item — loads once per page visit.
  const [friendReviews, setFriendReviews] = useState<CommunityReview[]>([]);
  const [friendsLoaded, setFriendsLoaded] = useState(false);

  // Community ratings & reviews — server-computed (aggregate score + a
  // sorted, paginated review list), refetched on sort/filter/page change.
  const [commSort, setCommSort] = useState<ReviewSort>('newest');
  const [commWithReview, setCommWithReview] = useState(false);
  const [commPage, setCommPage] = useState(0);
  const [reviewsPage, setReviewsPage] = useState<ReviewsPage>(EMPTY_REVIEWS_PAGE);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  // "Your review" — mirrors nons-library's MediaOne.tsx userRating/userReview,
  // backed by GET/PUT/DELETE /api/media/:id/rating (own/own_review fields) and
  // PUT /api/media/:id/review. Rating saves immediately on tap; the review
  // text is a separate explicit "Save" (matches web — see saveReview there).
  const [userRating, setUserRating] = useState<number | null>(null);
  const [userReview, setUserReview] = useState('');
  const [reviewDraft, setReviewDraft] = useState('');
  const [editingReview, setEditingReview] = useState(false);
  const [reviewSaving, setReviewSaving] = useState(false);

  // Private note — mirrors nons-library's userNote/editingNote, backed by
  // PUT /api/shelf/:id/note. Only shown once the item is on the shelf (same
  // `status !== null` gate as web), since the note lives on the shelf entry.
  const [userNote, setUserNote] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [editingNote, setEditingNote] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);

  // The selected edition overrides the work's own cover/title/page-count —
  // mirrors nons-library's selectedEdition/coverUrl/displayTitle/totalPages.
  // Computed up here (not just before render) so the cover-size effect and
  // the progress calculations below can react to it too.
  const selectedEdition = editions.find((e) => e.id === selectedEditionId) ?? null;
  const coverUrl = selectedEdition?.cover_url || media?.cover_url;
  const displayTitle = selectedEdition?.title || media?.title;
  const totalPages = selectedEdition?.pages || media?.pages;

  const load = useCallback(async () => {
    try {
      const [mediaRes, shelfRes] = await Promise.all([libraryFetch(`/api/media/${id}`), libraryFetch('/api/shelf')]);
      if (!mediaRes.ok) throw new Error(`request failed (${mediaRes.status})`);
      const mediaData = await mediaRes.json();
      setMedia(mediaData);

      if (shelfRes.ok) {
        const shelfData = await shelfRes.json();
        const entry = (shelfData.items ?? []).find((i: { media_id: number }) => i.media_id === mediaData.id);
        setShelfStatus(entry?.status ?? null);
        setUserNote(entry?.note ?? '');
        setSelectedEditionId(entry?.edition_id ?? null);
      }
      setError(null);
    } catch {
      setError("Couldn't load this item");
    }
  }, [id]);

  useEffect(() => {
    // Wrapped in an IIFE, not called directly: react-hooks/set-state-in-effect
    // flags a setState-triggering call made straight from the effect body.
    (async () => {
      await load();
    })();
  }, [load]);

  useEffect(() => {
    if (!coverUrl) return;
    let cancelled = false;
    RNImage.getSize(
      coverUrl,
      (width, height) => {
        if (!cancelled && width > 0 && height > 0) setCoverRatio(width / height);
      },
      () => {} // keep the 2:3 fallback if the size lookup fails
    );
    return () => {
      cancelled = true;
    };
  }, [coverUrl]);

  // First page of editions, book-only — mirrors nons-library's MediaOne.tsx
  // (":259-274" in that file), which always refetches page 0 fresh on load
  // rather than trusting a stale SSR snapshot.
  useEffect(() => {
    if (!media || media.type !== 'book') return;
    let cancelled = false;
    (async () => {
      setEditionsLoading(true);
      try {
        const res = await libraryFetch(`/api/media/${media.id}/editions?page=0&limit=${EDITIONS_PER_PAGE}`);
        if (cancelled) return;
        if (res.ok) {
          const data: EditionsResponse = await res.json();
          const eds = data.editions ?? [];
          setEditions(eds);
          setEditionsTotal(data.total ?? eds.length);
          editionsPageRef.current = 0;
        }
      } finally {
        if (!cancelled) setEditionsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [media]);

  // Append the next page of editions to the carousel.
  const loadMoreEditions = useCallback(async () => {
    if (!media || editionsLoadingMore) return;
    const page = editionsPageRef.current + 1;
    setEditionsLoadingMore(true);
    try {
      const res = await libraryFetch(`/api/media/${media.id}/editions?page=${page}&limit=${EDITIONS_PER_PAGE}`);
      if (res.ok) {
        const data: EditionsResponse = await res.json();
        editionsPageRef.current = page;
        setEditions((prev) => {
          const seen = new Set(prev.map((e) => e.id));
          return [...prev, ...(data.editions ?? []).filter((e) => !seen.has(e.id))];
        });
        setEditionsTotal(data.total ?? editionsTotal);
      }
    } finally {
      setEditionsLoadingMore(false);
    }
  }, [media, editionsLoadingMore, editionsTotal]);

  // Select an edition as "the one I'm reading" — mirrors nons-library's
  // chooseEdition: re-tapping the selected one clears it, and the choice is
  // only persisted server-side once the item is actually on the shelf (an
  // edition_id has nowhere to live otherwise).
  const chooseEdition = useCallback(
    async (edition: Edition) => {
      if (!media) return;
      const nextId = selectedEditionId === edition.id ? null : edition.id;
      setSelectedEditionId(nextId);
      if (shelfStatus !== null) {
        try {
          await libraryFetch(`/api/shelf/${media.id}/edition`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ edition_id: nextId ?? 0 }),
          });
        } catch {
          // best-effort — a refresh will show the true saved value
        }
      }
    },
    [media, selectedEditionId, shelfStatus]
  );

  // The viewer's own rating/review — mirrors nons-library's getItem/getSignals
  // (libraryService.ts), which read both off GET /api/media/:id/rating's
  // `own`/`own_review` fields.
  useEffect(() => {
    if (!media || !user) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await libraryFetch(`/api/media/${media.id}/rating`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        setUserRating(typeof data.own === 'number' && data.own > 0 ? data.own : null);
        setUserReview(data.own_review ?? '');
      } catch {
        // no rating yet — leave the section blank/editable
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [media, user]);

  // Saves immediately on tap, same as StarsSelector's onChange on web —
  // there's no separate "save rating" step, only the review text below has one.
  const setMyRating = useCallback(
    async (value: number) => {
      if (!media) return;
      setUserRating(value);
      try {
        await libraryFetch(`/api/media/${media.id}/rating`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ value, share: true }),
        });
      } catch {
        // best-effort — a refresh will show the true saved value
      }
    },
    [media]
  );

  const clearMyRating = useCallback(async () => {
    if (!media) return;
    setUserRating(null);
    try {
      await libraryFetch(`/api/media/${media.id}/rating`, { method: 'DELETE' });
    } catch {
      // best-effort
    }
  }, [media]);

  const saveReview = useCallback(async () => {
    if (!media) return;
    setReviewSaving(true);
    try {
      await libraryFetch(`/api/media/${media.id}/review`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ review: reviewDraft, share: true }),
      });
      setUserReview(reviewDraft);
      setEditingReview(false);
    } finally {
      setReviewSaving(false);
    }
  }, [media, reviewDraft]);

  const saveNote = useCallback(async () => {
    if (!media) return;
    setNoteSaving(true);
    try {
      await libraryFetch(`/api/shelf/${media.id}/note`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: noteDraft }),
      });
      setUserNote(noteDraft);
      setEditingNote(false);
    } finally {
      setNoteSaving(false);
    }
  }, [media, noteDraft]);

  // Friends' ratings — resolves the viewer's friend ids once, then fetches
  // every review from that set in one page (mirrors nons-library's
  // MediaOne.tsx, ":306-317", which does the same two-step fetch).
  useEffect(() => {
    if (!media || !user) return;
    let cancelled = false;
    (async () => {
      setFriendsLoaded(false);
      const myId = parseInt(user.id, 10);
      const friendIds = await getFriendIds(myId);
      if (cancelled) return;
      const page = await getReviews(media.id, { userIds: friendIds, perPage: friendIds.length + 1 });
      if (cancelled) return;
      setFriendReviews(page.items);
      setFriendsLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [media, user]);

  // Community ratings — refetches on sort/filter/page change, same query
  // shape as nons-library's MediaOne.tsx Community section.
  useEffect(() => {
    if (!media) return;
    let cancelled = false;
    (async () => {
      setReviewsLoading(true);
      const page = await getReviews(media.id, {
        sort: commSort,
        withReview: commWithReview,
        page: commPage,
        perPage: REVIEWS_PER_PAGE,
      });
      if (cancelled) return;
      setReviewsPage(page);
      setReviewsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [media, commSort, commWithReview, commPage]);

  // Which of the user's collections/lists (from CollectionProvider/
  // ListProvider — see contexts/collection-context.tsx, list-context.tsx)
  // already contain this item — fetched once the item itself is known, not
  // lazily on sheet-open like the web popover (simpler, and this screen has
  // no other reason to avoid the call).
  useEffect(() => {
    if (!media) return;
    let cancelled = false;
    (async () => {
      const [colIds, listIds] = await Promise.all([
        collectionService.getItemCollections(media.id),
        listService.getItemLists(media.id),
      ]);
      if (cancelled) return;
      setItemCollectionIds(colIds);
      setItemListIds(listIds);
    })();
    return () => {
      cancelled = true;
    };
  }, [media]);

  // Same page-count / episode-count enrichment as the library list's progress
  // bar, just condensed into the status label instead of a bar + percentage.
  useEffect(() => {
    // Not calling setProgressLabel(null) here to reset it when status moves
    // away from "active": that'd be a direct setState in the effect body.
    // Instead the display below only reads progressLabel while active, so a
    // stale value from a previous "active" spell never leaks through.
    if (!media || shelfStatus !== 'active') return;
    let cancelled = false;
    (async () => {
      try {
        if (media.type === 'book') {
          const res = await libraryFetch(`/api/activity/progress?media_id=${media.id}`);
          if (!res.ok || cancelled) return;
          const data = await res.json();
          const page = data.items?.[0]?.page ?? 0;
          if (!page || cancelled) return;
          setLatestPage(page);
          const total = totalPages ?? 0;
          setProgressLabel(total > 0 ? `page ${page}/${total}` : `page ${page}`);
        } else if (media.type === 'series') {
          const res = await libraryFetch(`/api/media/${media.id}/episodes`);
          if (!res.ok || cancelled) return;
          const data = await res.json();
          const watched = data.watched_count ?? 0;
          if (!watched || cancelled) return;
          const total = data.total ?? 0;
          setProgressLabel(total > 0 ? `ep ${watched}/${total}` : `ep ${watched}`);
        }
      } catch {
        // no progress logged yet — leave the label plain
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [media, shelfStatus, totalPages]);

  const changeStatus = useCallback(
    async (status: ShelfStatus) => {
      if (!media) return;
      setShelfStatus(status);
      setSheetOpen(false);
      try {
        await libraryFetch(`/api/shelf/${media.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        });
      } catch {
        // best-effort — a refresh of this screen will show the true state
      }
    },
    [media]
  );

  const toggleCollection = useCallback(
    async (collectionId: number) => {
      if (!media) return;
      const next = itemCollectionIds.includes(collectionId)
        ? itemCollectionIds.filter((cid) => cid !== collectionId)
        : [...itemCollectionIds, collectionId];
      setItemCollectionIds(next);
      try {
        await collectionService.setItemCollections(media.id, next);
      } catch {
        // best-effort
      }
    },
    [media, itemCollectionIds]
  );

  const createCollection = useCallback(async () => {
    const name = newCollectionName.trim();
    if (!name || !media) return;
    try {
      const collection = await createCollectionCtx(name);
      setNewCollectionName('');
      setCreatingCollection(false);

      const next = [...itemCollectionIds, collection.id];
      setItemCollectionIds(next);
      await collectionService.setItemCollections(media.id, next);
    } catch {
      // best-effort
    }
  }, [newCollectionName, media, itemCollectionIds, createCollectionCtx]);

  const toggleList = useCallback(
    async (listId: number) => {
      if (!media) return;
      const inList = itemListIds.includes(listId);
      setItemListIds((prev) => (inList ? prev.filter((lid) => lid !== listId) : [...prev, listId]));
      try {
        if (inList) await listService.removeListItem(listId, media.id);
        else await listService.addListItem(listId, media.id);
      } catch {
        // best-effort
      }
    },
    [media, itemListIds]
  );

  const createList = useCallback(async () => {
    const title = newListTitle.trim();
    if (!title || !media) return;
    try {
      const list = await createListCtx(title);
      setNewListTitle('');
      setCreatingList(false);

      setItemListIds((prev) => [...prev, list.id]);
      await listService.addListItem(list.id, media.id);
    } catch {
      // best-effort
    }
  }, [newListTitle, media, createListCtx]);

  const openProgressModal = useCallback(async () => {
    if (!media) return;
    setProgressModalOpen(true);
    if (media.type === 'book') {
      setPageInput(latestPage > 0 ? String(latestPage) : '');
    } else if (media.type === 'series' && !episodesData) {
      // The Episodes section below now loads this on page mount — this lazy
      // fetch only fires as a fallback if that hasn't resolved yet.
      setEpisodesLoading(true);
      try {
        const res = await libraryFetch(`/api/media/${media.id}/episodes`);
        if (res.ok) setEpisodesData(await res.json());
      } finally {
        setEpisodesLoading(false);
      }
    }
  }, [media, latestPage, episodesData]);

  // Episodes (series) — mirrors nons-library's MediaOne.tsx episode fetch,
  // loaded once per page visit regardless of whether the progress modal is
  // ever opened (that modal now reuses this same data if already loaded).
  useEffect(() => {
    if (!media || media.type !== 'series') return;
    let cancelled = false;
    (async () => {
      setEpisodesLoading(true);
      try {
        const res = await libraryFetch(`/api/media/${media.id}/episodes`);
        if (!cancelled && res.ok) setEpisodesData(await res.json());
      } finally {
        if (!cancelled) setEpisodesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [media]);

  // Pick a sensible default open season once episodes load: the first one
  // with something left unwatched, or the last season if it's all watched.
  // Guarded by a ref, not just `openSeason !== null` — collapsing a season
  // also sets openSeason back to null, and a state-only guard would treat
  // that as "nothing chosen yet" and keep re-opening a default on every
  // re-render (e.g. one triggered by scrolling) after the user closed it.
  const autoSelectedSeasonRef = useRef(false);
  useEffect(() => {
    if (!episodesData || autoSelectedSeasonRef.current) return;
    autoSelectedSeasonRef.current = true;
    // Wrapped in an IIFE, not called directly: react-hooks/set-state-in-effect
    // flags a setState-triggering call made straight from the effect body.
    (() => {
      const upNext = episodesData.seasons.find((s) => s.episodes.some((ep) => !episodesData.watched[ep.id]));
      setOpenSeason((upNext ?? episodesData.seasons[episodesData.seasons.length - 1])?.season ?? null);
    })();
  }, [episodesData]);

  const savePage = useCallback(async () => {
    if (!media) return;
    const page = parseInt(pageInput, 10);
    if (!Number.isFinite(page) || page <= 0) return;
    setSavingProgress(true);
    try {
      const total = totalPages ?? 0;
      const pct = total > 0 ? Math.min(100, Math.round((page / total) * 100)) : 0;
      await libraryFetch('/api/activity/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ media_id: media.id, page, progress_pct: pct }),
      });
      setLatestPage(page);
      setProgressLabel(total > 0 ? `page ${page}/${total}` : `page ${page}`);
      setProgressModalOpen(false);
    } catch {
      // best-effort — reopening the modal will show the true saved value
    } finally {
      setSavingProgress(false);
    }
  }, [media, pageInput, totalPages]);

  const toggleEpisode = useCallback(
    async (episodeId: number, watched: boolean) => {
      if (!episodesData) return;
      const nextWatched = { ...episodesData.watched };
      if (watched) nextWatched[episodeId] = Math.floor(Date.now() / 1000);
      else delete nextWatched[episodeId];
      const nextCount = Object.keys(nextWatched).length;
      setEpisodesData({ ...episodesData, watched: nextWatched, watched_count: nextCount });
      setProgressLabel(episodesData.total > 0 ? `ep ${nextCount}/${episodesData.total}` : `ep ${nextCount}`);
      try {
        await libraryFetch(`/api/episodes/${episodeId}/watch`, { method: watched ? 'PUT' : 'DELETE' });
      } catch {
        // best-effort
      }
    },
    [episodesData]
  );

  const genres = !media?.genres
    ? []
    : Array.isArray(media.genres)
      ? media.genres.map(genreLabel).filter(Boolean)
      : media.genres
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean);

  const hasMoreEditions = editions.length < editionsTotal;
  const totalCommPages = Math.max(1, Math.ceil(reviewsPage.total / REVIEWS_PER_PAGE));

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Pressable onPress={() => router.back()} style={styles.backButton} hitSlop={12}>
          <SymbolView name={BACK_ICON} tintColor={theme.text} size={20} />
        </Pressable>

        {!media ? (
          <View style={styles.centered}>
            <ThemedText themeColor="textSecondary">{error ?? 'Loading…'}</ThemedText>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.scrollContent}>
            {/* Mirrors nons-library's MediaOne.tsx compact header: a small
                cover to the left, title/byline/status stacked to its right,
                rather than a large cover stacked above everything. */}
            <View style={styles.headerRow}>
              <View style={[styles.coverWrap, { width: COVER_WIDTH, aspectRatio: coverRatio }]}>
                <Image
                  source={coverUrl ? { uri: coverUrl } : undefined}
                  style={[styles.cover, { backgroundColor: theme.backgroundSelected }]}
                  contentFit="cover"
                />
                <View style={styles.typeBadge}>
                  <SymbolView name={TYPE_SYMBOL[media.type]} tintColor="#ffffff" size={11} />
                </View>
              </View>

              <View style={styles.headerDetails}>
                <View style={styles.metaRow}>
                  {media.year ? <Text style={[styles.metaText, { color: theme.textSecondary }]}>{media.year}</Text> : null}
                  {media.type === 'movie' && media.duration_min ? (
                    <Text style={[styles.metaText, { color: theme.textSecondary }]}>{media.duration_min} min</Text>
                  ) : null}
                  {media.type === 'book' && totalPages ? (
                    <Text style={[styles.metaText, { color: theme.textSecondary }]}>{totalPages} pages</Text>
                  ) : null}
                </View>

                <ThemedText type="title" style={styles.title}>
                  {displayTitle}
                </ThemedText>
                {creatorLine(media) &&
                  (media.maker_uuid ? (
                    <Link href={{ pathname: '/p/[uuid]', params: { uuid: media.maker_uuid } }} asChild>
                      <Pressable>
                        <ThemedText themeColor="textSecondary" style={[styles.byline, styles.bylineLink]}>
                          {media.type === 'book' ? 'Written by ' : 'Directed by '}
                          {media.type === 'book' ? media.author : media.director}
                        </ThemedText>
                      </Pressable>
                    </Link>
                  ) : (
                    <ThemedText themeColor="textSecondary" style={styles.byline}>
                      {media.type === 'book' ? 'Written by ' : 'Directed by '}
                      {media.type === 'book' ? media.author : media.director}
                    </ThemedText>
                  ))}

                {/* Status + collections — mirrors nons-library's ShelfStatusBar,
                    with the update-progress icon folded into the same pill
                    (rather than a separate floating button) so it can't drift
                    out of alignment with it. */}
                <Pressable
                  onPress={() => setSheetOpen(true)}
                  style={[
                    styles.shelfButton,
                    { borderColor: shelfStatus ? STATUS_COLOR[shelfStatus] : theme.backgroundElement },
                  ]}>
                  {!shelfStatus && <SymbolView name={ADD_ICON} tintColor={theme.textSecondary} size={15} />}
                  <Text
                    numberOfLines={1}
                    style={[styles.shelfButtonText, { color: shelfStatus ? STATUS_COLOR[shelfStatus] : theme.textSecondary }]}>
                    {shelfStatus
                      ? shelfOptionLabel(shelfStatus, media.type === 'book') +
                        (shelfStatus === 'active' && progressLabel ? ` (${progressLabel})` : '')
                      : 'Add to shelf'}
                  </Text>

                  {/* Nested Pressable — only while actively reading/watching, same
                      condition as ShelfStatusBar's onEditProgress. RN's touch
                      responder system routes the tap to this inner one, not the
                      outer "open status sheet" Pressable, without needing
                      stopPropagation. */}
                  {shelfStatus === 'active' && (
                    <Pressable onPress={openProgressModal} hitSlop={8} style={styles.progressInlineButton}>
                      <SymbolView name={PROGRESS_ICON} tintColor={STATUS_COLOR[shelfStatus]} size={19} />
                    </Pressable>
                  )}

                  <SymbolView
                    name={CHEVRON_DOWN_ICON}
                    tintColor={shelfStatus ? STATUS_COLOR[shelfStatus] : theme.textSecondary}
                    size={15}
                  />
                </Pressable>
              </View>
            </View>

            {media.description && (
              <View style={styles.section}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                  Synopsis
                </ThemedText>
                <ThemedText style={styles.description}>{media.description}</ThemedText>
              </View>
            )}

            {/* Mirrors nons-library's MediaOne.tsx section order: Synopsis,
                then Genre, then Awards. */}
            {genres.length > 0 && (
              <View style={styles.section}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                  Genre
                </ThemedText>
                <View style={styles.genreRow}>
                  {genres.map((genre) => (
                    <View key={genre} style={[styles.genreChip, { backgroundColor: theme.backgroundElement }]}>
                      <Text style={[styles.genreChipText, { color: theme.textSecondary }]}>{genre}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Mirrors nons-library's MediaOne.tsx AwardsSection placement:
                right after Synopsis, before the editions/cast/episodes
                sections below. */}
            <AwardsSection subject="media" subjectId={String(media.id)} />

            {/* Cast & crew — mirrors nons-library's MediaOne.tsx Cast/Writers/
                Translators chip rows. */}
            <CastCrewSection mediaId={String(media.id)} />

            {/* Editions (Goodreads-style carousel), book-only — mirrors
                nons-library's MediaOne.tsx editions section. Tapping an
                edition selects it as "the one I'm reading" (chooseEdition):
                the cover/title/page-count above switch to that printing, and
                — once the book is on the shelf — the choice is persisted via
                PUT /api/shelf/:id/edition. Re-tapping the selected one clears
                it. No ISBN-search box here, unlike web (out of scope). */}
            {media.type === 'book' && (editionsLoading || editions.length > 0) && (
              <View style={[styles.section, styles.fullBleedSection]}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={[styles.sectionLabel, styles.fullBleedLabel]}>
                  Editions{editionsTotal ? ` (${editionsTotal})` : ''}
                </ThemedText>
                {editionsLoading ? (
                  <ThemedText themeColor="textSecondary" style={styles.fullBleedLabel}>
                    Loading…
                  </ThemedText>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.editionsRow}>
                    {editions.map((e) => {
                      const isSelected = selectedEditionId === e.id;
                      return (
                        <Pressable
                          key={e.id}
                          onPress={() => chooseEdition(e)}
                          style={[
                            styles.editionCard,
                            {
                              borderColor: isSelected ? NONS_PRIMARY : theme.backgroundSelected,
                              backgroundColor: theme.backgroundElement,
                            },
                          ]}>
                          <View style={[styles.editionCoverWrap, { backgroundColor: theme.backgroundSelected }]}>
                            <Image
                              source={e.cover_url || media.cover_url ? { uri: e.cover_url || media.cover_url } : undefined}
                              style={styles.editionCover}
                              contentFit="cover"
                            />
                            {e.language && (
                              <View style={styles.editionLanguageBadge}>
                                <Text style={styles.editionLanguageText}>{e.language}</Text>
                              </View>
                            )}
                            {isSelected && (
                              <View style={[styles.editionSelectedBadge, { backgroundColor: NONS_PRIMARY }]}>
                                <SymbolView name={CHECK_ICON} tintColor="#ffffff" size={12} />
                              </View>
                            )}
                          </View>
                          <Text numberOfLines={2} style={[styles.editionTitle, { color: theme.text }]}>
                            {e.title || media.title}
                          </Text>
                          <Text numberOfLines={1} style={[styles.editionMeta, { color: theme.textSecondary }]}>
                            {[e.publisher, e.published_year, e.pages ? `${e.pages}p` : undefined].filter(Boolean).join(' · ') || ' '}
                          </Text>
                          <Text numberOfLines={1} style={[styles.editionMeta, { color: theme.textSecondary }]}>
                            {e.isbn13 || e.isbn10 ? `ISBN ${e.isbn13 || e.isbn10}` : ' '}
                          </Text>
                        </Pressable>
                      );
                    })}
                    {hasMoreEditions && (
                      <Pressable
                        onPress={loadMoreEditions}
                        disabled={editionsLoadingMore}
                        style={[
                          styles.editionCard,
                          styles.editionLoadMore,
                          { borderColor: theme.backgroundSelected, opacity: editionsLoadingMore ? 0.5 : 1 },
                        ]}>
                        <SymbolView name={CHEVRON_RIGHT_ICON} tintColor={theme.textSecondary} size={18} />
                        <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                          {editionsLoadingMore ? 'Loading…' : 'Load more'}
                        </Text>
                      </Pressable>
                    )}
                  </ScrollView>
                )}
              </View>
            )}

            {/* Episodes (series), grouped by season — mirrors nons-library's
                MediaOne.tsx episode accordion: collapsed by default, an
                overall watch-progress bar always visible, per-episode
                watched toggle reusing the same toggleEpisode() the "Update
                progress" modal already uses (so both stay in sync). */}
            {media.type === 'series' && (episodesLoading || (episodesData && episodesData.total > 0)) && (
              <View style={[styles.section, styles.ratingSection, { borderColor: theme.backgroundSelected, backgroundColor: theme.backgroundElement }]}>
                {/* Header stays mounted through the load instead of being
                    swapped for a full-section "Loading…" line, so the
                    section doesn't jump once data arrives — only the right
                    side (watched count vs. a loading badge) changes. */}
                <Pressable
                  onPress={() => episodesData && setEpisodesOpen((v) => !v)}
                  disabled={!episodesData}
                  style={styles.episodesHeaderRow}>
                  <View style={styles.episodesHeaderLeft}>
                    {episodesData && (
                      <SymbolView
                        name={CHEVRON_DOWN_ICON}
                        tintColor={theme.textSecondary}
                        size={13}
                        style={{ transform: [{ rotate: episodesOpen ? '0deg' : '-90deg' }] }}
                      />
                    )}
                    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                      {episodesData ? `Episodes (${episodesData.total})` : 'Episodes'}
                    </ThemedText>
                  </View>
                  {episodesData ? (
                    <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                      {episodesData.watched_count}/{episodesData.total} watched
                    </Text>
                  ) : (
                    <View style={[styles.loadingBadge, { backgroundColor: theme.backgroundSelected }]}>
                      <ActivityIndicator size="small" color={NONS_PRIMARY} />
                      <Text style={[styles.loadingBadgeText, { color: theme.textSecondary }]}>Loading…</Text>
                    </View>
                  )}
                </Pressable>

                {episodesData && (
                  <>
                    {/* Overall watch-progress bar — the series analogue of a
                        book's reading-progress bar. */}
                    <View style={styles.episodesProgressRow}>
                      <Text style={[styles.episodesProgressLabel, { color: theme.textSecondary }]}>Watch progress</Text>
                      <Text style={[styles.episodesProgressPct, { color: NONS_PRIMARY }]}>
                        {episodesData.total > 0 ? Math.round((episodesData.watched_count / episodesData.total) * 100) : 0}%
                      </Text>
                    </View>
                    <View style={[styles.progressTrack, { backgroundColor: theme.backgroundSelected }]}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${Math.max(
                              episodesData.total > 0 ? Math.round((episodesData.watched_count / episodesData.total) * 100) : 0,
                              2
                            )}%`,
                          },
                        ]}
                      />
                    </View>

                    {episodesOpen && (
                      // Reanimated layout-animation, same convention as
                      // src/components/ui/collapsible.tsx's own expand/
                      // collapse — fades the season list in/out instead of
                      // it just snapping into existence.
                      <Animated.View
                        entering={FadeIn.duration(200)}
                        exiting={FadeOut.duration(150)}
                        style={styles.episodesSeasonsWrap}>
                        {episodesData.seasons.map((s) => {
                          const seasonWatched = s.episodes.filter((ep) => episodesData.watched[ep.id]).length;
                          const isSeasonOpen = openSeason === s.season;
                          return (
                            <View key={s.season} style={styles.seasonBlock}>
                              {/* Each season is its own accordion, collapsed
                                  by default (only one open at a time) — a
                                  long-running show with many seasons would
                                  otherwise mount every episode row for every
                                  season the moment "Episodes" opens. */}
                              <Pressable
                                onPress={() => setOpenSeason((prev) => (prev === s.season ? null : s.season))}
                                style={styles.seasonHeadingRow}>
                                <SymbolView
                                  name={CHEVRON_DOWN_ICON}
                                  tintColor={theme.textSecondary}
                                  size={12}
                                  style={{ transform: [{ rotate: isSeasonOpen ? '0deg' : '-90deg' }] }}
                                />
                                <ThemedText type="smallBold" style={styles.seasonHeading}>
                                  Season {s.season}
                                  <Text style={{ color: theme.textSecondary, fontWeight: '400' }}>
                                    {' '}
                                    ({s.episodes.length} episodes) · {seasonWatched}/{s.episodes.length}
                                  </Text>
                                </ThemedText>
                              </Pressable>
                              {isSeasonOpen && (
                                <Animated.View
                                  entering={FadeIn.duration(180)}
                                  exiting={FadeOut.duration(120)}
                                  style={styles.episodesListWrap}>
                                  {s.episodes.map((ep) => {
                                    const watched = !!episodesData.watched[ep.id];
                                    return (
                                      <View
                                        key={ep.id}
                                        style={[styles.episodeRow, { borderColor: theme.backgroundSelected, backgroundColor: theme.background }]}>
                                        {ep.still_url ? (
                                          <Image source={{ uri: ep.still_url }} style={styles.episodeStill} contentFit="cover" />
                                        ) : (
                                          <View style={[styles.episodeStill, styles.episodeStillPlaceholder, { backgroundColor: theme.backgroundSelected }]}>
                                            <SymbolView name={TYPE_SYMBOL.series} tintColor={theme.textSecondary} size={18} />
                                          </View>
                                        )}
                                        <View style={styles.episodeDetails}>
                                          <Text numberOfLines={2} style={[styles.episodeTitle, { color: theme.text }]}>
                                            <Text style={{ color: theme.textSecondary }}>{ep.number}. </Text>
                                            {ep.title || `Season ${ep.season}`}
                                          </Text>
                                          {(ep.air_date || ep.runtime_min) && (
                                            <Text style={[styles.episodeMeta, { color: theme.textSecondary }]}>
                                              {[ep.air_date, ep.runtime_min ? `${ep.runtime_min} min` : undefined].filter(Boolean).join(' · ')}
                                            </Text>
                                          )}
                                          {ep.overview && (
                                            <Text numberOfLines={2} style={[styles.episodeOverview, { color: theme.textSecondary }]}>
                                              {ep.overview}
                                            </Text>
                                          )}
                                        </View>
                                        {user && (
                                          <Pressable
                                            onPress={() => toggleEpisode(ep.id, !watched)}
                                            hitSlop={8}
                                            style={[
                                              styles.episodeWatchButton,
                                              watched
                                                ? { backgroundColor: NONS_PRIMARY, borderColor: NONS_PRIMARY }
                                                : { borderColor: theme.backgroundSelected },
                                            ]}>
                                            {watched && <SymbolView name={CHECK_ICON} tintColor="#ffffff" size={14} />}
                                          </Pressable>
                                        )}
                                      </View>
                                    );
                                  })}
                                </Animated.View>
                              )}
                            </View>
                          );
                        })}
                      </Animated.View>
                    )}
                  </>
                )}
              </View>
            )}

            {/* Your review — editable star rating (saves on tap) + a
                separately-saved free-text review, mirrors nons-library's
                MediaOne.tsx "My review" block. Signed-out viewers don't get
                a rating/note surface at all (no sign-in prompt ported here). */}
            {user && (
              <View style={[styles.section, styles.ratingSection, { borderColor: theme.backgroundSelected, backgroundColor: theme.backgroundElement }]}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                  Your review
                </ThemedText>
                <EditableStarRow
                  value={userRating ?? 0}
                  onChange={setMyRating}
                  onClear={userRating ? clearMyRating : undefined}
                  theme={theme}
                />
                {editingReview ? (
                  <View style={styles.editorBlock}>
                    <TextInput
                      value={reviewDraft}
                      onChangeText={setReviewDraft}
                      multiline
                      numberOfLines={4}
                      placeholder={`Write a review for this ${media.type}…`}
                      placeholderTextColor={theme.textSecondary}
                      style={[styles.editorInput, { backgroundColor: theme.backgroundSelected, color: theme.text }]}
                    />
                    <View style={styles.editorActions}>
                      <Pressable
                        onPress={() => {
                          setReviewDraft(userReview);
                          setEditingReview(false);
                        }}
                        style={styles.editorCancelButton}>
                        <Text style={{ color: theme.textSecondary, fontSize: 13 }}>Cancel</Text>
                      </Pressable>
                      <Pressable
                        onPress={saveReview}
                        disabled={reviewSaving || reviewDraft === userReview}
                        style={[
                          styles.editorSaveButton,
                          { backgroundColor: NONS_PRIMARY, opacity: reviewSaving || reviewDraft === userReview ? 0.5 : 1 },
                        ]}>
                        <Text style={styles.editorSaveButtonText}>{reviewSaving ? 'Saving…' : 'Save'}</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => {
                      setReviewDraft(userReview);
                      setEditingReview(true);
                    }}>
                    <Text style={[styles.editorDisplayText, { color: theme.textSecondary }, !userReview && styles.editorPlaceholder]}>
                      {userReview || `Write a review for this ${media.type}…`}
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            {/* Private note — only once the item is actually on the shelf
                (the note lives on the shelf entry server-side), matches
                web's `status !== null` gate. */}
            {user && shelfStatus !== null && (
              <View style={[styles.section, styles.ratingSection, { borderColor: theme.backgroundSelected, backgroundColor: theme.backgroundElement }]}>
                <View style={styles.noteLabelRow}>
                  <SymbolView name={NOTE_ICON} tintColor={theme.textSecondary} size={12} />
                  <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                    Private note
                  </ThemedText>
                </View>
                {editingNote ? (
                  <View style={styles.editorBlock}>
                    <TextInput
                      autoFocus
                      value={noteDraft}
                      onChangeText={setNoteDraft}
                      multiline
                      numberOfLines={4}
                      placeholder="Jot down a private note…"
                      placeholderTextColor={theme.textSecondary}
                      style={[styles.editorInput, { backgroundColor: theme.backgroundSelected, color: theme.text }]}
                    />
                    <View style={styles.noteHintRow}>
                      <SymbolView name={LOCK_ICON} tintColor={theme.textSecondary} size={11} />
                      <Text style={{ color: theme.textSecondary, fontSize: 11 }}>Only visible to you</Text>
                    </View>
                    <View style={styles.editorActions}>
                      <Pressable
                        onPress={() => {
                          setNoteDraft(userNote);
                          setEditingNote(false);
                        }}
                        style={styles.editorCancelButton}>
                        <Text style={{ color: theme.textSecondary, fontSize: 13 }}>Cancel</Text>
                      </Pressable>
                      <Pressable
                        onPress={saveNote}
                        disabled={noteSaving || noteDraft === userNote}
                        style={[
                          styles.editorSaveButton,
                          { backgroundColor: NONS_PRIMARY, opacity: noteSaving || noteDraft === userNote ? 0.5 : 1 },
                        ]}>
                        <Text style={styles.editorSaveButtonText}>{noteSaving ? 'Saving…' : 'Save'}</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => {
                      setNoteDraft(userNote);
                      setEditingNote(true);
                    }}>
                    <Text style={[styles.editorDisplayText, { color: theme.textSecondary }, !userNote && styles.editorPlaceholder]}>
                      {userNote || 'Add a private note…'}
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            {/* Friends' rating — who you follow has rated this, with their
                written review (if any) shown under their name; this review
                text is this screen's stand-in for "comments" — nons-library
                has no separate media-scoped comment thread to port (see the
                header comment on this component). */}
            <View style={[styles.section, styles.ratingSection, { borderColor: theme.backgroundSelected, backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                Friends
              </ThemedText>
              {!friendsLoaded ? (
                <ThemedText themeColor="textSecondary" style={styles.ratingEmpty}>
                  Loading…
                </ThemedText>
              ) : friendReviews.length === 0 ? (
                <ThemedText themeColor="textSecondary" style={styles.ratingEmpty}>
                  No friends have rated this yet.
                </ThemedText>
              ) : (
                friendReviews.map((r, i) => (
                  <View
                    key={r.userId}
                    style={[styles.ratingRow, i > 0 && { borderTopWidth: 1, borderTopColor: theme.backgroundSelected }]}>
                    <View style={styles.ratingRowHeader}>
                      <ReviewerAvatar url={r.avatarUrl} seed={r.username ?? String(r.userId)} name={r.name || r.username || 'Friend'} />
                      <Text numberOfLines={1} style={[styles.ratingName, { color: theme.text }]}>
                        {r.name || r.username || 'Friend'}
                      </Text>
                      <StarRow value={r.value} theme={theme} />
                    </View>
                    {r.review && <Text style={[styles.ratingReview, { color: theme.textSecondary }]}>{r.review}</Text>}
                  </View>
                ))
              )}
            </View>

            {/* Community rating — server-aggregated score plus a sorted,
                paginated list of everyone's reviews. */}
            <View style={[styles.section, styles.ratingSection, { borderColor: theme.backgroundSelected, backgroundColor: theme.backgroundElement }]}>
              <View style={styles.communityHeader}>
                <View style={styles.communityHeaderLeft}>
                  <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                    Community
                  </ThemedText>
                  <View style={styles.sortChipsRow}>
                    {REVIEW_SORTS.map(({ key, label }) => {
                      const active = commSort === key;
                      return (
                        <Pressable
                          key={key}
                          onPress={() => {
                            setCommSort(key);
                            setCommPage(0);
                          }}
                          style={[
                            styles.sortChip,
                            active
                              ? { backgroundColor: `${NONS_PRIMARY}26` }
                              : { borderWidth: 1, borderColor: theme.backgroundSelected },
                          ]}>
                          <Text style={[styles.sortChipText, { color: active ? NONS_PRIMARY : theme.textSecondary }]}>{label}</Text>
                        </Pressable>
                      );
                    })}
                    <Pressable
                      onPress={() => {
                        setCommWithReview((v) => !v);
                        setCommPage(0);
                      }}
                      style={[
                        styles.sortChip,
                        commWithReview
                          ? { backgroundColor: `${NONS_PRIMARY}26` }
                          : { borderWidth: 1, borderColor: theme.backgroundSelected },
                      ]}>
                      {commWithReview && <SymbolView name={CHECK_ICON} tintColor={NONS_PRIMARY} size={11} />}
                      <Text style={[styles.sortChipText, { color: commWithReview ? NONS_PRIMARY : theme.textSecondary }]}>
                        With a review
                      </Text>
                    </Pressable>
                  </View>
                </View>
                <View style={styles.communityScoreBlock}>
                  <Text style={[styles.communityScore, { color: theme.text }]}>
                    {reviewsPage.count > 0 ? (reviewsPage.average / 2).toFixed(1) : '—'}
                  </Text>
                  <StarRow value={reviewsPage.average} theme={theme} />
                  <Text style={[styles.communityCount, { color: theme.textSecondary }]}>
                    {reviewsPage.count.toLocaleString()} ratings
                  </Text>
                </View>
              </View>

              {reviewsLoading && reviewsPage.items.length === 0 ? (
                <ThemedText themeColor="textSecondary" style={styles.ratingEmpty}>
                  Loading…
                </ThemedText>
              ) : reviewsPage.total === 0 ? (
                <ThemedText themeColor="textSecondary" style={styles.ratingEmpty}>
                  {commWithReview ? 'No written reviews yet.' : 'No ratings yet.'}
                </ThemedText>
              ) : (
                <>
                  {totalCommPages > 1 && <Pager page={commPage} totalPages={totalCommPages} onChange={setCommPage} theme={theme} />}
                  {reviewsPage.items.map((r, i) => (
                    <View
                      key={r.userId}
                      style={[styles.ratingRow, i > 0 && { borderTopWidth: 1, borderTopColor: theme.backgroundSelected }]}>
                      <View style={styles.ratingRowHeader}>
                        <ReviewerAvatar url={r.avatarUrl} seed={r.username ?? String(r.userId)} name={r.name || r.username || 'User'} />
                        <Text numberOfLines={1} style={[styles.ratingName, { color: theme.text }]}>
                          {r.name || r.username || 'User'}
                        </Text>
                        {r.value > 0 && <StarRow value={r.value} theme={theme} />}
                        <Text style={[styles.ratingDate, { color: theme.textSecondary }]}>{relativeTime(r.updatedAt)}</Text>
                      </View>
                      {r.review && <Text style={[styles.ratingReview, { color: theme.textSecondary }]}>{r.review}</Text>}
                    </View>
                  ))}
                  {totalCommPages > 1 && <Pager page={commPage} totalPages={totalCommPages} onChange={setCommPage} theme={theme} />}
                </>
              )}
            </View>
          </ScrollView>
        )}
      </SafeAreaView>

      {/* Status + collections bottom sheet, same pattern as the Library
          screen's sort menu: backdrop dismiss + a rounded sheet. */}
      <Modal visible={sheetOpen} transparent animationType="slide" onRequestClose={() => setSheetOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setSheetOpen(false)} />
        <SafeAreaView style={styles.sheetWrap} edges={['bottom']} pointerEvents="box-none">
          <ThemedView type="backgroundElement" style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <ThemedText type="smallBold">Status</ThemedText>
              <Pressable onPress={() => setSheetOpen(false)} hitSlop={8}>
                <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
              </Pressable>
            </View>

            <ScrollView style={styles.statusListsScroll} showsVerticalScrollIndicator={false}>
            <View style={styles.statusOptionsRow}>
              {STATUS_ORDER.map((status) => {
                const color = STATUS_COLOR[status];
                const isCurrent = shelfStatus === status;
                return (
                  <Pressable
                    key={status}
                    onPress={() => {
                      // Mirrors nons-library's ShelfStatusBar onStatusChange:
                      // "done" doesn't apply immediately, it opens the rating
                      // sheet first (see FinishSheet's onFinished below).
                      if (status === 'done') {
                        setSheetOpen(false);
                        setFinishSheetOpen(true);
                        return;
                      }
                      changeStatus(status);
                    }}
                    style={[
                      styles.statusOption,
                      { borderColor: color, backgroundColor: isCurrent ? `${color}26` : 'transparent' },
                    ]}>
                    {isCurrent && <SymbolView name={CHECK_ICON} tintColor={color} size={12} />}
                    <Text style={[styles.statusOptionText, { color }]}>
                      {shelfOptionLabel(status, media?.type === 'book')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.sheetDivider, { backgroundColor: theme.backgroundSelected }]} />

            <ThemedText type="small" themeColor="textSecondary" style={styles.collectionsLabel}>
              Collections
            </ThemedText>

            {collections.length === 0 && !creatingCollection ? (
              <ThemedText type="small" themeColor="textSecondary">
                No collections yet
              </ThemedText>
            ) : (
              <View style={styles.collectionsRow}>
                {collections.map((col) => {
                  const on = itemCollectionIds.includes(col.id);
                  return (
                    <Pressable
                      key={col.id}
                      onPress={() => toggleCollection(col.id)}
                      style={[
                        styles.collectionChip,
                        on
                          ? { backgroundColor: `${NONS_PRIMARY}33`, borderColor: 'transparent' }
                          : { borderColor: theme.backgroundElement },
                      ]}>
                      <SymbolView
                        name={on ? CHECK_ICON : ADD_ICON}
                        tintColor={on ? NONS_PRIMARY : theme.textSecondary}
                        size={12}
                      />
                      <Text style={[styles.collectionChipText, { color: on ? NONS_PRIMARY : theme.textSecondary }]}>
                        {col.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {creatingCollection ? (
              <View style={styles.newCollectionRow}>
                <TextInput
                  value={newCollectionName}
                  onChangeText={setNewCollectionName}
                  placeholder="Collection name"
                  placeholderTextColor={theme.textSecondary}
                  autoFocus
                  onSubmitEditing={createCollection}
                  style={[styles.newCollectionInput, { backgroundColor: theme.background, color: theme.text }]}
                />
                <Pressable onPress={createCollection} disabled={!newCollectionName.trim()}>
                  <Text style={[styles.newCollectionCreateText, { opacity: newCollectionName.trim() ? 1 : 0.4 }]}>
                    Create
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setCreatingCollection(false);
                    setNewCollectionName('');
                  }}
                  hitSlop={8}>
                  <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={16} />
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={() => setCreatingCollection(true)} style={styles.newCollectionButton}>
                <SymbolView name={ADD_ICON} tintColor={theme.textSecondary} size={13} />
                <Text style={[styles.newCollectionButtonText, { color: theme.textSecondary }]}>New collection</Text>
              </Pressable>
            )}

            <View style={[styles.sheetDivider, { backgroundColor: theme.backgroundSelected }]} />

            <ThemedText type="small" themeColor="textSecondary" style={styles.collectionsLabel}>
              Lists
            </ThemedText>

            {lists.length === 0 && !creatingList ? (
              <ThemedText type="small" themeColor="textSecondary">
                No lists yet
              </ThemedText>
            ) : (
              <View style={styles.collectionsRow}>
                {lists.map((l) => {
                  const on = itemListIds.includes(l.id);
                  return (
                    <Pressable
                      key={l.id}
                      onPress={() => toggleList(l.id)}
                      style={[
                        styles.collectionChip,
                        on
                          ? { backgroundColor: `${NONS_PRIMARY}33`, borderColor: 'transparent' }
                          : { borderColor: theme.backgroundElement },
                      ]}>
                      <SymbolView
                        name={on ? CHECK_ICON : ADD_ICON}
                        tintColor={on ? NONS_PRIMARY : theme.textSecondary}
                        size={12}
                      />
                      <Text style={[styles.collectionChipText, { color: on ? NONS_PRIMARY : theme.textSecondary }]}>
                        {l.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {creatingList ? (
              <View style={styles.newCollectionRow}>
                <TextInput
                  value={newListTitle}
                  onChangeText={setNewListTitle}
                  placeholder="List title"
                  placeholderTextColor={theme.textSecondary}
                  autoFocus
                  onSubmitEditing={createList}
                  style={[styles.newCollectionInput, { backgroundColor: theme.background, color: theme.text }]}
                />
                <Pressable onPress={createList} disabled={!newListTitle.trim()}>
                  <Text style={[styles.newCollectionCreateText, { opacity: newListTitle.trim() ? 1 : 0.4 }]}>
                    Create
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setCreatingList(false);
                    setNewListTitle('');
                  }}
                  hitSlop={8}>
                  <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={16} />
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={() => setCreatingList(true)} style={styles.newCollectionButton}>
                <SymbolView name={LAYERS_ICON} tintColor={theme.textSecondary} size={13} />
                <Text style={[styles.newCollectionButtonText, { color: theme.textSecondary }]}>New list</Text>
              </Pressable>
            )}
            </ScrollView>
          </ThemedView>
        </SafeAreaView>
      </Modal>

      {/* Update-progress modal — mirrors nons-library's ProgressModal.tsx,
          scoped to "main details": a page input for books, an episode
          watched-grid for series (no per-episode info popover, no "Finished"
          hand-off yet — status already moves to "done" via the sheet above). */}
      <Modal
        visible={progressModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setProgressModalOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setProgressModalOpen(false)} />
        <SafeAreaView style={styles.sheetWrap} edges={['bottom']} pointerEvents="box-none">
          <ThemedView type="backgroundElement" style={[styles.sheet, styles.progressSheet]}>
            <View style={styles.sheetHeader}>
              <ThemedText type="smallBold">Update progress</ThemedText>
              <Pressable onPress={() => setProgressModalOpen(false)} hitSlop={8}>
                <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
              </Pressable>
            </View>

            {media?.type === 'book' ? (
              <View>
                <View style={styles.progressInputRow}>
                  <TextInput
                    value={pageInput}
                    onChangeText={setPageInput}
                    keyboardType="number-pad"
                    placeholder={totalPages ? `0 – ${totalPages}` : 'Page'}
                    placeholderTextColor={theme.textSecondary}
                    style={[styles.progressInput, { backgroundColor: theme.background, color: theme.text }]}
                  />
                  {totalPages ? <Text style={{ color: theme.textSecondary }}> / {totalPages}</Text> : null}
                </View>

                {totalPages && pageInput.trim() ? (
                  <View style={[styles.progressTrack, { backgroundColor: theme.backgroundSelected }]}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.min(100, Math.max(0, Math.round(((parseInt(pageInput, 10) || 0) / totalPages) * 100)))}%`,
                        },
                      ]}
                    />
                  </View>
                ) : null}

                <Pressable
                  onPress={savePage}
                  disabled={savingProgress || !pageInput.trim()}
                  style={[
                    styles.progressSaveButton,
                    { borderColor: NONS_PRIMARY, opacity: savingProgress || !pageInput.trim() ? 0.5 : 1 },
                  ]}>
                  <Text style={styles.progressSaveButtonText}>{savingProgress ? 'Saving…' : 'Save'}</Text>
                </Pressable>
              </View>
            ) : (
              <ScrollView style={styles.episodesScroll}>
                {episodesLoading ? (
                  <ThemedText themeColor="textSecondary">Loading…</ThemedText>
                ) : episodesData && episodesData.total > 0 ? (
                  episodesData.seasons.map((s) => {
                    const seen = s.episodes.filter((ep) => episodesData.watched[ep.id]).length;
                    return (
                      <View key={s.season} style={styles.seasonBlock}>
                        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.seasonTitle}>
                          Season {s.season} · {seen}/{s.episodes.length}
                        </ThemedText>
                        <View style={styles.episodeGrid}>
                          {s.episodes.map((ep) => {
                            const watched = !!episodesData.watched[ep.id];
                            return (
                              <Pressable
                                key={ep.id}
                                onPress={() => toggleEpisode(ep.id, !watched)}
                                style={[
                                  styles.episodeCell,
                                  watched
                                    ? { backgroundColor: `${NONS_PRIMARY}33`, borderColor: NONS_PRIMARY }
                                    : { borderColor: theme.backgroundElement },
                                ]}>
                                <Text style={{ color: watched ? NONS_PRIMARY : theme.textSecondary, fontSize: 12, fontWeight: '600' }}>
                                  {ep.number}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    );
                  })
                ) : (
                  <ThemedText themeColor="textSecondary">No episodes yet</ThemedText>
                )}
              </ScrollView>
            )}
          </ThemedView>
        </SafeAreaView>
      </Modal>

      <FinishSheet
        visible={finishSheetOpen}
        media={
          media
            ? { id: media.id, type: media.type, title: displayTitle ?? media.title, author: media.author, director: media.director, coverUrl }
            : null
        }
        onClose={() => setFinishSheetOpen(false)}
        onFinished={({ rating, review }) => {
          setShelfStatus('done');
          setUserRating(rating);
          setUserReview(review);
          setFinishSheetOpen(false);
        }}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  backButton: {
    width: 40,
    height: 40,
    marginLeft: Spacing.two,
    marginTop: Spacing.one,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.six,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
    marginTop: Spacing.two,
  },
  coverWrap: {
    borderRadius: Spacing.two,
    overflow: 'hidden',
  },
  cover: {
    width: '100%',
    height: '100%',
  },
  typeBadge: {
    position: 'absolute',
    top: Spacing.one,
    right: Spacing.one,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerDetails: {
    flex: 1,
  },
  metaRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  metaText: {
    fontSize: 13,
  },
  title: {
    fontSize: 20,
    lineHeight: 25,
    marginTop: Spacing.one,
    maxWidth: MaxContentWidth,
  },
  byline: {
    fontSize: 14,
    marginTop: Spacing.one,
  },
  bylineLink: {
    textDecorationLine: 'underline',
  },
  shelfButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.two,
    borderRadius: Spacing.four,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    marginTop: Spacing.three,
    maxWidth: '100%',
  },
  shelfButtonText: {
    fontSize: 14,
    fontWeight: '600',
    flexShrink: 1,
  },
  progressInlineButton: {
    paddingHorizontal: Spacing.one,
    paddingVertical: Spacing.one,
  },
  genreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  genreChip: {
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  genreChipText: {
    fontSize: 12,
  },
  section: {
    alignSelf: 'stretch',
    marginTop: Spacing.five,
  },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.two,
  },
  description: {
    fontSize: 14,
    lineHeight: 21,
  },
  // Editions carousel bleeds to the full scroll width (the cover column
  // above is centered/capped) so cards can actually scroll horizontally
  // instead of being squeezed into the same narrow centered column.
  fullBleedSection: {
    width: '100%',
  },
  fullBleedLabel: {
    marginLeft: Spacing.one,
  },
  editionsRow: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.one,
    paddingBottom: Spacing.one,
  },
  editionCard: {
    width: 130,
    borderRadius: Spacing.two,
    borderWidth: 1,
    padding: Spacing.two,
  },
  editionCoverWrap: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: Spacing.one,
    overflow: 'hidden',
    marginBottom: Spacing.two,
  },
  editionCover: {
    width: '100%',
    height: '100%',
  },
  editionLanguageBadge: {
    position: 'absolute',
    bottom: Spacing.one,
    left: Spacing.one,
    borderRadius: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  editionSelectedBadge: {
    position: 'absolute',
    top: Spacing.one,
    right: Spacing.one,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editionLanguageText: {
    fontSize: 9,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: '#ffffff',
  },
  editionTitle: {
    fontSize: 13,
    lineHeight: 17,
  },
  editionMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  editionLoadMore: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    minHeight: 130,
    borderStyle: 'dashed',
  },
  ratingSection: {
    borderRadius: Spacing.three,
    borderWidth: 1,
    padding: Spacing.three,
  },
  ratingEmpty: {
    fontSize: 13,
  },
  ratingRow: {
    paddingVertical: Spacing.two + 2,
  },
  ratingRowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  ratingName: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
  },
  ratingReview: {
    marginTop: Spacing.one,
    marginLeft: 32 + Spacing.two,
    fontSize: 12,
    lineHeight: 18,
  },
  ratingDate: {
    fontSize: 11,
  },
  reviewerAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  reviewerAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewerAvatarInitial: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  starRow: {
    flexDirection: 'row',
    gap: 1,
  },
  starGlyph: {
    textAlign: 'center',
    includeFontPadding: false,
  },
  communityHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
    marginBottom: Spacing.three,
  },
  communityHeaderLeft: {
    flex: 1,
    minWidth: 0,
  },
  sortChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
    marginTop: Spacing.one,
  },
  sortChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one,
  },
  sortChipText: {
    fontSize: 11,
  },
  communityScoreBlock: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  communityScore: {
    fontSize: 26,
    fontWeight: '700',
    lineHeight: 30,
  },
  communityCount: {
    fontSize: 11,
    marginTop: 2,
  },
  pagerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  editableRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.two,
  },
  editableStarsGroup: {
    flexDirection: 'row',
  },
  editableStarCell: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editableStarHitOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
  },
  editableStarHitHalf: {
    flex: 1,
  },
  editableStarClear: {
    marginLeft: Spacing.one,
  },
  editorBlock: {
    gap: Spacing.two,
  },
  editorInput: {
    minHeight: 90,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.two,
    fontSize: 13,
    lineHeight: 19,
    textAlignVertical: 'top',
  },
  editorActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: Spacing.three,
  },
  editorCancelButton: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  editorSaveButton: {
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
  },
  editorSaveButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },
  editorDisplayText: {
    fontSize: 13,
    lineHeight: 19,
  },
  editorPlaceholder: {
    fontStyle: 'italic',
  },
  noteLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  noteHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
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
  statusListsScroll: {
    // Status + Collections + Lists together can outgrow the screen on
    // smaller devices now that there are two chip sections instead of one.
    maxHeight: 480,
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
  sheetDivider: {
    height: 1,
    marginVertical: Spacing.three,
  },
  collectionsLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.two,
  },
  collectionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  collectionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Spacing.four,
    borderWidth: 1,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one,
  },
  collectionChipText: {
    fontSize: 12,
  },
  newCollectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  newCollectionInput: {
    flex: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one + 2,
    fontSize: 13,
  },
  newCollectionCreateText: {
    color: NONS_PRIMARY,
    fontSize: 13,
    fontWeight: '600',
  },
  newCollectionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginTop: Spacing.two,
  },
  newCollectionButtonText: {
    fontSize: 12,
  },
  progressSheet: {
    maxHeight: '80%',
  },
  progressInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  progressInput: {
    width: 100,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one + 2,
    fontSize: 14,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: Spacing.three,
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: NONS_PRIMARY,
  },
  progressSaveButton: {
    alignSelf: 'flex-start',
    borderRadius: Spacing.two,
    borderWidth: 1,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    marginTop: Spacing.three,
  },
  progressSaveButtonText: {
    color: NONS_PRIMARY,
    fontSize: 13,
    fontWeight: '600',
  },
  episodesScroll: {
    maxHeight: 400,
  },
  seasonBlock: {
    marginBottom: Spacing.three,
  },
  seasonTitle: {
    marginBottom: Spacing.two,
  },
  episodeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  episodeCell: {
    width: 40,
    height: 36,
    borderRadius: Spacing.one,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  episodesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    marginBottom: Spacing.two,
  },
  episodesHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  episodesProgressRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: Spacing.one,
  },
  episodesProgressLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  episodesProgressPct: {
    fontSize: 12,
    fontWeight: '700',
  },
  episodesSeasonsWrap: {
    marginTop: Spacing.four,
    gap: Spacing.four,
  },
  seasonHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    marginBottom: Spacing.two,
  },
  seasonHeading: {
    fontSize: 14,
  },
  episodesListWrap: {
    gap: Spacing.two,
  },
  episodeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two + 2,
    borderRadius: Spacing.two,
    borderWidth: 1,
    padding: Spacing.two + 2,
  },
  episodeStill: {
    width: 96,
    height: 56,
    borderRadius: Spacing.one,
    flexShrink: 0,
  },
  episodeStillPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  episodeDetails: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  episodeTitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  episodeMeta: {
    fontSize: 11,
  },
  episodeOverview: {
    fontSize: 12,
    lineHeight: 16,
  },
  episodeWatchButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  loadingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one,
  },
  loadingBadgeText: {
    fontSize: 11,
  },
});

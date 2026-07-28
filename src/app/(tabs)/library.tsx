import { Image } from 'expo-image';
import { Link, useRouter } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { ReactNode, startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { MediaGridSkeleton, MediaRowSkeleton } from '@/components/skeleton';
import { Tappable } from '@/components/tappable';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { subtreeIds, useCollections } from '@/contexts/collection-context';
import { useLists } from '@/contexts/list-context';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import { creatorLine, MediaType, NONS_PRIMARY, ShelfStatus, STATUS_COLOR, statusLabel, TYPE_SYMBOL } from '@/lib/media';
import { Collection, collectionService } from '@/services/collectionService';

type SortKey = 'added' | 'rating' | 'title' | 'year' | 'finished' | 'activity';
type SortDir = 'asc' | 'desc';

interface Media {
  id: number;
  type: MediaType;
  title: string;
  author?: string;
  director?: string;
  year?: number;
  cover_url?: string;
  pages?: number;
  description?: string;
}

// Mirrors nons-library-server's EditionRef nested on a shelf entry — the
// same shape media/[id].tsx's chooseEdition() persists via
// PUT /api/shelf/:id/edition. When set, its cover/title/pages should
// override the work's own, same as the detail page.
interface EditionRef {
  id: number;
  title?: string;
  cover_url?: string;
  pages?: number;
  language?: string;
}

interface ShelfItem {
  id: number;
  media_id: number;
  status: ShelfStatus;
  created_at: number;
  finished_at: number;
  collection_ids?: number[];
  media: Media;
  edition_id?: number;
  edition?: EditionRef;
}

// nons-library-server's Rating model carries both fields together (value:
// 1-10, 0 = review-only; review: text) — one fetch covers both the "Rated"
// and "Reviewed" filters, no separate reviews endpoint needed.
interface RatingInfo {
  value: number;
  review: string;
}

// Mirrors nons-library's ItemProgress (MediaCard.tsx) — a book's current page
// (from /api/activity/progress) or a series' watched/total episodes (from
// /api/media/:id/episodes), shown only for "active" items.
interface ItemProgress {
  label: string;
  pct: number;
}

// Mirrors nons-library's ReadDates (libraryService.ts) — from
// /api/activity/read-dates. 0 = unset.
interface ReadDatesInfo {
  startedAt: number;
  finishedAt: number;
}

// Excludes "all", which nons-library's shelfNav renders separately with an
// icon instead of a status dot.
const STATUS_OPTIONS: { value: ShelfStatus; label: string }[] = [
  { value: 'wishlist', label: 'Want to' },
  { value: 'active', label: 'In progress' },
  { value: 'done', label: 'Done' },
  { value: 'dnf', label: 'Did not finish' },
];

// Matches nons-library's shelfNav icons (Library.tsx:412-419): "all" gets a
// stack/layers icon, collections get a folder icon — everything else gets a
// status-colored dot instead.
const ALL_SHELVES_ICON = { ios: 'square.stack' as const, android: 'layers' as const, web: 'layers' as const };
const FOLDER_ICON = { ios: 'folder' as const, android: 'folder' as const, web: 'folder' as const };
// Matches nons-library's list icon (IoLayersOutline) and the collection
// chip's settings gear (IoSettingsOutline), for the Lists row and the
// per-collection manage sheet added here.
const LAYERS_ICON = { ios: 'square.stack.3d.up' as const, android: 'layers' as const, web: 'layers' as const };
const SETTINGS_ICON = { ios: 'gearshape' as const, android: 'settings' as const, web: 'settings' as const };
const ADD_ICON = { ios: 'plus' as const, android: 'add' as const, web: 'add' as const };
const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };
const TRASH_ICON = { ios: 'trash' as const, android: 'delete' as const, web: 'delete' as const };
// Matches nons-library's hasRating/hasReview toggle icons (IoStar, IoChatbubbleOutline).
const RATED_ICON = { ios: 'star' as const, android: 'star' as const, web: 'star' as const };
const REVIEWED_ICON = { ios: 'bubble.left' as const, android: 'chat_bubble' as const, web: 'chat_bubble' as const };
// Filled star for the rating badges themselves. expo-symbols has no
// separate fill/weight toggle on Android — "star" turned out to be the
// outline glyph there too, so "star_rate" (the classic solid Material
// rating-star icon, a distinct codepoint) is used instead of "star".
const RATING_STAR_ICON = { ios: 'star.fill' as const, android: 'star_rate' as const, web: 'star_rate' as const };

// Sort control icons, matching nons-library's sort button + BsSortUp/BsSortDown.
const CHEVRON_DOWN_ICON = { ios: 'chevron.down' as const, android: 'expand_more' as const, web: 'expand_more' as const };
const CHEVRON_UP_ICON = { ios: 'chevron.up' as const, android: 'expand_less' as const, web: 'expand_less' as const };
const CHECK_ICON = { ios: 'checkmark' as const, android: 'check' as const, web: 'check' as const };
const SORT_ASC_ICON = { ios: 'arrow.up' as const, android: 'arrow_upward' as const, web: 'arrow_upward' as const };
const SORT_DESC_ICON = { ios: 'arrow.down' as const, android: 'arrow_downward' as const, web: 'arrow_downward' as const };
const CHECKBOX_ON_ICON = { ios: 'checkmark.square.fill' as const, android: 'check_box' as const, web: 'check_box' as const };
const CHECKBOX_OFF_ICON = { ios: 'square' as const, android: 'check_box_outline_blank' as const, web: 'check_box_outline_blank' as const };

// Matches nons-library's grid/list view toggle (IoGridOutline/IoListOutline).
const GRID_VIEW_ICON = { ios: 'square.grid.2x2' as const, android: 'grid_view' as const, web: 'grid_view' as const };
const LIST_VIEW_ICON = { ios: 'list.bullet' as const, android: 'view_list' as const, web: 'view_list' as const };
// Matches nons-library's IoTimeOutline, used on the "latest event" line in list rows.
const TIME_ICON = { ios: 'clock' as const, android: 'schedule' as const, web: 'schedule' as const };

// nons-library-server's GET /api/shelf now filters/sorts/paginates server-side
// (status, type, collection_id, q, rated_only, reviewed_only, sort, dir,
// limit, offset — see buildShelfParams below), so this screen fetches one
// page at a time instead of everything-then-filter-client-side. Surfaced as
// FlatList infinite-scroll (onEndReached) rather than nons-library web's
// page-number UI, which reads more naturally on mobile.
const PAGE_SIZE = 24;

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'added', label: 'Recently added' },
  { value: 'activity', label: 'Recent activity' },
  { value: 'rating', label: 'Rating' },
  { value: 'title', label: 'Title' },
  { value: 'year', label: 'Year' },
  { value: 'finished', label: 'Finished' },
];

// Mirrors nons-library's shortDate (MediaCard.tsx), adapted for unix-seconds
// timestamps (what /api/activity/read-dates returns) rather than an ISO string.
function shortDate(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

// Mirrors nons-library's latestEvent (MediaCard.tsx:26-35) — the most recent
// dated milestone inferable from the item alone: finished > started > added.
function latestListEvent(item: ShelfItem, dates?: ReadDatesInfo): { label: string; date: number } | null {
  const candidates: { label: string; date?: number }[] = [
    { label: 'Finished', date: dates?.finishedAt },
    { label: 'Started', date: dates?.startedAt },
    { label: 'Added', date: item.created_at },
  ];
  const dated = candidates.filter((c): c is { label: string; date: number } => !!c.date);
  if (dated.length === 0) return null;
  return dated.sort((a, b) => b.date - a.date)[0];
}

// Bordered pill matching nons-library's mobile shelf/collection chips
// (Library.tsx:528-576): transparent + muted text when unselected, filled +
// full text color when selected, with an optional leading dot/icon and a
// muted trailing count (used by collection chips).
function Chip({
  label,
  count,
  selected,
  onPress,
  leading,
  trailing,
}: {
  label: string;
  count?: number;
  selected: boolean;
  onPress: () => void;
  leading?: ReactNode;
  // Rendered inside the pill, after the count — e.g. a settings gear that
  // opens its own sheet without acting as the chip's own (filter) tap target.
  // A nested Pressable here still gets its own taps in RN's touch handling,
  // so it doesn't fire the outer chip's onPress.
  trailing?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? theme.backgroundSelected : 'transparent',
          borderColor: selected ? theme.backgroundSelected : theme.backgroundElement,
        },
      ]}>
      {leading}
      <Text
        numberOfLines={1}
        style={[
          styles.chipText,
          { color: selected ? theme.text : theme.textSecondary, fontWeight: selected ? '700' : '500' },
        ]}>
        {label}
      </Text>
      {typeof count === 'number' && (
        <Text style={[styles.chipCount, { color: theme.textSecondary }]}>{count}</Text>
      )}
      {trailing}
    </Pressable>
  );
}

// Icon-only round toggle, for the book/movie/series/reviewed/rated row —
// nons-library's equivalents (type filter, hasRating, hasReview) are text
// buttons on web; on a phone-width toolbar, icon-only reads better.
function IconToggle({
  icon,
  selected,
  onPress,
}: {
  icon: SymbolViewProps['name'];
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.iconToggle,
        {
          backgroundColor: selected ? theme.backgroundSelected : 'transparent',
          borderColor: selected ? theme.backgroundSelected : theme.backgroundElement,
        },
      ]}>
      <SymbolView name={icon} tintColor={selected ? theme.text : theme.textSecondary} size={16} />
    </Pressable>
  );
}

// List-view row, mirroring nons-library's MediaCard list layout
// (MediaCard.tsx:146-274): a small thumbnail, then type/year/status on one
// line, title, byline — and rating/reviewed indicators on the right.
function ListCard({
  item,
  rating,
  progress,
  dates,
}: {
  item: ShelfItem;
  rating?: RatingInfo;
  progress?: ItemProgress;
  dates?: ReadDatesInfo;
}) {
  const theme = useTheme();
  const rated = (rating?.value ?? 0) > 0;
  const reviewed = !!rating?.review?.trim();
  const latest = latestListEvent(item, dates);
  // The edition picked on the detail page overrides the work's own cover/
  // title — mirrors nons-library's MediaCard.tsx using editionCover/Title.
  const coverUrl = item.edition?.cover_url || item.media.cover_url;
  const displayTitle = item.edition?.title || item.media.title;

  return (
    <ThemedView type="backgroundElement" style={[styles.listCard, { borderColor: theme.backgroundSelected }]}>
      <View style={styles.listCoverWrap}>
        <Image
          source={coverUrl ? { uri: coverUrl } : undefined}
          style={[styles.listCover, { backgroundColor: theme.backgroundSelected }]}
          contentFit="cover"
        />
        <View style={styles.listCoverTypeBadge}>
          <SymbolView name={TYPE_SYMBOL[item.media.type]} tintColor="#ffffff" size={11} />
        </View>
        {item.media.year ? (
          <View style={styles.listCoverYearBadge}>
            <Text style={styles.listCoverYearBadgeText}>{item.media.year}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.listCardBody}>
        <View style={[styles.listStatusPill, { backgroundColor: `${STATUS_COLOR[item.status]}22` }]}>
          <Text style={[styles.listStatusPillText, { color: STATUS_COLOR[item.status] }]}>
            {statusLabel(item.status, item.media.type)}
          </Text>
        </View>
        <ThemedText type="smallBold" numberOfLines={1} style={styles.listCardTitle}>
          {displayTitle}
        </ThemedText>
        {creatorLine(item.media) && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {creatorLine(item.media)}
          </ThemedText>
        )}
        {item.media.description && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2} style={styles.listCardDescription}>
            {item.media.description}
          </ThemedText>
        )}

        {/* Latest dated milestone (finished > started > added), mirroring
            nons-library's list row — always present, unlike the old
            done-only date range. */}
        {latest && (
          <View style={styles.latestRow}>
            <SymbolView name={TIME_ICON} tintColor={theme.textSecondary} size={12} />
            <Text style={[styles.latestRowText, { color: theme.textSecondary }]}>
              {latest.label} · {shortDate(latest.date)}
            </Text>
          </View>
        )}

        {/* Real reading/watching progress for active items (page/episode count
            from nons-library's activity + episode endpoints), not a made-up bar. */}
        {item.status === 'active' && progress && (
          <View style={styles.progressWrap}>
            <View style={styles.progressLabelRow}>
              <Text style={[styles.progressLabelText, { color: theme.textSecondary }]}>{progress.label}</Text>
              {progress.pct > 0 && <Text style={styles.progressPctText}>{progress.pct}%</Text>}
            </View>
            {progress.pct > 0 && (
              <View style={[styles.progressTrack, { backgroundColor: theme.backgroundSelected }]}>
                <View style={[styles.progressFill, { width: `${progress.pct}%` }]} />
              </View>
            )}
          </View>
        )}
      </View>
      {(reviewed || rated) && (
        <View style={styles.listCardIndicators}>
          {rated && (
            <View style={styles.listRatingBadge}>
              <SymbolView name={RATING_STAR_ICON} tintColor={NONS_PRIMARY} size={13} />
              <Text style={[styles.listRatingText, { color: theme.text }]}>{(rating!.value / 2).toFixed(1)}</Text>
            </View>
          )}
          {reviewed && <SymbolView name={REVIEWED_ICON} tintColor={theme.textSecondary} size={14} />}
        </View>
      )}
    </ThemedView>
  );
}

// wrap: lays chips out over multiple lines instead of horizontal scroll —
// used for the Shelf row, since "Did not finish" pushes it past one line.
// indent: left padding for a nested collection row (see CollectionChipRow) —
// how deep in the folder tree this row's chips sit.
function FilterRow({ children, wrap = false, indent = 0 }: { children: ReactNode; wrap?: boolean; indent?: number }) {
  if (wrap) {
    return <View style={[styles.chipWrapRow, indent > 0 && { paddingLeft: indent }]}>{children}</View>;
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.chipRow, indent > 0 && { paddingLeft: indent }]}>
      {children}
    </ScrollView>
  );
}

// ── Collection folder tree (chip rows) ───────────────────────────────────────

type ColNode = Collection & { children: ColNode[] };

// Builds a folder tree out of a flat collection list. A collection whose
// parent_id isn't present in `cols` surfaces as a root itself, rather than
// disappearing. Port of nons-library's Library.tsx buildCollectionTree.
function buildCollectionTree(cols: Collection[]): ColNode[] {
  const byId = new Map<number, ColNode>();
  cols.forEach((c) => byId.set(c.id, { ...c, children: [] }));
  const roots: ColNode[] = [];
  byId.forEach((node) => {
    const parent = node.parent_id != null ? byId.get(node.parent_id) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  });
  return roots;
}

// Pre-order (parent, then its children) flattening of a collection tree, each
// entry carrying its depth — used by the new-collection modal's parent
// picker, which shows the whole tree at once (indented) rather than requiring
// expand taps, since picking a destination benefits from seeing every option
// up front.
function flattenCollectionTree(nodes: ColNode[], depth = 0): { node: ColNode; depth: number }[] {
  const out: { node: ColNode; depth: number }[] = [];
  for (const node of nodes) {
    out.push({ node, depth });
    out.push(...flattenCollectionTree(node.children, depth + 1));
  }
  return out;
}

// One nested level of the collection tree: a chip row for `nodes`, plus — for
// any of them that's expanded — its own children row directly underneath,
// indented one step further. Tapping a chip's body selects it as the filter
// (same as before); a separate chevron (only shown when it has children)
// toggles that row's visibility, so subfolders are reachable without
// cluttering the flat chip list nesting used to rely on ("↳" markers) when
// there was nowhere to actually show them.
function CollectionChipRow({
  nodes,
  depth,
  activeId,
  expandedIds,
  onToggleExpand,
  onSelect,
  onManage,
  theme,
}: {
  nodes: ColNode[];
  depth: number;
  activeId: number | null;
  expandedIds: Set<number>;
  onToggleExpand: (id: number) => void;
  onSelect: (id: number) => void;
  onManage: (col: Collection) => void;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <>
      <FilterRow indent={depth * Spacing.four}>
        {nodes.map((node) => {
          const hasChildren = node.children.length > 0;
          const expanded = expandedIds.has(node.id);
          return (
            <Chip
              key={node.id}
              label={node.name}
              count={node.count}
              selected={activeId === node.id}
              onPress={() => onSelect(node.id)}
              leading={
                <SymbolView
                  name={FOLDER_ICON}
                  tintColor={activeId === node.id ? theme.text : theme.textSecondary}
                  size={13}
                />
              }
              trailing={
                <>
                  {hasChildren && (
                    <Pressable onPress={() => onToggleExpand(node.id)} hitSlop={8} style={styles.chipExpandButton}>
                      <SymbolView
                        name={expanded ? CHEVRON_UP_ICON : CHEVRON_DOWN_ICON}
                        tintColor={theme.textSecondary}
                        size={11}
                      />
                    </Pressable>
                  )}
                  <Pressable onPress={() => onManage(node)} hitSlop={8} style={styles.chipGear}>
                    <SymbolView name={SETTINGS_ICON} tintColor={theme.textSecondary} size={12} />
                  </Pressable>
                </>
              }
            />
          );
        })}
      </FilterRow>
      {nodes.map(
        (node) =>
          expandedIds.has(node.id) &&
          node.children.length > 0 && (
            <CollectionChipRow
              key={node.id}
              nodes={node.children}
              depth={depth + 1}
              activeId={activeId}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
              onSelect={onSelect}
              onManage={onManage}
              theme={theme}
            />
          )
      )}
    </>
  );
}

// A labelled checkbox row for the manage sheet's "Move items" options. Port
// of nons-library's CollectionSettingsModal Checkbox.
function Checkbox({
  checked,
  onChange,
  disabled = false,
  label,
  theme,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: ReactNode;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <Pressable
      onPress={() => !disabled && onChange(!checked)}
      disabled={disabled}
      style={[styles.checkboxRow, { borderColor: theme.backgroundSelected, opacity: disabled ? 0.4 : 1 }]}>
      <SymbolView
        name={checked ? CHECKBOX_ON_ICON : CHECKBOX_OFF_ICON}
        tintColor={checked ? NONS_PRIMARY : theme.textSecondary}
        size={18}
      />
      <ThemedText type="small" style={styles.checkboxLabel}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

function StatItem({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.statItem}>
      <ThemedText type="smallBold">{value}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

export default function LibraryScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { width } = useWindowDimensions();
  const [items, setItems] = useState<ShelfItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const { collections, createCollection, renameCollection, moveCollection, deleteCollection, refresh: refreshCollections } =
    useCollections();
  const { lists, createList } = useLists();
  const [ratings, setRatings] = useState<Map<number, RatingInfo>>(new Map());
  const [progressMap, setProgressMap] = useState<Map<number, ItemProgress>>(new Map());
  const [finishedDatesMap, setFinishedDatesMap] = useState<Map<number, ReadDatesInfo>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Bound to the search TextInput directly, for instant keystroke feedback;
  // `query` (debounced below) is what actually goes to the server, so typing
  // doesn't fire a request per character.
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setQuery(queryInput), 300);
    return () => clearTimeout(id);
  }, [queryInput]);

  // Empty set = no type filter (search all types) — a book/movie/series icon
  // toggle row, not the exclusive "all/book/movie/series" radio nons-library
  // uses on web.
  const [selectedTypes, setSelectedTypes] = useState<Set<MediaType>>(new Set());
  const [statusFilter, setStatusFilter] = useState<'all' | ShelfStatus>('all');
  const [ratedOnly, setRatedOnly] = useState(false);
  const [reviewedOnly, setReviewedOnly] = useState(false);
  const [collectionId, setCollectionId] = useState<number | null>(null);
  // Which top-level (and, recursively, nested) collections currently show
  // their children row underneath — see CollectionChipRow.
  const [expandedCollectionIds, setExpandedCollectionIds] = useState<Set<number>>(new Set());
  const toggleCollectionExpanded = useCallback((id: number) => {
    setExpandedCollectionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const collectionTree = useMemo(() => buildCollectionTree(collections), [collections]);
  const flattenedCollectionTree = useMemo(() => flattenCollectionTree(collectionTree), [collectionTree]);
  const [sortKey, setSortKey] = useState<SortKey>('activity');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [view, setView] = useState<'grid' | 'list'>('grid');

  // Create/manage flows for Collections and Lists — mirrors nons-library's
  // Library.tsx sidebar (a settings sheet for rename/delete opened per
  // collection/list). Unlike web (which only lets you nest a collection by
  // reparenting it after creation — subcollections are desktop-tree-only
  // there), creating one here opens a proper modal with a folder-tree parent
  // picker, so nesting can happen right at creation time on mobile too.
  const [newCollectionModalOpen, setNewCollectionModalOpen] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [newCollectionParentId, setNewCollectionParentId] = useState<number | null>(null);
  const [newCollectionBusy, setNewCollectionBusy] = useState(false);
  const [newCollectionError, setNewCollectionError] = useState<string | null>(null);
  const [managingCollection, setManagingCollection] = useState<Collection | null>(null);
  const [collectionRenameValue, setCollectionRenameValue] = useState('');
  const [collectionBusy, setCollectionBusy] = useState(false);
  const [confirmDeleteCollection, setConfirmDeleteCollection] = useState(false);
  // Folder (nesting) — where the managed collection sits in the tree. Mirrors
  // nons-library's CollectionSettingsModal "Move folder"/"Flatten" (minus its
  // desktop-only per-row "new subcollection" tree action, which has no mobile
  // equivalent on web either — nesting there happens by reparenting an
  // existing top-level collection, same as here).
  const [parentPickerOpen, setParentPickerOpen] = useState(false);
  const [folderBusy, setFolderBusy] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);

  // Move items — bulk-moves everything in the managed collection to another
  // one (existing or brand new), optionally removing/deleting the source
  // collection after. Port of nons-library's CollectionSettingsModal "Move
  // all items" section. `manageItems` is a dedicated fetch (not the possibly
  // filtered `items` list above) so the count/mutation is correct regardless
  // of whatever shelf filters happen to be active while the sheet is open.
  const [manageItems, setManageItems] = useState<{ media_id: number; collection_ids?: number[] }[] | null>(null);
  const [moveMode, setMoveMode] = useState<'existing' | 'new'>('existing');
  const [targetColId, setTargetColId] = useState<number | null>(null);
  const [newMoveColName, setNewMoveColName] = useState('');
  const [removeAfterMove, setRemoveAfterMove] = useState(true);
  const [deleteAfterMove, setDeleteAfterMove] = useState(false);
  const [moveBusy, setMoveBusy] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);

  const [creatingList, setCreatingList] = useState(false);
  const [newListTitle, setNewListTitle] = useState('');

  const openNewCollectionModal = useCallback(() => {
    setNewCollectionName('');
    setNewCollectionParentId(null);
    setNewCollectionError(null);
    setNewCollectionModalOpen(true);
  }, []);

  const commitCreateCollection = useCallback(async () => {
    const name = newCollectionName.trim();
    if (!name) {
      setNewCollectionError('Enter a name');
      return;
    }
    setNewCollectionError(null);
    setNewCollectionBusy(true);
    try {
      await createCollection(name, newCollectionParentId);
      setNewCollectionModalOpen(false);
    } catch (e) {
      setNewCollectionError(e instanceof Error ? e.message : 'Failed to create collection');
    } finally {
      setNewCollectionBusy(false);
    }
  }, [newCollectionName, newCollectionParentId, createCollection]);

  const commitCreateList = useCallback(async () => {
    const title = newListTitle.trim();
    setNewListTitle('');
    setCreatingList(false);
    if (!title) return;
    try {
      const l = await createList(title);
      router.push({ pathname: '/list/[id]', params: { id: String(l.id) } });
    } catch {
      // Creation failed — stay on the Library tab, chip list unchanged.
    }
  }, [newListTitle, createList, router]);

  const openManageCollection = useCallback((col: Collection) => {
    setManagingCollection(col);
    setCollectionRenameValue(col.name);
    setConfirmDeleteCollection(false);
    setParentPickerOpen(false);
    setFolderError(null);
    setManageItems(null);
    setMoveMode('existing');
    setTargetColId(null);
    setNewMoveColName('');
    setRemoveAfterMove(true);
    setDeleteAfterMove(false);
    setMoveError(null);
  }, []);

  const commitRenameCollection = useCallback(async () => {
    if (!managingCollection) return;
    const name = collectionRenameValue.trim();
    if (!name || name === managingCollection.name) {
      setManagingCollection(null);
      return;
    }
    setCollectionBusy(true);
    try {
      await renameCollection(managingCollection.id, name);
      setManagingCollection(null);
    } catch {
      // Leave the sheet open with the attempted value so the user can retry.
    } finally {
      setCollectionBusy(false);
    }
  }, [managingCollection, collectionRenameValue, renameCollection]);

  // Reparents the managed collection itself — nests it under parentId, or
  // moves it to top-level when parentId is null. Port of nons-library's
  // CollectionSettingsModal handleMoveFolder.
  const handleMoveFolder = useCallback(
    async (parentId: number | null) => {
      if (!managingCollection || parentId === managingCollection.parent_id) return;
      setFolderError(null);
      setFolderBusy(true);
      try {
        await moveCollection(managingCollection.id, parentId);
        setManagingCollection((prev) => (prev ? { ...prev, parent_id: parentId } : prev));
        setParentPickerOpen(false);
      } catch (e) {
        setFolderError(e instanceof Error ? e.message : 'Failed to move folder');
      } finally {
        setFolderBusy(false);
      }
    },
    [managingCollection, moveCollection]
  );

  // Un-nests every direct sub-collection by one level (promotes them to the
  // managed collection's own parent, or top-level). Non-destructive — nothing
  // is deleted, items and sub-collections keep everything they had. Port of
  // nons-library's CollectionSettingsModal handleFlatten.
  const handleFlatten = useCallback(async () => {
    if (!managingCollection) return;
    const children = collections.filter((c) => c.parent_id === managingCollection.id);
    if (children.length === 0) return;
    setFolderError(null);
    setFolderBusy(true);
    try {
      await Promise.all(children.map((c) => moveCollection(c.id, managingCollection.parent_id)));
    } catch (e) {
      setFolderError(e instanceof Error ? e.message : 'Failed to flatten');
    } finally {
      setFolderBusy(false);
    }
  }, [managingCollection, collections, moveCollection]);

  // Derived tree info for the manage sheet's Folder section — parent-picker
  // candidates (own subtree excluded, a cycle would be rejected server-side
  // anyway), direct children (for the Flatten action), the current parent's
  // display name, "Move items" target candidates (any other collection, its
  // own subtree included — unrelated to the folder-nesting concern above),
  // and how many descendants Delete would also cascade-remove.
  const managingCollectionInfo = useMemo(() => {
    if (!managingCollection) return null;
    const ownSubtree = new Set(subtreeIds(collections, managingCollection.id));
    return {
      parentCandidates: collections.filter((c) => !ownSubtree.has(c.id)),
      children: collections.filter((c) => c.parent_id === managingCollection.id),
      currentParent:
        managingCollection.parent_id != null
          ? (collections.find((c) => c.id === managingCollection.parent_id) ?? null)
          : null,
      descendantCount: ownSubtree.size - 1,
      others: collections.filter((c) => c.id !== managingCollection.id),
    };
  }, [managingCollection, collections]);

  // Fetches the managed collection's own items (media_id + their current
  // collection memberships) — a dedicated call rather than reusing the
  // (possibly filtered) `items` list above, so "Move items" sees every item
  // actually in the collection regardless of whatever shelf filters happen
  // to be active while the sheet is open. `openManageCollection` already
  // resets `manageItems` to null on open/close, so this only needs to run
  // (and populate it) while a collection is actually being managed.
  useEffect(() => {
    if (!managingCollection) return;
    let cancelled = false;
    libraryFetch(`/api/shelf?collection_id=${managingCollection.id}&limit=500`)
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((data) => {
        if (cancelled) return;
        const list = (data.items ?? []) as { media_id: number; collection_ids?: number[] }[];
        setManageItems(list.map((it) => ({ media_id: it.media_id, collection_ids: it.collection_ids })));
      })
      .catch(() => {
        if (!cancelled) setManageItems([]);
      });
    return () => {
      cancelled = true;
    };
    // Deliberately keyed by id only — refetching on every managingCollection
    // reference change (e.g. the optimistic parent_id update from a folder
    // move) would be wasted, since this collection's own item membership
    // didn't change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [managingCollection?.id]);

  const confirmDeleteCollectionNow = useCallback(async () => {
    if (!managingCollection) return;
    setCollectionBusy(true);
    try {
      await deleteCollection(managingCollection.id);
      if (collectionId === managingCollection.id) setCollectionId(null);
      setConfirmDeleteCollection(false);
      setManagingCollection(null);
    } catch {
      setConfirmDeleteCollection(false);
    } finally {
      setCollectionBusy(false);
    }
  }, [managingCollection, deleteCollection, collectionId]);

  const toggleType = useCallback((type: MediaType) => {
    setSelectedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  }, []);

  // Builds the query string for the current filters/sort — nons-library-
  // server's /api/shelf now does the filtering/sorting/pagination itself
  // (status, type — comma-separated for this screen's multi-select, collection_id,
  // q, rated_only, reviewed_only, sort, dir, limit, offset), so this screen no
  // longer fetches everything and slices client-side.
  const buildShelfParams = useCallback(
    (offset: number) => {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (selectedTypes.size > 0) params.set('type', [...selectedTypes].join(','));
      if (collectionId !== null) params.set('collection_id', String(collectionId));
      if (query.trim()) params.set('q', query.trim());
      if (ratedOnly) params.set('rated_only', '1');
      if (reviewedOnly) params.set('reviewed_only', '1');
      params.set('sort', sortKey);
      params.set('dir', sortDir);
      return params;
    },
    [statusFilter, selectedTypes, collectionId, query, ratedOnly, reviewedOnly, sortKey, sortDir]
  );

  // The first page for the current filters/sort — refetched (replacing
  // `items`) whenever any of them change. Ratings are supplementary (the
  // "Rated" filter/star display): if it fails, degrade gracefully rather
  // than blocking the whole screen. Collections/Lists are no longer fetched
  // here — they're owned by CollectionProvider/ListProvider (see
  // contexts/collection-context.tsx, contexts/list-context.tsx) and shared
  // with the media detail screen.
  const load = useCallback(async () => {
    try {
      const [shelfRes, ratingsRes] = await Promise.all([
        libraryFetch(`/api/shelf?${buildShelfParams(0)}`),
        libraryFetch('/api/ratings'),
      ]);
      if (!shelfRes.ok) throw new Error(`request failed (${shelfRes.status})`);

      // Parsed up front so the commit below is one synchronous transition —
      // an `await` inside startTransition drops everything after it back to
      // default (blocking) priority.
      const shelfData = await shelfRes.json();
      const ratingsData = ratingsRes.ok ? await ratingsRes.json() : null;

      let ratingsMap: Map<number, RatingInfo> | null = null;
      if (ratingsData) {
        ratingsMap = new Map<number, RatingInfo>();
        for (const r of ratingsData.items ?? []) {
          if (typeof r.media_id === 'number') {
            ratingsMap.set(r.media_id, {
              value: typeof r.value === 'number' ? r.value : 0,
              review: typeof r.review === 'string' ? r.review : '',
            });
          }
        }
      }

      // A full page of shelf cards is a long synchronous commit; as a
      // transition React can interrupt it to service a tab press, so the tab
      // bar stays responsive while this screen loads.
      startTransition(() => {
        setItems(shelfData.items ?? []);
        setTotal(shelfData.total ?? 0);
        if (ratingsMap) setRatings(ratingsMap);
        setError(null);
      });
    } catch {
      setError("Couldn't load your library");
    }
  }, [buildShelfParams]);

  // Moves every item in the managed collection to another one (existing or
  // brand new), then optionally removes/deletes the source collection. Port
  // of nons-library's CollectionSettingsModal handleMoveAll. `targetColId`
  // is null until the user actively picks a target, so this falls back to
  // the first other collection — same default the picker itself highlights
  // (see `effectiveTargetColId` near the render below) — rather than
  // pre-selecting it via a setState-in-effect.
  const handleMoveAll = useCallback(async () => {
    if (!managingCollection || !manageItems) return;
    setMoveError(null);
    setMoveBusy(true);
    try {
      let targetId: number | null = null;

      if (manageItems.length > 0) {
        if (moveMode === 'new') {
          const colName = newMoveColName.trim();
          if (!colName) {
            setMoveError('Enter a name for the new collection');
            setMoveBusy(false);
            return;
          }
          const col = await createCollection(colName);
          targetId = col.id;
        } else {
          const others = collections.filter((c) => c.id !== managingCollection.id);
          const effectiveTargetColId = targetColId ?? others[0]?.id ?? null;
          if (!effectiveTargetColId) {
            setMoveError('Select a target collection');
            setMoveBusy(false);
            return;
          }
          targetId = effectiveTargetColId;
        }

        await Promise.all(
          manageItems.map((it) => {
            const current = it.collection_ids ?? [];
            const withTarget = Array.from(new Set([...current, targetId!]));
            const final = removeAfterMove ? withTarget.filter((id) => id !== managingCollection.id) : withTarget;
            return collectionService.setItemCollections(it.media_id, final);
          })
        );
      }

      if (removeAfterMove && deleteAfterMove) {
        await deleteCollection(managingCollection.id);
      }

      await Promise.all([refreshCollections(), load()]);
      setManagingCollection(null);
    } catch (e) {
      setMoveError(e instanceof Error ? e.message : 'Operation failed');
    } finally {
      setMoveBusy(false);
    }
  }, [
    managingCollection,
    manageItems,
    moveMode,
    newMoveColName,
    targetColId,
    collections,
    removeAfterMove,
    deleteAfterMove,
    createCollection,
    deleteCollection,
    refreshCollections,
    load,
  ]);

  // Appends the next page — bounded to a single in-flight request at a time,
  // and to whatever `total` the last fetch reported.
  const loadMore = useCallback(async () => {
    if (loadingMore || !items || items.length >= total) return;
    setLoadingMore(true);
    try {
      const res = await libraryFetch(`/api/shelf?${buildShelfParams(items.length)}`);
      if (res.ok) {
        const data = await res.json();
        const more: ShelfItem[] = data.items ?? [];
        setItems((prev) => [...(prev ?? []), ...more]);
        setTotal(data.total ?? total);
      }
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, items, total, buildShelfParams]);

  // Header stats always reflect the whole library, not the current filter
  // view (matches nons-library's summary cards) — now that the main fetch is
  // itself filtered, these come from five lightweight count-only requests
  // (limit=1, so only .total is used) instead of counting the full items array.
  const [stats, setStats] = useState({ total: 0, books: 0, movies: 0, series: 0, rated: 0 });
  const loadStats = useCallback(async () => {
    const countOf = async (params: string) => {
      try {
        const res = await libraryFetch(`/api/shelf?limit=1&${params}`);
        if (!res.ok) return 0;
        const data = await res.json();
        return typeof data.total === 'number' ? data.total : 0;
      } catch {
        return 0;
      }
    };
    const [all, books, movies, series, rated] = await Promise.all([
      countOf(''),
      countOf('type=book'),
      countOf('type=movie'),
      countOf('type=series'),
      countOf('rated_only=1'),
    ]);
    setStats({ total: all, books, movies, series, rated });
  }, []);

  // load() is itself a dependency of this effect, and its identity changes
  // whenever a filter/sort/query changes (via buildShelfParams) — so this
  // effect doubles as "refetch page 1 whenever the active filters change",
  // no separate reset effect needed.
  useEffect(() => {
    // Wrapped in an IIFE, not called directly: react-hooks/set-state-in-effect
    // flags a setState-triggering call made straight from the effect body.
    if (isAuthenticated) {
      (async () => {
        await load();
      })();
    }
  }, [isAuthenticated, load]);

  // Stats are independent of the active filters (always the whole library),
  // so this only needs to run once per sign-in, not on every filter change.
  useEffect(() => {
    // Wrapped in an IIFE, not called directly: react-hooks/set-state-in-effect
    // flags a setState-triggering call made straight from the effect body.
    if (isAuthenticated) {
      (async () => {
        await loadStats();
      })();
    }
  }, [isAuthenticated, loadStats]);

  // Real per-item progress/dates for the list view — mirrors nons-library's
  // own effect (Library.tsx:139-171): one request per active book/series item
  // (page count or watched-episode count) and per finished item (read dates).
  // Movies are excluded from progress, same as web — there's no "page" or
  // "episode" concept for a single film, just watched/not-watched.
  //
  // Tracks which media ids have already been fetched — now that `items`
  // grows page by page (loadMore) instead of arriving all at once, this
  // effect re-runs on every appended page, and without this it would
  // needlessly re-fetch progress/dates for every item loaded so far, not
  // just the new ones. onRefresh clears both sets so a pull-to-refresh still
  // gets genuinely fresh progress.
  const fetchedProgressIds = useRef<Set<number>>(new Set());
  const fetchedDateIds = useRef<Set<number>>(new Set());
  useEffect(() => {
    if (!items) return;
    let cancelled = false;
    const active = items.filter(
      (i) =>
        i.status === 'active' &&
        (i.media.type === 'book' || i.media.type === 'series') &&
        !fetchedProgressIds.current.has(i.media_id)
    );
    const done = items.filter((i) => i.status === 'done' && !fetchedDateIds.current.has(i.media_id));
    if (active.length === 0 && done.length === 0) return;

    (async () => {
      const [progressResults, dateResults] = await Promise.all([
        Promise.all(
          active.map(async (i): Promise<[number, ItemProgress | null]> => {
            try {
              if (i.media.type === 'book') {
                const res = await libraryFetch(`/api/activity/progress?media_id=${i.media_id}`);
                if (!res.ok) return [i.media_id, null];
                const data = await res.json();
                const page = data.items?.[0]?.page ?? 0;
                if (!page) return [i.media_id, null];
                const total = i.edition?.pages ?? i.media.pages ?? 0;
                const pct =
                  total > 0 ? Math.min(100, Math.round((page / total) * 100)) : (data.items?.[0]?.progress_pct ?? 0);
                return [i.media_id, { label: total > 0 ? `page ${page}/${total}` : `page ${page}`, pct }];
              }
              const res = await libraryFetch(`/api/media/${i.media_id}/episodes`);
              if (!res.ok) return [i.media_id, null];
              const data = await res.json();
              const watched = data.watched_count ?? 0;
              if (!watched) return [i.media_id, null];
              const total = data.total ?? 0;
              const pct = total > 0 ? Math.min(100, Math.round((watched / total) * 100)) : 0;
              return [i.media_id, { label: total > 0 ? `ep ${watched}/${total}` : `ep ${watched}`, pct }];
            } catch {
              return [i.media_id, null];
            }
          })
        ),
        Promise.all(
          done.map(async (i): Promise<[number, ReadDatesInfo | null]> => {
            try {
              const res = await libraryFetch(`/api/activity/read-dates?media_id=${i.media_id}`);
              if (!res.ok) return [i.media_id, null];
              const data = await res.json();
              const finishedAt = typeof data.finished_at === 'number' ? data.finished_at : 0;
              if (!finishedAt) return [i.media_id, null];
              const startedAt = typeof data.started_at === 'number' ? data.started_at : 0;
              return [i.media_id, { startedAt, finishedAt }];
            } catch {
              return [i.media_id, null];
            }
          })
        ),
      ]);
      if (cancelled) return;

      setProgressMap((prev) => {
        const next = new Map(prev);
        for (const [id, p] of progressResults) {
          fetchedProgressIds.current.add(id);
          if (p) next.set(id, p);
        }
        return next;
      });

      setFinishedDatesMap((prev) => {
        const next = new Map(prev);
        for (const [id, d] of dateResults) {
          fetchedDateIds.current.add(id);
          if (d) next.set(id, d);
        }
        return next;
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [items]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    // Clear the "already fetched" tracking so the progress/dates effect
    // re-fetches everything fresh for whatever page comes back, instead of
    // treating previously-seen media ids as already covered.
    fetchedProgressIds.current.clear();
    fetchedDateIds.current.clear();
    await Promise.all([load(), loadStats()]);
    setRefreshing(false);
  }, [load, loadStats]);

  const horizontalPadding = Spacing.three;
  const gap = Spacing.three;
  const contentWidth = Math.min(width, MaxContentWidth);
  const columns = contentWidth >= 700 ? 4 : contentWidth >= 460 ? 3 : 2;
  const cardWidth = (contentWidth - horizontalPadding * 2 - gap * (columns - 1)) / columns;

  // The "Move items" target picker's effective selection — `targetColId` is
  // null until the user actively taps one, so this falls back to the first
  // other collection (a derived default computed at render time, rather than
  // a setState-in-effect) so a single-other-collection library doesn't force
  // an extra tap before Move becomes enabled.
  const effectiveTargetColId = targetColId ?? managingCollectionInfo?.others[0]?.id ?? null;

  // Whether "Move items" can be submitted — mirrors nons-library's
  // CollectionSettingsModal canMove.
  const canMove =
    !moveBusy &&
    manageItems !== null &&
    (manageItems.length === 0 ||
      (moveMode === 'existing' && (effectiveTargetColId !== null || (managingCollectionInfo?.others.length ?? 0) === 0)) ||
      (moveMode === 'new' && newMoveColName.trim().length > 0));

  if (!authLoading && !isAuthenticated) {
    return (
      <ThemedView style={styles.centered}>
        <SafeAreaView style={styles.centeredSafeArea}>
          <ThemedText type="subtitle">Your library</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.centerText}>
            Log in with your nons account to see what you&apos;re reading and watching.
          </ThemedText>
          <Link href="/login" asChild>
            <Pressable>
              <ThemedText type="linkPrimary">Log in</ThemedText>
            </Pressable>
          </Link>
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <FlatList
          key={`${view}-${columns}`}
          data={items ?? []}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          numColumns={view === 'grid' ? columns : 1}
          keyExtractor={(item) => String(item.id)}
          style={styles.list}
          contentContainerStyle={[
            styles.listContent,
            {
              // List rows are bordered, rounded cards now (mirroring
              // nons-library's list row), so they keep the same side inset
              // as grid view rather than going full-bleed.
              paddingHorizontal: horizontalPadding,
              paddingBottom: BottomTabInset + Spacing.three,
            },
          ]}
          columnWrapperStyle={view === 'grid' && columns > 1 ? { gap } : undefined}
          ListHeaderComponent={
            <View style={styles.toolbar}>
              <ThemedText type="subtitle" style={styles.header}>
                Library
              </ThemedText>

              <View style={styles.statsRow}>
                <StatItem label="Total" value={stats.total} />
                <StatItem label="Books" value={stats.books} />
                <StatItem label="Movies" value={stats.movies} />
                <StatItem label="Series" value={stats.series} />
                <StatItem label="Rated" value={stats.rated} />
              </View>

              <TextInput
                value={queryInput}
                onChangeText={setQueryInput}
                placeholder="Search your library"
                placeholderTextColor={theme.textSecondary}
                style={[styles.searchInput, { backgroundColor: theme.backgroundElement, color: theme.text }]}
              />

              <FilterRow wrap>
                <Chip
                  label="All"
                  selected={statusFilter === 'all'}
                  onPress={() => setStatusFilter('all')}
                  leading={
                    <SymbolView
                      name={ALL_SHELVES_ICON}
                      tintColor={statusFilter === 'all' ? theme.text : theme.textSecondary}
                      size={13}
                    />
                  }
                />
                {STATUS_OPTIONS.map((opt) => (
                  <Chip
                    key={opt.value}
                    label={opt.label}
                    selected={statusFilter === opt.value}
                    onPress={() => setStatusFilter(opt.value)}
                    leading={<View style={[styles.statusDot, { backgroundColor: STATUS_COLOR[opt.value] }]} />}
                  />
                ))}
              </FilterRow>

              <FilterRow>
                {collections.length > 0 && (
                  <Chip label="All" selected={collectionId === null} onPress={() => setCollectionId(null)} />
                )}
                {collectionTree.map((node) => {
                  const hasChildren = node.children.length > 0;
                  const expanded = expandedCollectionIds.has(node.id);
                  return (
                    <Chip
                      key={node.id}
                      label={node.name}
                      count={node.count}
                      selected={collectionId === node.id}
                      onPress={() => setCollectionId(node.id)}
                      leading={
                        <SymbolView
                          name={FOLDER_ICON}
                          tintColor={collectionId === node.id ? theme.text : theme.textSecondary}
                          size={13}
                        />
                      }
                      trailing={
                        <>
                          {/* Subfolders don't fit a flat chip row — tapping this
                              reveals them as their own row directly below,
                              indented, instead of leaving them unreachable. */}
                          {hasChildren && (
                            <Pressable
                              onPress={() => toggleCollectionExpanded(node.id)}
                              hitSlop={8}
                              style={styles.chipExpandButton}>
                              <SymbolView
                                name={expanded ? CHEVRON_UP_ICON : CHEVRON_DOWN_ICON}
                                tintColor={theme.textSecondary}
                                size={11}
                              />
                            </Pressable>
                          )}
                          <Pressable onPress={() => openManageCollection(node)} hitSlop={8} style={styles.chipGear}>
                            <SymbolView name={SETTINGS_ICON} tintColor={theme.textSecondary} size={12} />
                          </Pressable>
                        </>
                      }
                    />
                  );
                })}
                <Chip
                  label="New collection"
                  selected={false}
                  onPress={openNewCollectionModal}
                  leading={<SymbolView name={ADD_ICON} tintColor={theme.textSecondary} size={12} />}
                />
              </FilterRow>

              {/* Subfolder rows — one per expanded collection, indented one
                  step further each time it recurses into its own children. */}
              {collectionTree.map(
                (node) =>
                  expandedCollectionIds.has(node.id) &&
                  node.children.length > 0 && (
                    <CollectionChipRow
                      key={node.id}
                      nodes={node.children}
                      depth={1}
                      activeId={collectionId}
                      expandedIds={expandedCollectionIds}
                      onToggleExpand={toggleCollectionExpanded}
                      onSelect={setCollectionId}
                      onManage={openManageCollection}
                      theme={theme}
                    />
                  )
              )}

              {/* Curated public lists — separate from Collections, mirrors
                  nons-library's Lists sidebar row (Library.tsx:820-872). No
                  filter semantics here; tapping opens the list's own screen. */}
              <FilterRow>
                {lists.map((l) => (
                  <Chip
                    key={l.id}
                    label={l.title}
                    count={l.count}
                    selected={false}
                    onPress={() => router.push({ pathname: '/list/[id]', params: { id: String(l.id) } })}
                    leading={<SymbolView name={LAYERS_ICON} tintColor={theme.textSecondary} size={13} />}
                  />
                ))}
                {creatingList ? (
                  <View style={[styles.newChipInputRow, { borderColor: theme.backgroundElement }]}>
                    <TextInput
                      value={newListTitle}
                      onChangeText={setNewListTitle}
                      placeholder="List title"
                      placeholderTextColor={theme.textSecondary}
                      autoFocus
                      onSubmitEditing={commitCreateList}
                      style={[styles.newChipInput, { color: theme.text }]}
                    />
                    <Pressable onPress={commitCreateList} hitSlop={8}>
                      <SymbolView name={CHECK_ICON} tintColor={theme.text} size={14} />
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setCreatingList(false);
                        setNewListTitle('');
                      }}
                      hitSlop={8}>
                      <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={14} />
                    </Pressable>
                  </View>
                ) : (
                  <Chip
                    label="New list"
                    selected={false}
                    onPress={() => setCreatingList(true)}
                    leading={<SymbolView name={ADD_ICON} tintColor={theme.textSecondary} size={12} />}
                  />
                )}
              </FilterRow>

              {/* Book/movie/series toggle (multi-select — none selected means
                  all types) plus reviewed/rated, icon-only. Mirrors
                  nons-library's type filter + hasReview/hasRating toggles
                  (Library.tsx:637-651, 91-92), condensed to icons for a
                  phone-width toolbar. */}
              <View style={styles.iconToggleRow}>
                <IconToggle
                  icon={TYPE_SYMBOL.book}
                  selected={selectedTypes.has('book')}
                  onPress={() => toggleType('book')}
                />
                <IconToggle
                  icon={TYPE_SYMBOL.movie}
                  selected={selectedTypes.has('movie')}
                  onPress={() => toggleType('movie')}
                />
                <IconToggle
                  icon={TYPE_SYMBOL.series}
                  selected={selectedTypes.has('series')}
                  onPress={() => toggleType('series')}
                />
                <View style={[styles.iconToggleDivider, { backgroundColor: theme.backgroundElement }]} />
                <IconToggle icon={REVIEWED_ICON} selected={reviewedOnly} onPress={() => setReviewedOnly((v) => !v)} />
                <IconToggle icon={RATED_ICON} selected={ratedOnly} onPress={() => setRatedOnly((v) => !v)} />
              </View>

              <View style={styles.sortRow}>
                <Pressable
                  onPress={() => setSortMenuOpen(true)}
                  style={[styles.sortButton, { borderColor: theme.backgroundElement }]}>
                  <Text style={[styles.sortButtonText, { color: theme.text }]}>
                    {SORT_OPTIONS.find((opt) => opt.value === sortKey)?.label}
                  </Text>
                  <SymbolView name={CHEVRON_DOWN_ICON} tintColor={theme.textSecondary} size={14} />
                </Pressable>
                <Pressable
                  onPress={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  style={[styles.sortDirButton, { backgroundColor: theme.backgroundElement }]}>
                  <SymbolView
                    name={sortDir === 'asc' ? SORT_ASC_ICON : SORT_DESC_ICON}
                    tintColor={theme.text}
                    size={16}
                  />
                </Pressable>

                {/* Grid/list view toggle, matching nons-library's IoGridOutline/IoListOutline switch. */}
                <View style={[styles.viewToggleGroup, { borderColor: theme.backgroundElement }]}>
                  <Pressable
                    onPress={() => setView('grid')}
                    style={[styles.viewToggleButton, view === 'grid' && { backgroundColor: theme.backgroundSelected }]}>
                    <SymbolView
                      name={GRID_VIEW_ICON}
                      tintColor={view === 'grid' ? theme.text : theme.textSecondary}
                      size={16}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => setView('list')}
                    style={[styles.viewToggleButton, view === 'list' && { backgroundColor: theme.backgroundSelected }]}>
                    <SymbolView
                      name={LIST_VIEW_ICON}
                      tintColor={view === 'list' ? theme.text : theme.textSecondary}
                      size={16}
                    />
                  </Pressable>
                </View>
              </View>
            </View>
          }
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.text} />}
          ListEmptyComponent={
            items === null ? (
              error ? (
                <ThemedText themeColor="textSecondary" style={styles.centerText}>
                  {error}
                </ThemedText>
              ) : // Ghost cards in the shape of whichever view is active, so the
              // shelf holds its layout instead of collapsing to a text line.
              view === 'grid' ? (
                <MediaGridSkeleton count={columns * 3} cardWidth={cardWidth} />
              ) : (
                <View>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <MediaRowSkeleton key={i} />
                  ))}
                </View>
              )
            ) : items.length === 0 ? (
              <ThemedText themeColor="textSecondary" style={styles.centerText}>
                Nothing on your shelf yet.
              </ThemedText>
            ) : (
              <ThemedText themeColor="textSecondary" style={styles.centerText}>
                No items match your filters.
              </ThemedText>
            )
          }
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator style={styles.footerText} color={theme.textSecondary} />
            ) : items && items.length < total ? (
              <ThemedText themeColor="textSecondary" style={styles.footerText}>
                Showing {items.length} of {total}
              </ThemedText>
            ) : null
          }
          renderItem={({ item }) =>
            view === 'list' ? (
              <Link href={{ pathname: '/media/[id]', params: { id: String(item.media_id) } }} asChild>
                <Tappable scaleTo={0.98}>
                  <ListCard
                    item={item}
                    rating={ratings.get(item.media_id)}
                    progress={progressMap.get(item.media_id)}
                    dates={finishedDatesMap.get(item.media_id)}
                  />
                </Tappable>
              </Link>
            ) : (
              <Link href={{ pathname: '/media/[id]', params: { id: String(item.media_id) } }} asChild>
                <Tappable scaleTo={0.96} style={{ width: cardWidth }}>
                  <ThemedView type="backgroundElement" style={styles.card}>
                    <View style={styles.coverWrap}>
                      <Image
                        source={
                          item.edition?.cover_url || item.media.cover_url
                            ? { uri: item.edition?.cover_url || item.media.cover_url }
                            : undefined
                        }
                        style={[styles.cover, { backgroundColor: theme.backgroundSelected }]}
                        contentFit="cover"
                      />

                      {/* Status (top-left), e.g. "Want to read" / "Watching". */}
                      <View style={[styles.statusBadge, { backgroundColor: `${STATUS_COLOR[item.status]}d0` }]}>
                        <Text style={styles.statusBadgeText}>{statusLabel(item.status, item.media.type)}</Text>
                      </View>

                      {/* Media type (top-right). */}
                      <View style={styles.typeBadge}>
                        <SymbolView name={TYPE_SYMBOL[item.media.type]} tintColor="#ffffff" size={14} />
                      </View>

                      {item.media.year ? (
                        <View style={styles.yearBadge}>
                          <Text style={styles.yearBadgeText}>{item.media.year}</Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={styles.cardBody}>
                      <ThemedText type="smallBold" numberOfLines={2} style={styles.cardTitle}>
                        {item.edition?.title || item.media.title}
                      </ThemedText>
                      {creatorLine(item.media) && (
                        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                          {creatorLine(item.media)}
                        </ThemedText>
                      )}
                    </View>
                  </ThemedView>
                </Tappable>
              </Link>
            )
          }
        />
      </SafeAreaView>

      {/* Sort menu — a bottom sheet, matching nons-library's mobile sort
          dropdown (Library.tsx:694-713): backdrop dismiss + a row per option
          with a checkmark on the selected one. */}
      <Modal visible={sortMenuOpen} transparent animationType="slide" onRequestClose={() => setSortMenuOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setSortMenuOpen(false)} />
        <SafeAreaView style={styles.sortSheetWrap} edges={['bottom']} pointerEvents="box-none">
          <ThemedView type="backgroundElement" style={styles.sortSheet}>
            <View style={[styles.sortSheetHandle, { backgroundColor: theme.backgroundSelected }]} />
            {SORT_OPTIONS.map((opt) => (
              <Pressable
                key={opt.value}
                onPress={() => {
                  setSortKey(opt.value);
                  setSortMenuOpen(false);
                }}
                style={styles.sortSheetRow}>
                <ThemedText style={{ fontWeight: sortKey === opt.value ? '700' : '400' }}>{opt.label}</ThemedText>
                {sortKey === opt.value && <SymbolView name={CHECK_ICON} tintColor={theme.text} size={16} />}
              </Pressable>
            ))}
          </ThemedView>
        </SafeAreaView>
      </Modal>

      {/* New collection modal — name + a folder-tree parent picker, so a
          collection can be created directly under any existing one instead
          of only being reparented afterward (see "Move folder" above). */}
      <Modal
        visible={newCollectionModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setNewCollectionModalOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setNewCollectionModalOpen(false)} />
        <View style={styles.sortSheetWrap} pointerEvents="box-none">
          <ThemedView type="backgroundElement" style={[styles.sortSheet, styles.manageSheet]}>
            <View style={[styles.sortSheetHandle, { backgroundColor: theme.backgroundSelected }]} />
            <ScrollView
              style={styles.manageSheetScroll}
              contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.three }}
              keyboardShouldPersistTaps="handled">
              <View style={styles.manageSheetRow}>
                <ThemedText type="smallBold">New collection</ThemedText>
                <Pressable
                  onPress={() => setNewCollectionModalOpen(false)}
                  hitSlop={8}
                  style={styles.manageSheetCloseButton}>
                  <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
                </Pressable>
              </View>

              <View style={styles.newCollectionForm}>
                <TextInput
                  value={newCollectionName}
                  onChangeText={(v) => {
                    setNewCollectionName(v);
                    setNewCollectionError(null);
                  }}
                  placeholder="Collection name"
                  placeholderTextColor={theme.textSecondary}
                  autoFocus
                  maxLength={80}
                  onSubmitEditing={commitCreateCollection}
                  style={[styles.moveNewInput, { borderColor: theme.backgroundSelected, color: theme.text }]}
                />

                {collections.length > 0 && (
                  <View style={styles.newCollectionParentSection}>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.folderLabel}>
                      PARENT FOLDER
                    </ThemedText>
                    <View style={[styles.parentPicker, { borderColor: theme.backgroundSelected }]}>
                      <Pressable onPress={() => setNewCollectionParentId(null)} style={styles.parentPickerRow}>
                        {newCollectionParentId === null && <SymbolView name={CHECK_ICON} tintColor={theme.text} size={14} />}
                        <Text style={[styles.parentPickerText, { color: theme.text }]}>Top level</Text>
                      </Pressable>
                      {flattenedCollectionTree.map(({ node, depth }) => (
                        <Pressable
                          key={node.id}
                          onPress={() => setNewCollectionParentId(node.id)}
                          style={[styles.parentPickerRow, { paddingLeft: Spacing.three + depth * Spacing.four }]}>
                          {newCollectionParentId === node.id && <SymbolView name={CHECK_ICON} tintColor={theme.text} size={14} />}
                          <SymbolView name={FOLDER_ICON} tintColor={theme.textSecondary} size={13} />
                          <Text numberOfLines={1} style={[styles.parentPickerText, { color: theme.text, flex: 1 }]}>
                            {node.name}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}

                {newCollectionError && <Text style={styles.folderErrorText}>{newCollectionError}</Text>}

                <Pressable
                  onPress={commitCreateCollection}
                  disabled={newCollectionBusy || !newCollectionName.trim()}
                  style={[
                    styles.moveButton,
                    { backgroundColor: NONS_PRIMARY, opacity: newCollectionBusy || !newCollectionName.trim() ? 0.4 : 1 },
                  ]}>
                  <Text style={styles.moveButtonText}>{newCollectionBusy ? 'Creating…' : 'Create collection'}</Text>
                </Pressable>
              </View>
            </ScrollView>
          </ThemedView>
        </View>
      </Modal>

      {/* Collection manage sheet — rename (editable title), folder nesting
          (move folder / flatten), bulk "move items", and delete: a full port
          of nons-library's CollectionSettingsModal. Tall enough now (folder +
          move-items + delete) that the body scrolls under a fixed handle,
          rather than everything being a single non-scrolling sheet. */}
      <Modal
        visible={!!managingCollection}
        transparent
        animationType="slide"
        onRequestClose={() => setManagingCollection(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setManagingCollection(null)} />
        <View style={styles.sortSheetWrap} pointerEvents="box-none">
          <ThemedView type="backgroundElement" style={[styles.sortSheet, styles.manageSheet]}>
            <View style={[styles.sortSheetHandle, { backgroundColor: theme.backgroundSelected }]} />
            <ScrollView
              style={styles.manageSheetScroll}
              contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.three }}
              keyboardShouldPersistTaps="handled">
            <View style={styles.manageSheetRow}>
              <TextInput
                value={collectionRenameValue}
                onChangeText={setCollectionRenameValue}
                onSubmitEditing={commitRenameCollection}
                onBlur={commitRenameCollection}
                style={[styles.manageSheetInput, { color: theme.text }]}
              />
              <Pressable
                onPress={() => setManagingCollection(null)}
                hitSlop={8}
                style={styles.manageSheetCloseButton}>
                <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
              </Pressable>
            </View>

            {/* Folder — where this collection itself sits in the tree.
                Reparenting an existing collection (rather than a dedicated
                "new subcollection" action, which web only offers on its
                desktop sidebar) is how nesting happens on a phone-width UI. */}
            {managingCollection && managingCollectionInfo && (
              <>
                <View style={[styles.manageSheetDivider, { backgroundColor: theme.backgroundSelected }]} />
                <View style={styles.folderSection}>
                  <View style={styles.folderRow}>
                    <View style={styles.folderInfo}>
                      <ThemedText type="small" themeColor="textSecondary" style={styles.folderLabel}>
                        FOLDER
                      </ThemedText>
                      <View style={styles.folderValueRow}>
                        <SymbolView name={FOLDER_ICON} tintColor={theme.textSecondary} size={13} />
                        <ThemedText type="small" numberOfLines={1} style={styles.folderValueText}>
                          {managingCollectionInfo.currentParent ? managingCollectionInfo.currentParent.name : 'Top level'}
                        </ThemedText>
                      </View>
                    </View>
                    {(managingCollectionInfo.parentCandidates.length > 0 || managingCollection.parent_id !== null) && (
                      <Pressable
                        onPress={() => setParentPickerOpen((v) => !v)}
                        disabled={folderBusy}
                        style={[styles.folderMoveButton, { borderColor: theme.backgroundSelected }]}>
                        <Text style={[styles.folderMoveButtonText, { color: theme.text }]}>Move folder</Text>
                      </Pressable>
                    )}
                  </View>

                  {parentPickerOpen && (
                    <View style={[styles.parentPicker, { borderColor: theme.backgroundSelected }]}>
                      <Pressable
                        onPress={() => handleMoveFolder(null)}
                        disabled={folderBusy || managingCollection.parent_id === null}
                        style={styles.parentPickerRow}>
                        {managingCollection.parent_id === null && <SymbolView name={CHECK_ICON} tintColor={theme.text} size={14} />}
                        <Text style={[styles.parentPickerText, { color: theme.text }]}>Top level</Text>
                      </Pressable>
                      {managingCollectionInfo.parentCandidates.map((c) => (
                        <Pressable
                          key={c.id}
                          onPress={() => handleMoveFolder(c.id)}
                          disabled={folderBusy || managingCollection.parent_id === c.id}
                          style={styles.parentPickerRow}>
                          {managingCollection.parent_id === c.id && <SymbolView name={CHECK_ICON} tintColor={theme.text} size={14} />}
                          <Text numberOfLines={1} style={[styles.parentPickerText, { color: theme.text }]}>
                            {c.name}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}

                  {managingCollectionInfo.children.length > 0 && (
                    <Pressable
                      onPress={handleFlatten}
                      disabled={folderBusy}
                      style={[styles.flattenRow, { borderColor: theme.backgroundSelected }]}>
                      <View style={styles.folderInfo}>
                        <ThemedText type="small">Flatten</ThemedText>
                        <ThemedText type="small" themeColor="textSecondary" style={styles.flattenHint}>
                          Move each sub-collection up a level. Nothing is deleted.
                        </ThemedText>
                      </View>
                      <Text style={[styles.flattenButtonText, { color: theme.text }]}>Flatten</Text>
                    </Pressable>
                  )}

                  {folderError && (
                    <Text style={styles.folderErrorText}>{folderError}</Text>
                  )}
                </View>
              </>
            )}

            {/* Move items — bulk-moves everything currently in this
                collection to another one (existing or brand new), then
                optionally removes/deletes this collection. Port of
                nons-library's CollectionSettingsModal "Move all items". */}
            {managingCollection && managingCollectionInfo && (
              <>
                <View style={[styles.manageSheetDivider, { backgroundColor: theme.backgroundSelected }]} />
                <View style={styles.moveSection}>
                  <View style={styles.moveHeaderRow}>
                    <ThemedText type="small" style={styles.moveTitle}>
                      Move items
                    </ThemedText>
                    {manageItems !== null && manageItems.length > 0 && (
                      <View style={[styles.moveCountBadge, { backgroundColor: theme.backgroundSelected }]}>
                        <Text style={[styles.moveCountBadgeText, { color: theme.textSecondary }]}>{manageItems.length}</Text>
                      </View>
                    )}
                  </View>

                  <View style={[styles.moveModeRow, { backgroundColor: theme.backgroundSelected }]}>
                    {(['existing', 'new'] as const).map((mode) => (
                      <Pressable
                        key={mode}
                        onPress={() => setMoveMode(mode)}
                        style={[styles.moveModeButton, moveMode === mode && { backgroundColor: theme.backgroundElement }]}>
                        <Text
                          style={[
                            styles.moveModeButtonText,
                            { color: theme.text, fontWeight: moveMode === mode ? '700' : '500' },
                          ]}>
                          {mode === 'existing' ? 'To existing' : 'To new collection'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  {moveMode === 'existing' ? (
                    managingCollectionInfo.others.length > 0 ? (
                      <View style={[styles.parentPicker, { borderColor: theme.backgroundSelected }]}>
                        {managingCollectionInfo.others.map((c) => (
                          <Pressable
                            key={c.id}
                            onPress={() => {
                              setTargetColId(c.id);
                              setMoveError(null);
                            }}
                            style={styles.parentPickerRow}>
                            {effectiveTargetColId === c.id && <SymbolView name={CHECK_ICON} tintColor={theme.text} size={14} />}
                            <Text numberOfLines={1} style={[styles.parentPickerText, { color: theme.text, flex: 1 }]}>
                              {c.name}
                            </Text>
                            <Text style={[styles.moveTargetCount, { color: theme.textSecondary }]}>{c.count}</Text>
                          </Pressable>
                        ))}
                      </View>
                    ) : (
                      <View style={[styles.moveEmptyBox, { borderColor: theme.backgroundSelected }]}>
                        <ThemedText type="small" themeColor="textSecondary" style={styles.moveEmptyText}>
                          No other collections yet.
                        </ThemedText>
                        <Pressable onPress={() => setMoveMode('new')} hitSlop={8}>
                          <Text style={[styles.moveEmptyLink, { color: NONS_PRIMARY }]}>Create a new one</Text>
                        </Pressable>
                      </View>
                    )
                  ) : (
                    <TextInput
                      value={newMoveColName}
                      onChangeText={(v) => {
                        setNewMoveColName(v);
                        setMoveError(null);
                      }}
                      placeholder="New collection name…"
                      placeholderTextColor={theme.textSecondary}
                      maxLength={80}
                      style={[styles.moveNewInput, { borderColor: theme.backgroundSelected, color: theme.text }]}
                    />
                  )}

                  <View style={styles.moveOptions}>
                    <Checkbox
                      checked={removeAfterMove}
                      onChange={(v) => {
                        setRemoveAfterMove(v);
                        if (!v) setDeleteAfterMove(false);
                      }}
                      label={
                        <>
                          Remove from <Text style={styles.checkboxLabelBold}>&quot;{managingCollection.name}&quot;</Text> after
                          moving
                        </>
                      }
                      theme={theme}
                    />
                    <Checkbox
                      checked={deleteAfterMove && removeAfterMove}
                      onChange={setDeleteAfterMove}
                      disabled={!removeAfterMove}
                      label={
                        <>
                          Delete <Text style={styles.checkboxLabelBold}>&quot;{managingCollection.name}&quot;</Text> after moving
                        </>
                      }
                      theme={theme}
                    />
                  </View>

                  {moveError && <Text style={styles.folderErrorText}>{moveError}</Text>}

                  <Pressable
                    onPress={handleMoveAll}
                    disabled={!canMove}
                    style={[styles.moveButton, { backgroundColor: NONS_PRIMARY, opacity: canMove ? 1 : 0.4 }]}>
                    <Text style={styles.moveButtonText}>
                      {moveBusy
                        ? 'Moving…'
                        : manageItems === null
                          ? 'Loading…'
                          : manageItems.length === 0
                            ? 'Nothing to move'
                            : `Move ${manageItems.length} item${manageItems.length !== 1 ? 's' : ''}`}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}

            <View style={[styles.manageSheetDivider, { backgroundColor: theme.backgroundSelected }]} />
            <Pressable
              onPress={() => setConfirmDeleteCollection(true)}
              style={styles.deleteRow}
              disabled={collectionBusy}
              hitSlop={8}>
              <SymbolView name={TRASH_ICON} tintColor="#ff6b6b" size={16} />
              <Text style={[styles.deleteText, { color: '#ff6b6b' }]}>Delete this collection</Text>
            </Pressable>
            </ScrollView>
          </ThemedView>
        </View>
      </Modal>

      <ConfirmDialog
        visible={confirmDeleteCollection}
        title="Delete collection?"
        message={
          managingCollection
            ? managingCollectionInfo && managingCollectionInfo.descendantCount > 0
              ? `"${managingCollection.name}" and its ${managingCollectionInfo.descendantCount} sub-collection${managingCollectionInfo.descendantCount !== 1 ? 's' : ''} (nested ones included) will be removed. Items stay on your shelf.`
              : `"${managingCollection.name}" will be removed. Items stay on your shelf.`
            : undefined
        }
        confirmText="Delete"
        busy={collectionBusy}
        onConfirm={confirmDeleteCollectionNow}
        onCancel={() => setConfirmDeleteCollection(false)}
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
  list: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  listContent: {
    flexGrow: 1,
    paddingTop: Spacing.two,
  },
  header: {
    paddingBottom: Spacing.one,
  },
  centered: {
    flex: 1,
  },
  centeredSafeArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  centerText: {
    textAlign: 'center',
    paddingVertical: Spacing.four,
  },
  footerText: {
    textAlign: 'center',
    fontSize: 12,
    paddingVertical: Spacing.three,
  },
  toolbar: {
    gap: Spacing.three,
    paddingBottom: Spacing.four,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statItem: {
    alignItems: 'center',
    gap: 2,
  },
  iconToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  iconToggle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconToggleDivider: {
    width: 1,
    height: 20,
    marginHorizontal: Spacing.half,
  },
  searchInput: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 14,
  },
  chipRow: {
    gap: Spacing.two,
    paddingRight: Spacing.three,
  },
  chipWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Spacing.four,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
  },
  chipText: {
    fontSize: 13,
  },
  chipCount: {
    fontSize: 11,
    opacity: 0.7,
  },
  chipGear: {
    marginLeft: Spacing.half,
    padding: Spacing.half,
  },
  chipExpandButton: {
    marginLeft: Spacing.half,
    padding: Spacing.half,
  },
  newChipInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.four,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  newChipInput: {
    fontSize: 13,
    minWidth: 100,
  },
  manageSheet: {
    maxHeight: '82%',
  },
  manageSheetScroll: {
    paddingHorizontal: Spacing.four,
  },
  manageSheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  manageSheetInput: {
    fontSize: 18,
    fontWeight: '700',
    flex: 1,
    paddingVertical: Spacing.one,
  },
  manageSheetCloseButton: {
    padding: Spacing.one,
  },
  manageSheetDivider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: Spacing.two,
  },
  newCollectionForm: {
    gap: Spacing.three,
    paddingTop: Spacing.one,
  },
  newCollectionParentSection: {
    gap: Spacing.two,
  },
  folderSection: {
    gap: Spacing.two,
  },
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  folderInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  folderLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  folderValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  folderValueText: {
    flexShrink: 1,
  },
  folderMoveButton: {
    flexShrink: 0,
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
  },
  folderMoveButtonText: {
    fontSize: 12,
    fontWeight: '600',
  },
  parentPicker: {
    borderWidth: 1,
    borderRadius: Spacing.two,
  },
  parentPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  parentPickerText: {
    fontSize: 13,
    flexShrink: 1,
  },
  flattenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  flattenHint: {
    marginTop: 2,
  },
  flattenButtonText: {
    flexShrink: 0,
    fontSize: 12,
    fontWeight: '600',
  },
  folderErrorText: {
    color: '#ff6b6b',
    fontSize: 12,
  },
  moveSection: {
    gap: Spacing.two,
  },
  moveHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  moveTitle: {
    fontWeight: '600',
  },
  moveCountBadge: {
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 1,
  },
  moveCountBadgeText: {
    fontSize: 11,
  },
  moveModeRow: {
    flexDirection: 'row',
    borderRadius: Spacing.three,
    padding: 3,
    gap: 2,
  },
  moveModeButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Spacing.two,
  },
  moveModeButtonText: {
    fontSize: 12,
  },
  moveEmptyBox: {
    alignItems: 'center',
    gap: 2,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: Spacing.two,
    paddingVertical: Spacing.four,
  },
  moveEmptyText: {
    textAlign: 'center',
  },
  moveEmptyLink: {
    fontSize: 12,
    fontWeight: '600',
  },
  moveNewInput: {
    height: 44,
    borderWidth: 1,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    fontSize: 14,
  },
  moveTargetCount: {
    fontSize: 11,
    opacity: 0.7,
  },
  moveOptions: {
    gap: Spacing.two,
  },
  moveButton: {
    borderRadius: Spacing.three,
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  moveButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  checkboxLabel: {
    flex: 1,
  },
  checkboxLabelBold: {
    fontWeight: '700',
  },
  deleteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  deleteText: {
    fontSize: 15,
    fontWeight: '600',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  sortButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Spacing.three,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  sortButtonText: {
    fontSize: 14,
  },
  sortDirButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewToggleGroup: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: Spacing.three,
    padding: 2,
    gap: 2,
  },
  viewToggleButton: {
    width: 28,
    height: 28,
    borderRadius: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sortSheetWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  sortSheet: {
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
  },
  sortSheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: Spacing.two,
  },
  sortSheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  card: {
    borderRadius: Spacing.two,
    overflow: 'hidden',
    marginBottom: Spacing.three,
  },
  coverWrap: {
    width: '100%',
    aspectRatio: 2 / 3,
  },
  cover: {
    width: '100%',
    height: '100%',
  },
  cardBody: {
    padding: Spacing.two,
    gap: Spacing.half,
  },
  cardTitle: {
    lineHeight: 18,
  },
  statusBadge: {
    position: 'absolute',
    top: Spacing.one,
    left: Spacing.one,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
  },
  statusBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '600',
  },
  typeBadge: {
    position: 'absolute',
    top: Spacing.one,
    right: Spacing.one,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearBadge: {
    position: 'absolute',
    bottom: Spacing.one,
    right: Spacing.one,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  yearBadgeText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 10,
    fontWeight: '500',
  },
  listCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.four,
    borderRadius: Spacing.four,
    borderWidth: 1,
    padding: Spacing.three,
    marginBottom: Spacing.three,
  },
  listCoverWrap: {
    // Matches nons-library's list row cover — h-28 w-[74px] (112x74),
    // independently rounded from the outer card, not stretched to its height.
    width: 74,
    height: 112,
    borderRadius: Spacing.two,
    overflow: 'hidden',
    position: 'relative',
  },
  listCover: {
    width: '100%',
    height: '100%',
  },
  listCoverTypeBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  listCoverYearBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    borderRadius: Spacing.four,
    paddingHorizontal: 5,
    paddingVertical: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  listCoverYearBadgeText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 9,
    fontWeight: '600',
  },
  listCardBody: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  listCardDescription: {
    lineHeight: 17,
  },
  latestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  latestRowText: {
    fontSize: 11,
  },
  listStatusPill: {
    alignSelf: 'flex-start',
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.one + 2,
    paddingVertical: 1,
  },
  listStatusPillText: {
    fontSize: 10,
    fontWeight: '600',
  },
  listCardTitle: {
    lineHeight: 18,
  },
  listCardIndicators: {
    alignItems: 'flex-end',
    gap: Spacing.one,
  },
  listRatingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  listRatingText: {
    fontSize: 13,
    fontWeight: '600',
  },
  progressWrap: {
    marginTop: 4,
    gap: 3,
  },
  progressLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressLabelText: {
    fontSize: 11,
  },
  progressPctText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#3c87f7',
  },
  progressTrack: {
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: '#3c87f7',
  },
});

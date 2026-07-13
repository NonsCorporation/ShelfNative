import { Image } from 'expo-image';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import * as Sharing from 'expo-sharing';
import { useMemo, useRef, useState } from 'react';
import { Dimensions, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';

import { ShelfLogo } from '@/components/shelf-logo';
import { MediaType } from '@/lib/media';
import { fmtDuration, fmtInt, Recap } from '@/lib/recap';

const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };
const SHARE_ICON = { ios: 'square.and.arrow.up' as const, android: 'ios_share' as const, web: 'ios_share' as const };
const CHEVRON_LEFT_ICON = { ios: 'chevron.left' as const, android: 'chevron_left' as const, web: 'chevron_left' as const };
const CHEVRON_RIGHT_ICON = { ios: 'chevron.right' as const, android: 'chevron_right' as const, web: 'chevron_right' as const };
const BOOK_ICON = { ios: 'book.closed' as const, android: 'menu_book' as const, web: 'menu_book' as const };
const FILM_ICON = { ios: 'film' as const, android: 'movie' as const, web: 'movie' as const };
const TV_ICON = { ios: 'tv' as const, android: 'tv' as const, web: 'tv' as const };
const LIBRARY_ICON = { ios: 'books.vertical' as const, android: 'auto_stories' as const, web: 'auto_stories' as const };
const TIME_ICON = { ios: 'clock' as const, android: 'schedule' as const, web: 'schedule' as const };
const STAR_ICON = { ios: 'star.fill' as const, android: 'star_rate' as const, web: 'star_rate' as const };
const PERSON_ICON = { ios: 'person' as const, android: 'person' as const, web: 'person' as const };

// Fixed dark palette, matching nons-library's RecapStories.tsx, so an exported
// card looks the same regardless of the app's light/dark theme.
const BG = '#0b0b12';
const INK = '#ffffff';
const MUTED = '#9aa0ad';
const FAINT = '#3a3a45';
const PRIMARY = '#6768ab';
const TYPE_COLOR: Record<MediaType, string> = { book: '#e0a458', movie: '#7c8cff', series: '#4fd1c5' };

const CARD_W = 320;
const CARD_H = Math.round((CARD_W * 640) / 360);

function Stars({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 1 }}>
      {Array.from({ length: 5 }).map((_, i) => {
        const v = (i + 1) * 2;
        const filled = rating >= v;
        const half = rating === v - 1;
        return (
          <SymbolView
            key={i}
            name={STAR_ICON}
            tintColor={filled || half ? '#f5a623' : FAINT}
            size={size}
            style={half ? { opacity: 0.5 } : undefined}
          />
        );
      })}
    </View>
  );
}

function Cover({ url, w = 44, h = 66 }: { url?: string; w?: number; h?: number }) {
  return (
    <View style={[storyStyles.coverWrap, { width: w, height: h }]}>
      {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
    </View>
  );
}

function PersonPhoto({ url, size = 84 }: { url?: string; size?: number }) {
  return (
    <View style={[storyStyles.personPhoto, { width: size, height: size, borderRadius: size / 2 }]}>
      {url ? (
        <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <SymbolView name={PERSON_ICON} tintColor={MUTED} size={Math.round(size * 0.4)} />
      )}
    </View>
  );
}

// A smooth wave across the 10 half-star rating buckets, each point labelled
// with its count — matches nons-library's RatingWave.
function RatingWave({ counts }: { counts: number[] }) {
  const W = 260;
  const H = 110;
  const TOP_PAD = 20;
  const max = Math.max(1, ...counts.slice(1));
  const n = 10;
  const points = Array.from({ length: n }, (_, i) => {
    const value = counts[i + 1] || 0;
    const x = (i / (n - 1)) * W;
    const y = TOP_PAD + (1 - value / max) * (H - TOP_PAD);
    return { x, y, value };
  });
  let linePath = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const midX = (p0.x + p1.x) / 2;
    linePath += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  const areaPath = `${linePath} L ${points[n - 1].x} ${H} L ${points[0].x} ${H} Z`;

  return (
    <Svg width={W} height={H + 20} viewBox={`0 0 ${W} ${H + 20}`}>
      <Defs>
        <LinearGradient id="recapWaveFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={PRIMARY} stopOpacity={0.55} />
          <Stop offset="100%" stopColor={PRIMARY} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={areaPath} fill="url(#recapWaveFill)" />
      <Path d={linePath} fill="none" stroke={PRIMARY} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      {points.map((p, i) => (
        <View key={i}>
          <Circle cx={p.x} cy={p.y} r={3} fill={PRIMARY} />
          <SvgText x={p.x} y={p.y - 9} fontSize={9} fontWeight="700" fill={INK} textAnchor="middle">
            {p.value}
          </SvgText>
          <SvgText x={p.x} y={H + 15} fontSize={9} fill={MUTED} textAnchor="middle">
            {((i + 1) / 2).toFixed(1)}
          </SvgText>
        </View>
      ))}
    </Svg>
  );
}

function StatRow({ icon, value, label, color }: { icon: SymbolViewProps['name']; value: string | number; label: string; color: string }) {
  return (
    <View style={storyStyles.statRow}>
      <View style={[storyStyles.statRowIcon, { backgroundColor: `${color}33` }]}>
        <SymbolView name={icon} tintColor={color} size={16} />
      </View>
      <Text style={storyStyles.statRowValue}>{value}</Text>
      <Text style={storyStyles.statRowLabel}>{label}</Text>
    </View>
  );
}

function Slide({ children, footer }: { children: React.ReactNode; footer: string }) {
  return (
    <View style={storyStyles.slide}>
      <View style={storyStyles.slideBody}>{children}</View>
      <View style={storyStyles.slideFooter}>
        <View style={storyStyles.slideFooterBrand}>
          <ShelfLogo size={14} color={INK} />
          <Text style={storyStyles.slideFooterWordmark}>shelf.nonsapp.com</Text>
        </View>
        <Text style={storyStyles.slideFooterLabel}>{footer}</Text>
      </View>
    </View>
  );
}

type StorySlide = { key: string; render: () => React.ReactNode };

function buildSlides(r: Recap, label: string, userName?: string, authorPhotoUrl?: string): StorySlide[] {
  const slides: StorySlide[] = [];

  slides.push({
    key: 'intro',
    render: () => (
      <Slide footer={label}>
        <View style={{ flex: 1, justifyContent: 'center', gap: 24 }}>
          <View>
            <Text style={storyStyles.eyebrow}>{label}</Text>
            <Text style={storyStyles.introTitle}>{userName ? `${userName}'s recap` : 'Your recap'}</Text>
            <Text style={storyStyles.introTotal}>{r.counts.total}</Text>
            <Text style={storyStyles.introSub}>finished</Text>
          </View>
          <View style={{ gap: 12 }}>
            {r.counts.books > 0 && <StatRow icon={BOOK_ICON} value={r.counts.books} label="books" color={TYPE_COLOR.book} />}
            {r.counts.movies > 0 && <StatRow icon={FILM_ICON} value={r.counts.movies} label="movies" color={TYPE_COLOR.movie} />}
            {r.counts.series > 0 && <StatRow icon={TV_ICON} value={r.counts.series} label="series" color={TYPE_COLOR.series} />}
            {r.pages > 0 && <StatRow icon={LIBRARY_ICON} value={fmtInt(r.pages)} label="pages" color="#c2557a" />}
            {r.minutes > 0 && <StatRow icon={TIME_ICON} value={fmtDuration(r.minutes)} label="time spent" color="#4fd1c5" />}
          </View>
        </View>
      </Slide>
    ),
  });

  if (r.authors.length) {
    const top = r.authors[0];
    slides.push({
      key: 'author',
      render: () => (
        <Slide footer={label}>
          <Text style={storyStyles.sectionTitle}>Most-read author</Text>
          <View style={{ marginBottom: 18 }}>
            <PersonPhoto url={authorPhotoUrl} size={92} />
          </View>
          <Text style={storyStyles.authorName}>{top.name}</Text>
          <Text style={storyStyles.authorCount}>{top.count} finished</Text>
          {r.authors.length > 1 && (
            <View style={{ marginTop: 20, gap: 8 }}>
              {r.authors.slice(1, 5).map((a) => (
                <View key={a.name} style={storyStyles.authorOtherRow}>
                  <Text style={storyStyles.authorOtherName}>{a.name}</Text>
                  <Text style={storyStyles.authorOtherCount}>{a.count}</Text>
                </View>
              ))}
            </View>
          )}
        </Slide>
      ),
    });
  }

  if (r.topRated.length) {
    slides.push({
      key: 'toprated',
      render: () => (
        <Slide footer={label}>
          <Text style={storyStyles.sectionTitle}>Top rated</Text>
          <View style={{ gap: 12 }}>
            {r.topRated.map((i) => (
              <View key={i.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Cover url={i.coverUrl} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={storyStyles.topRatedTitle}>
                    {i.title}
                  </Text>
                  <Text numberOfLines={1} style={storyStyles.topRatedAuthor}>
                    {i.author}
                  </Text>
                  <Stars rating={i.rating || 0} />
                </View>
              </View>
            ))}
          </View>
        </Slide>
      ),
    });
  }

  if (r.ratedCount) {
    slides.push({
      key: 'ratings',
      render: () => (
        <Slide footer={label}>
          <Text style={storyStyles.sectionTitle}>Ratings</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginBottom: 8 }}>
            <Text style={storyStyles.ratingsAvg}>{r.avgRating.toFixed(2)}</Text>
            <Text style={storyStyles.ratingsAvgLabel}>avg</Text>
          </View>
          <RatingWave counts={r.ratingCounts} />
          {r.reviewCount > 0 && (
            <Text style={storyStyles.reviewsWritten}>
              Reviews written <Text style={{ color: INK, fontWeight: '700' }}>{r.reviewCount}</Text>
            </Text>
          )}
        </Slide>
      ),
    });
  }

  if (r.items.length) {
    const PER_PAGE = 12;
    const pageCount = Math.ceil(r.items.length / PER_PAGE);
    for (let p = 0; p < pageCount; p++) {
      const chunk = r.items.slice(p * PER_PAGE, (p + 1) * PER_PAGE);
      slides.push({
        key: `list-${p}`,
        render: () => (
          <Slide footer={label}>
            <Text style={storyStyles.sectionTitle}>
              Everything{pageCount > 1 ? <Text style={{ color: MUTED, fontWeight: '600' }}> {p + 1}/{pageCount}</Text> : null}
            </Text>
            <View style={storyStyles.grid}>
              {chunk.map((i) => (
                <View key={i.id} style={storyStyles.gridItem}>
                  <Cover url={i.coverUrl} w={64} h={96} />
                  {typeof i.rating === 'number' && i.rating > 0 ? (
                    <Text style={storyStyles.gridRating}>★ {(i.rating / 2).toFixed(1)}</Text>
                  ) : (
                    <Text style={storyStyles.gridRatingEmpty}>—</Text>
                  )}
                </View>
              ))}
            </View>
          </Slide>
        ),
      });
    }
  }

  return slides;
}

export function RecapStories({
  open,
  onClose,
  recap,
  label,
  userName,
  authorPhotoUrl,
}: {
  open: boolean;
  onClose: () => void;
  recap: Recap;
  label: string;
  userName?: string;
  authorPhotoUrl?: string;
}) {
  const slides = useMemo(() => buildSlides(recap, label, userName, authorPhotoUrl), [recap, label, userName, authorPhotoUrl]);
  const nodes = useRef<(View | null)[]>([]);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const screenWidth = Dimensions.get('window').width;

  const saveOne = async (i: number) => {
    const node = nodes.current[i];
    if (!node) return;
    setBusy(true);
    try {
      const uri = await captureRef(node, { format: 'png', quality: 1 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png' });
      }
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose} presentationStyle="overFullScreen">
      <View style={storyStyles.overlay}>
        <View style={storyStyles.toolbar}>
          <Text style={storyStyles.toolbarTitle}>
            Recap <Text style={{ color: 'rgba(255,255,255,0.6)' }}>· {label}</Text>
          </Text>
          <Pressable onPress={onClose} style={storyStyles.toolbarButton} hitSlop={8}>
            <SymbolView name={CLOSE_ICON} tintColor="#ffffff" size={18} />
          </Pressable>
        </View>

        <View style={storyStyles.progressRow}>
          {slides.map((s, i) => (
            <View key={s.key} style={storyStyles.progressTrack}>
              <View style={[storyStyles.progressFill, { width: i <= active ? '100%' : '0%' }]} />
            </View>
          ))}
        </View>

        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ alignItems: 'center' }}
          onMomentumScrollEnd={(e) => setActive(Math.round(e.nativeEvent.contentOffset.x / screenWidth))}
          style={{ flex: 1 }}>
          {slides.map((s, i) => (
            <View key={s.key} style={{ width: screenWidth, alignItems: 'center', justifyContent: 'center' }}>
              <View style={storyStyles.cardShadowWrap}>
                <View ref={(el) => { nodes.current[i] = el; }} style={{ width: CARD_W, height: CARD_H, borderRadius: 22, overflow: 'hidden' }}>
                  {s.render()}
                </View>
              </View>
              <Pressable onPress={() => saveOne(i)} disabled={busy} style={storyStyles.shareButton} hitSlop={8}>
                <SymbolView name={SHARE_ICON} tintColor="#ffffff" size={16} />
                <Text style={storyStyles.shareButtonText}>{busy ? 'Saving…' : 'Share this card'}</Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>

        <View style={storyStyles.navRow}>
          <Pressable
            onPress={() => setActive((a) => Math.max(0, a - 1))}
            disabled={active === 0}
            style={[storyStyles.navButton, active === 0 && { opacity: 0.3 }]}>
            <SymbolView name={CHEVRON_LEFT_ICON} tintColor="#ffffff" size={18} />
          </Pressable>
          <Text style={storyStyles.navCounter}>
            {active + 1} / {slides.length}
          </Text>
          <Pressable
            onPress={() => setActive((a) => Math.min(slides.length - 1, a + 1))}
            disabled={active === slides.length - 1}
            style={[storyStyles.navButton, active === slides.length - 1 && { opacity: 0.3 }]}>
            <SymbolView name={CHEVRON_RIGHT_ICON} tintColor="#ffffff" size={18} />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const storyStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 56,
    paddingBottom: 8,
  },
  toolbarTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  toolbarButton: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 999,
    padding: 8,
  },
  progressRow: {
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  progressTrack: {
    flex: 1,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#ffffff',
  },
  cardShadowWrap: {
    borderRadius: 22,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  shareButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    paddingVertical: 16,
  },
  navButton: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 999,
    padding: 12,
  },
  navCounter: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
  },
  slide: {
    width: CARD_W,
    height: CARD_H,
    backgroundColor: BG,
    padding: 22,
  },
  slideBody: {
    flex: 1,
    minHeight: 0,
  },
  slideFooter: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  slideFooterBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  slideFooterWordmark: {
    color: INK,
    fontSize: 8,
    fontWeight: '300',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  slideFooterLabel: {
    color: MUTED,
    fontSize: 10,
  },
  eyebrow: {
    color: MUTED,
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
  introTitle: {
    color: INK,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 4,
    marginBottom: 12,
  },
  introTotal: {
    color: INK,
    fontSize: 52,
    fontWeight: '900',
    lineHeight: 54,
  },
  introSub: {
    color: MUTED,
    fontSize: 14,
    marginTop: 2,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statRowIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statRowValue: {
    color: INK,
    fontSize: 22,
    fontWeight: '800',
  },
  statRowLabel: {
    color: MUTED,
    fontSize: 12,
  },
  sectionTitle: {
    color: INK,
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 16,
  },
  coverWrap: {
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: '#1a1a24',
  },
  personPhoto: {
    backgroundColor: FAINT,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  authorName: {
    color: INK,
    fontSize: 24,
    fontWeight: '800',
  },
  authorCount: {
    color: MUTED,
    fontSize: 13,
    marginTop: 4,
  },
  authorOtherRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  authorOtherName: {
    color: INK,
    fontSize: 13,
  },
  authorOtherCount: {
    color: MUTED,
    fontSize: 13,
  },
  topRatedTitle: {
    color: INK,
    fontSize: 13,
    fontWeight: '700',
  },
  topRatedAuthor: {
    color: MUTED,
    fontSize: 11,
    marginTop: 1,
    marginBottom: 3,
  },
  ratingsAvg: {
    color: INK,
    fontSize: 34,
    fontWeight: '900',
  },
  ratingsAvgLabel: {
    color: MUTED,
    fontSize: 13,
    fontWeight: '600',
  },
  reviewsWritten: {
    color: MUTED,
    fontSize: 12,
    marginTop: 14,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  gridItem: {
    width: '22%',
    alignItems: 'center',
    gap: 3,
  },
  gridRating: {
    fontSize: 10,
    fontWeight: '700',
    color: PRIMARY,
  },
  gridRatingEmpty: {
    fontSize: 10,
    color: MUTED,
  },
});

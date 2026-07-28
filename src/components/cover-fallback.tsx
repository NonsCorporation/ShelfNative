import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

// Deterministic hue from a string, so an item with no cover always gets the
// same generated placeholder colour rather than a new one on every render.
// Port of nons-library's Statistics.tsx hashHue.
export function hashHue(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % 360;
}

// OpenLibrary (and some other hosts) answer 200 OK with a 1x1 placeholder gif
// for ISBNs that have no real cover, rather than a 404 — so anything this
// small counts as "no cover" too. Same threshold web uses; exported so callers
// that load their own <Image> can apply it in onLoad.
export const MIN_COVER_DIM = 4;

// The generated stand-in for a missing/broken cover: a colour field seeded
// from title+author, with the author small along the top and the title set
// large and centred. Port of nons-library's FinishedCover fallback branch, so
// a coverless item reads the same here as it does on web.
//
// This is the placeholder only — callers decide when to show it (no image
// url, onError, or an image that decoded smaller than MIN_COVER_DIM), which
// keeps it usable behind whichever image component the caller already uses.
export function CoverFallback({
  title,
  author,
  style,
}: {
  title?: string;
  author?: string;
  /** Positioning/sizing from the caller — e.g. StyleSheet.absoluteFill when
   *  layered inside an existing cover box. */
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[styles.fill, { backgroundColor: `hsl(${hashHue(`${title ?? ''}${author ?? ''}`)}, 22%, 15%)` }, style]}>
      {author ? (
        <Text numberOfLines={1} style={styles.author}>
          {author}
        </Text>
      ) : (
        <View />
      )}
      <Text numberOfLines={4} style={styles.title}>
        {title}
      </Text>
      {/* Balances the author row so the title stays optically centred whether
          or not there's an author — same trailing spacer web uses. */}
      <View />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 6,
  },
  author: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 9,
  },
  title: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    lineHeight: 12,
    textAlign: 'center',
  },
});

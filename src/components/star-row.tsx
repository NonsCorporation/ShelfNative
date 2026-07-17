import { SymbolView } from 'expo-symbols';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { StarIcon } from '@/components/star-icon';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { NONS_PRIMARY } from '@/lib/media';

const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };

// Gap between stars, relative to star size — matches "Your review"'s
// editable row (28px cell / 22px star = 6px gap ⇒ ~0.27x). Applied to both
// rows so every place that shows all five stars reads with the same
// relative spacing, whatever size it renders at.
const STAR_GAP_RATIO = 6 / 22;

// How full star `i` (0-indexed) should read for a 0-10 rating value, at
// half-star steps.
export function starFraction(value: number, i: number): number {
  const starValue = (i + 1) * 2;
  if (value >= starValue) return 1;
  if (value === starValue - 1) return 0.5;
  return 0;
}

// A single star: an outline star as the base (always visible), with a
// filled star clipped to the left `fraction` of its width laid on top —
// this is what gives half-stars a true stroked-outline right half instead
// of a dimmed filled glyph.
function StarCell({ fraction, size, theme }: { fraction: number; size: number; theme: ReturnType<typeof useTheme> }) {
  return (
    <View style={{ width: size, height: size }}>
      <StarIcon size={size} color={theme.textSecondary} filled={false} />
      {fraction > 0 && (
        <View style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: size * fraction, overflow: 'hidden' }}>
          <StarIcon size={size} color={NONS_PRIMARY} filled />
        </View>
      )}
    </View>
  );
}

// Read-only five-star row at half-star steps from a 0-10 value. Shared by
// activity-card.tsx (feed) and media/[id].tsx (Friends/Community reviews).
export function StarRow({ value, size = 12 }: { value: number; size?: number }) {
  const theme = useTheme();
  return (
    <View style={[styles.starRow, { gap: size * STAR_GAP_RATIO }]}>
      {[0, 1, 2, 3, 4].map((i) => (
        <StarCell key={i} fraction={starFraction(value, i)} size={size} theme={theme} />
      ))}
    </View>
  );
}

// Editable five-star row at half-star steps — mirrors nons-library's
// StarsSelector.tsx (each star split into a left/right tap zone for
// half/full increments). Shared by finish-sheet.tsx and media/[id].tsx's
// review editor.
export function EditableStarRow({
  value,
  onChange,
  onClear,
  starSize = 22,
  cellSize = starSize * (1 + STAR_GAP_RATIO),
  style,
}: {
  value: number;
  onChange: (value: number) => void;
  onClear?: () => void;
  starSize?: number;
  cellSize?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.editableRatingRow, style]}>
      <View style={styles.editableStarsGroup}>
        {[0, 1, 2, 3, 4].map((i) => (
          <View key={i} style={[styles.editableStarCell, { width: cellSize, height: cellSize }]}>
            <StarCell fraction={starFraction(value, i)} size={starSize} theme={theme} />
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

const styles = StyleSheet.create({
  starRow: {
    flexDirection: 'row',
    gap: 1,
  },
  editableRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  editableStarsGroup: {
    flexDirection: 'row',
  },
  editableStarCell: {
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
});

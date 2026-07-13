import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { NONS_PRIMARY } from '@/lib/media';

const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };
const CHEVRON_LEFT = { ios: 'chevron.left' as const, android: 'chevron_left' as const, web: 'chevron_left' as const };
const CHEVRON_RIGHT = { ios: 'chevron.right' as const, android: 'chevron_right' as const, web: 'chevron_right' as const };
const CALENDAR_ICON = { ios: 'calendar' as const, android: 'calendar_today' as const, web: 'calendar_today' as const };

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// Monday-first day-of-week (0=Mon … 6=Sun).
function dow(d: Date): number {
  return (d.getUTCDay() + 6) % 7;
}

function toUnix(d: Date): number {
  return Math.floor(d.getTime() / 1000);
}

// Base year for the year-grid view: the nearest multiple of 12 below `year` —
// matches nons-library's DatePicker.tsx yearGridBase.
function yearGridBase(y: number): number {
  return Math.floor(y / 12) * 12;
}

type Props = {
  label: string;
  // Unix seconds, or undefined/0 for "unset".
  value?: number;
  onChange: (value: number | undefined) => void;
  min?: number;
  max?: number;
};

// A compact calendar-grid date picker — mirrors nons-library's
// DatePicker.tsx (month nav, day grid, "Today" quick-jump, a clear button
// once a value is set), rebuilt with plain RN primitives rather than a
// native date-picker dependency, matching this codebase's hand-rolled-modal
// convention (see media/[id].tsx's status/progress sheets).
export default function DateField({ label, value, onChange, min, max }: Props) {
  const theme = useTheme();
  const selected = value ? new Date(value * 1000) : null;
  const today = new Date();
  const todayYmd = ymd(today);

  const [open, setOpen] = useState(false);
  // 'days' is the normal month grid; 'years' is the tap-the-header year
  // picker (12 years per block) — matches nons-library's DatePicker.tsx.
  const [view, setView] = useState<'days' | 'years'>('days');
  const [year, setYear] = useState(selected?.getUTCFullYear() ?? today.getUTCFullYear());
  const [month, setMonth] = useState(selected?.getUTCMonth() ?? today.getUTCMonth());
  const [yearBase, setYearBase] = useState(() => yearGridBase(selected?.getUTCFullYear() ?? today.getUTCFullYear()));

  const openPicker = () => {
    const y = selected?.getUTCFullYear() ?? today.getUTCFullYear();
    setYear(y);
    setMonth(selected?.getUTCMonth() ?? today.getUTCMonth());
    setYearBase(yearGridBase(y));
    setView('days');
    setOpen(true);
  };

  const prevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else setMonth((m) => m - 1);
  };
  const nextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else setMonth((m) => m + 1);
  };

  const openYearView = () => {
    setYearBase(yearGridBase(year));
    setView('years');
  };
  const prevYearBlock = () => setYearBase((b) => b - 12);
  const nextYearBlock = () => setYearBase((b) => b + 12);
  const pickYear = (y: number) => {
    setYear(y);
    setView('days');
  };

  const select = (d: Date) => {
    onChange(toUnix(d));
    setOpen(false);
    setView('days');
  };

  const firstDay = new Date(Date.UTC(year, month, 1));
  const offset = dow(firstDay);
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (Date | null)[] = [
    ...Array(offset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(Date.UTC(year, month, i + 1))),
  ];

  function isDisabled(d: Date): boolean {
    const t = d.getTime();
    if (min && t < min * 1000) return true;
    if (max && t > max * 1000) return true;
    return false;
  }

  const displayValue = selected
    ? selected.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    : null;

  return (
    <View style={styles.wrap}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
        {label}
      </ThemedText>
      <Pressable
        onPress={openPicker}
        style={[styles.trigger, { borderColor: theme.backgroundSelected, backgroundColor: theme.backgroundSelected }]}>
        <SymbolView name={CALENDAR_ICON} tintColor={theme.textSecondary} size={14} />
        <Text style={[styles.triggerText, { color: displayValue ? theme.text : theme.textSecondary }]}>
          {displayValue ?? '—'}
        </Text>
        {value ? (
          <Pressable onPress={() => onChange(undefined)} hitSlop={8}>
            <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={14} />
          </Pressable>
        ) : null}
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
        <SafeAreaView style={styles.centerWrap} edges={['bottom']} pointerEvents="box-none">
          <ThemedView type="backgroundElement" style={styles.panel}>
            {view === 'days' ? (
              <>
                <View style={styles.navRow}>
                  <Pressable onPress={prevMonth} hitSlop={8}>
                    <SymbolView name={CHEVRON_LEFT} tintColor={theme.textSecondary} size={16} />
                  </Pressable>
                  <Pressable onPress={openYearView} hitSlop={8}>
                    <ThemedText type="smallBold" style={styles.navLabel}>
                      {MONTHS[month]} {year}
                    </ThemedText>
                  </Pressable>
                  <Pressable onPress={nextMonth} hitSlop={8}>
                    <SymbolView name={CHEVRON_RIGHT} tintColor={theme.textSecondary} size={16} />
                  </Pressable>
                </View>

                <View style={styles.dowRow}>
                  {DAYS.map((d) => (
                    <Text key={d} style={[styles.dowText, { color: theme.textSecondary }]}>
                      {d}
                    </Text>
                  ))}
                </View>

                <View style={styles.grid}>
                  {cells.map((d, i) => {
                    if (!d) return <View key={i} style={styles.cell} />;
                    const isSelected = selected && ymd(d) === ymd(selected);
                    const isToday = ymd(d) === todayYmd;
                    const disabled = isDisabled(d);
                    return (
                      <Pressable
                        key={i}
                        disabled={disabled}
                        onPress={() => select(d)}
                        style={[
                          styles.cell,
                          styles.dayCell,
                          isSelected && { backgroundColor: `${NONS_PRIMARY}33` },
                          !isSelected && isToday && { borderWidth: 1, borderColor: theme.backgroundSelected },
                        ]}>
                        <Text
                          style={[
                            styles.dayText,
                            { color: disabled ? theme.textSecondary : theme.text, opacity: disabled ? 0.35 : 1 },
                          ]}>
                          {d.getUTCDate()}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable
                  onPress={() =>
                    select(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())))
                  }
                  style={styles.todayButton}>
                  <Text style={{ color: NONS_PRIMARY, fontSize: 12, fontWeight: '600' }}>Today</Text>
                </Pressable>
              </>
            ) : (
              <>
                <View style={styles.navRow}>
                  <Pressable onPress={prevYearBlock} hitSlop={8}>
                    <SymbolView name={CHEVRON_LEFT} tintColor={theme.textSecondary} size={16} />
                  </Pressable>
                  <ThemedText type="smallBold" style={styles.navLabel}>
                    {yearBase} – {yearBase + 11}
                  </ThemedText>
                  <Pressable onPress={nextYearBlock} hitSlop={8}>
                    <SymbolView name={CHEVRON_RIGHT} tintColor={theme.textSecondary} size={16} />
                  </Pressable>
                </View>

                <View style={styles.yearGrid}>
                  {Array.from({ length: 12 }, (_, i) => yearBase + i).map((y) => {
                    const isCurrent = y === year;
                    const isThisYear = y === today.getUTCFullYear();
                    return (
                      <Pressable
                        key={y}
                        onPress={() => pickYear(y)}
                        style={[
                          styles.yearCell,
                          isCurrent && { backgroundColor: `${NONS_PRIMARY}33` },
                          !isCurrent && isThisYear && { borderWidth: 1, borderColor: theme.backgroundSelected },
                        ]}>
                        <Text style={[styles.yearText, { color: theme.text }]}>{y}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}
          </ThemedView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const CELL_SIZE = 34;

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
  },
  label: {
    marginBottom: Spacing.one,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Spacing.two,
    borderWidth: 1,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
  },
  triggerText: {
    flex: 1,
    fontSize: 13,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  centerWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: {
    width: 280,
    borderRadius: Spacing.three,
    padding: Spacing.three,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.two,
  },
  navLabel: {
    flex: 1,
    textAlign: 'center',
  },
  dowRow: {
    flexDirection: 'row',
  },
  dowText: {
    width: CELL_SIZE,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCell: {
    borderRadius: CELL_SIZE / 2,
  },
  dayText: {
    fontSize: 13,
    fontWeight: '500',
  },
  todayButton: {
    alignSelf: 'center',
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
  },
  yearGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  yearCell: {
    width: '31%',
    paddingVertical: Spacing.two,
    marginBottom: Spacing.two,
    borderRadius: Spacing.two,
    alignItems: 'center',
  },
  yearText: {
    fontSize: 13,
    fontWeight: '500',
  },
});

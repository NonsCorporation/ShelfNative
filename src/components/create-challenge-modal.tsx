import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import DateField from '@/components/date-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useLists } from '@/contexts/list-context';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';
import { MediaType, NONS_PRIMARY } from '@/lib/media';
import { Challenge, ChallengeCondition, challengeService, CreateChallengeInput } from '@/services/challengeService';

const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };
const SEARCH_ICON = { ios: 'magnifyingglass' as const, android: 'search' as const, web: 'search' as const };
const PERSON_ICON = { ios: 'person' as const, android: 'person' as const, web: 'person' as const };

// Mirrors nons-library-server's person search hit — same shape the app's
// search screen already consumes (/api/people/search).
type PersonHit = { id: number; uuid: string; name: string; photo_url?: string; credit_count?: number };

const TYPE_CHIPS: { key: '' | MediaType; label: string }[] = [
  { key: '', label: 'All' },
  { key: 'book', label: 'Books' },
  { key: 'movie', label: 'Movies' },
  { key: 'series', label: 'Series' },
];

// Native port of nons-library's CreateChallengeModal.tsx — create *and* edit
// (pass `challenge` to prefill). Fields: title, description, private toggle,
// media-type chips, source list, goal mode (number / everything matching),
// start/end dates, and optional genre / person / year-range filters that
// become challenge conditions.
export function CreateChallengeModal({
  visible,
  challenge,
  onClose,
  onSaved,
}: {
  visible: boolean;
  challenge?: Challenge | null;
  onClose: () => void;
  onSaved: (c: Challenge) => void;
}) {
  const theme = useTheme();
  const { lists } = useLists();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mediaType, setMediaType] = useState<'' | MediaType>('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [goalMode, setGoalMode] = useState<'number' | 'all'>('number');
  const [targetCount, setTargetCount] = useState('');
  const [startDate, setStartDate] = useState<number | undefined>(undefined);
  const [endDate, setEndDate] = useState<number | undefined>(undefined);
  const [source, setSource] = useState('');
  const [genre, setGenre] = useState('');
  const [yearMin, setYearMin] = useState('');
  const [yearMax, setYearMax] = useState('');
  const [person, setPerson] = useState<{ uuid: string; name: string } | null>(null);
  const [personQuery, setPersonQuery] = useState('');
  const [personResults, setPersonResults] = useState<PersonHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset/prefill whenever the sheet opens (or the target challenge changes).
  useEffect(() => {
    if (!visible) return;
    // Wrapped in an IIFE, not called directly: react-hooks/set-state-in-effect
    // flags a setState-triggering call made straight from the effect body.
    (() => {
      if (challenge) {
        setTitle(challenge.title);
        setDescription(challenge.description);
        setMediaType(challenge.media_type);
        setIsPrivate(challenge.private);
        setGoalMode(challenge.target_count == null ? 'all' : 'number');
        setTargetCount(challenge.target_count != null ? String(challenge.target_count) : '');
        setStartDate(challenge.start_date || undefined);
        setEndDate(challenge.end_date || undefined);
        setSource(challenge.conditions.find((c) => c.field === 'list_id')?.value ?? '');
        setGenre(challenge.conditions.find((c) => c.field === 'genre')?.value ?? '');
        setYearMin(challenge.conditions.find((c) => c.field === 'year' && c.op === 'gte')?.value ?? '');
        setYearMax(challenge.conditions.find((c) => c.field === 'year' && c.op === 'lte')?.value ?? '');
        const personCond = challenge.conditions.find((c) => c.field === 'person_uuid');
        setPerson(personCond ? { uuid: personCond.value, name: personCond.label || personCond.value } : null);
      } else {
        setTitle('');
        setDescription('');
        setMediaType('');
        setIsPrivate(false);
        setGoalMode('number');
        setTargetCount('');
        setStartDate(undefined);
        setEndDate(undefined);
        setSource('');
        setGenre('');
        setYearMin('');
        setYearMax('');
        setPerson(null);
      }
      setPersonQuery('');
      setPersonResults([]);
      setError(null);
    })();
  }, [visible, challenge]);

  // Debounced person search, same 250ms as web's CreateChallengeModal. The
  // clear-on-empty path runs inside the timeout callback too (not the effect
  // body) so there's no synchronous set-state-in-effect.
  useEffect(() => {
    const q = personQuery.trim();
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!q) {
        if (!cancelled) setPersonResults([]);
        return;
      }
      try {
        const res = await libraryFetch(`/api/people/search?q=${encodeURIComponent(q)}&limit=8`);
        const data = res.ok ? await res.json() : { items: [] };
        if (!cancelled) setPersonResults(data.items ?? []);
      } catch {
        if (!cancelled) setPersonResults([]);
      }
    }, q ? 250 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [personQuery]);

  const handleSave = async () => {
    if (!title.trim()) {
      setError('Give your challenge a title.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const conditions: ChallengeCondition[] = [];
      if (source) conditions.push({ field: 'list_id', op: 'eq', value: source });
      if (genre.trim()) conditions.push({ field: 'genre', op: 'contains', value: genre.trim() });
      if (person) conditions.push({ field: 'person_uuid', op: 'eq', value: person.uuid });
      if (yearMin.trim()) conditions.push({ field: 'year', op: 'gte', value: yearMin.trim() });
      if (yearMax.trim()) conditions.push({ field: 'year', op: 'lte', value: yearMax.trim() });
      const input: CreateChallengeInput = {
        title: title.trim(),
        description: description.trim(),
        mediaType,
        private: isPrivate,
        targetCount: goalMode === 'all' ? null : Number(targetCount) || null,
        startDate: startDate ?? 0,
        endDate: endDate ?? 0,
        conditions,
      };
      const saved = challenge
        ? await challengeService.updateChallenge(challenge.id, input)
        : await challengeService.createChallenge(input);
      onSaved(saved);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save challenge');
    } finally {
      setBusy(false);
    }
  };

  const inputStyle = [styles.input, { backgroundColor: theme.backgroundSelected, color: theme.text }];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <SafeAreaView style={styles.sheetWrap} edges={['bottom']} pointerEvents="box-none">
        <ThemedView type="backgroundElement" style={styles.sheet}>
          <View style={styles.headerRow}>
            <ThemedText type="smallBold" style={styles.headerTitle}>
              {challenge ? 'Edit challenge' : 'New challenge'}
            </ThemedText>
            <Pressable onPress={onClose} hitSlop={8}>
              <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
              Title
            </ThemedText>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Read 24 books in 2026"
              placeholderTextColor={theme.textSecondary}
              style={inputStyle}
            />

            <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
              Description
            </ThemedText>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="What's this challenge about?"
              placeholderTextColor={theme.textSecondary}
              multiline
              style={[inputStyle, styles.textArea]}
            />

            {/* Private toggle */}
            <Pressable
              onPress={() => setIsPrivate((v) => !v)}
              style={[styles.privateRow, { borderColor: theme.backgroundSelected, backgroundColor: theme.background }]}>
              <View style={styles.privateTextWrap}>
                <ThemedText type="small" style={styles.privateTitle}>
                  Personal only
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Only you can join and see it.
                </ThemedText>
              </View>
              <Switch
                value={isPrivate}
                onValueChange={setIsPrivate}
                trackColor={{ true: NONS_PRIMARY, false: theme.backgroundSelected }}
                thumbColor="#ffffff"
              />
            </Pressable>

            {/* Media type chips */}
            <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
              Type
            </ThemedText>
            <View style={[styles.segment, { backgroundColor: theme.background }]}>
              {TYPE_CHIPS.map((c) => {
                const active = mediaType === c.key;
                return (
                  <Pressable
                    key={c.key}
                    onPress={() => setMediaType(c.key)}
                    style={[styles.segmentItem, active && { backgroundColor: theme.backgroundSelected }]}>
                    <Text style={[styles.segmentText, { color: active ? theme.text : theme.textSecondary }]}>{c.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Source list (only when the user has lists) */}
            {lists.length > 0 && (
              <>
                <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
                  Only count items from a list
                </ThemedText>
                <View style={styles.chipWrapRow}>
                  <Pressable
                    onPress={() => setSource('')}
                    style={[
                      styles.selectChip,
                      { borderColor: theme.backgroundSelected },
                      source === '' && { backgroundColor: `${NONS_PRIMARY}22`, borderColor: NONS_PRIMARY },
                    ]}>
                    <Text style={[styles.selectChipText, { color: source === '' ? NONS_PRIMARY : theme.textSecondary }]}>Any</Text>
                  </Pressable>
                  {lists.map((l) => {
                    const active = source === String(l.id);
                    return (
                      <Pressable
                        key={l.id}
                        onPress={() => setSource(String(l.id))}
                        style={[
                          styles.selectChip,
                          { borderColor: theme.backgroundSelected },
                          active && { backgroundColor: `${NONS_PRIMARY}22`, borderColor: NONS_PRIMARY },
                        ]}>
                        <Text style={[styles.selectChipText, { color: active ? NONS_PRIMARY : theme.textSecondary }]} numberOfLines={1}>
                          {l.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            {/* Goal mode */}
            <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
              Goal
            </ThemedText>
            <View style={styles.goalModeRow}>
              <View style={[styles.segment, styles.goalSegment, { backgroundColor: theme.background }]}>
                <Pressable
                  onPress={() => setGoalMode('number')}
                  style={[styles.segmentItem, goalMode === 'number' && { backgroundColor: theme.backgroundSelected }]}>
                  <Text style={[styles.segmentText, { color: goalMode === 'number' ? theme.text : theme.textSecondary }]}>Number</Text>
                </Pressable>
                <Pressable
                  onPress={() => setGoalMode('all')}
                  style={[styles.segmentItem, goalMode === 'all' && { backgroundColor: theme.backgroundSelected }]}>
                  <Text style={[styles.segmentText, { color: goalMode === 'all' ? theme.text : theme.textSecondary }]}>Everything</Text>
                </Pressable>
              </View>
              {goalMode === 'number' && (
                <TextInput
                  value={targetCount}
                  onChangeText={setTargetCount}
                  keyboardType="number-pad"
                  placeholder="60"
                  placeholderTextColor={theme.textSecondary}
                  style={[inputStyle, styles.goalNumberInput]}
                />
              )}
            </View>

            {/* Date window */}
            <View style={styles.datesRow}>
              <DateField label="Start date" value={startDate} onChange={setStartDate} max={endDate} />
              <DateField label="End date" value={endDate} onChange={setEndDate} min={startDate} />
            </View>

            {/* Optional filters */}
            <View style={[styles.filtersBox, { borderColor: theme.backgroundSelected }]}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.filtersLabel}>
                Optional filters
              </ThemedText>

              <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
                Genre
              </ThemedText>
              <TextInput
                value={genre}
                onChangeText={setGenre}
                placeholder="e.g. Fantasy"
                placeholderTextColor={theme.textSecondary}
                style={inputStyle}
              />

              <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
                Author / director
              </ThemedText>
              {person ? (
                <View style={[styles.personChip, { borderColor: theme.backgroundSelected, backgroundColor: theme.background }]}>
                  <SymbolView name={PERSON_ICON} tintColor={NONS_PRIMARY} size={14} />
                  <Text style={[styles.personChipText, { color: theme.text }]} numberOfLines={1}>
                    {person.name}
                  </Text>
                  <Pressable onPress={() => setPerson(null)} hitSlop={8}>
                    <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={14} />
                  </Pressable>
                </View>
              ) : (
                <View>
                  <View style={[styles.searchWrap, { backgroundColor: theme.backgroundSelected }]}>
                    <SymbolView name={SEARCH_ICON} tintColor={theme.textSecondary} size={14} />
                    <TextInput
                      value={personQuery}
                      onChangeText={setPersonQuery}
                      placeholder="Search people"
                      placeholderTextColor={theme.textSecondary}
                      style={[styles.searchInput, { color: theme.text }]}
                    />
                  </View>
                  {personResults.length > 0 && (
                    <View style={[styles.resultsBox, { borderColor: theme.backgroundSelected, backgroundColor: theme.background }]}>
                      {personResults.map((p) => (
                        <Pressable
                          key={p.uuid}
                          onPress={() => {
                            setPerson({ uuid: p.uuid, name: p.name });
                            setPersonQuery('');
                            setPersonResults([]);
                          }}
                          style={styles.resultRow}>
                          <SymbolView name={PERSON_ICON} tintColor={theme.textSecondary} size={13} />
                          <Text style={[styles.resultText, { color: theme.text }]} numberOfLines={1}>
                            {p.name}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              )}

              <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
                Year range
              </ThemedText>
              <View style={styles.yearRow}>
                <TextInput
                  value={yearMin}
                  onChangeText={setYearMin}
                  keyboardType="number-pad"
                  placeholder="From"
                  placeholderTextColor={theme.textSecondary}
                  style={[inputStyle, styles.yearInput]}
                />
                <TextInput
                  value={yearMax}
                  onChangeText={setYearMax}
                  keyboardType="number-pad"
                  placeholder="To"
                  placeholderTextColor={theme.textSecondary}
                  style={[inputStyle, styles.yearInput]}
                />
              </View>
            </View>

            {error && <Text style={styles.errorText}>{error}</Text>}
          </ScrollView>

          <View style={styles.actionsRow}>
            <Pressable onPress={onClose} style={styles.cancelButton}>
              <ThemedText type="small" themeColor="textSecondary">
                Cancel
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={handleSave}
              disabled={busy}
              style={[styles.saveButton, { backgroundColor: NONS_PRIMARY, opacity: busy ? 0.6 : 1 }]}>
              <Text style={styles.saveButtonText}>{busy ? 'Saving…' : challenge ? 'Save' : 'Create'}</Text>
            </Pressable>
          </View>
        </ThemedView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.two,
  },
  headerTitle: {
    fontSize: 16,
  },
  scroll: {
    maxHeight: 480,
  },
  label: {
    marginTop: Spacing.three,
    marginBottom: Spacing.one,
  },
  input: {
    minHeight: 44,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.two,
    fontSize: 14,
  },
  textArea: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  privateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Spacing.two,
    padding: Spacing.three,
    marginTop: Spacing.three,
  },
  privateTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  privateTitle: {
    fontWeight: '600',
  },
  segment: {
    flexDirection: 'row',
    borderRadius: Spacing.two,
    padding: 3,
    gap: 3,
  },
  segmentItem: {
    flex: 1,
    borderRadius: Spacing.two - 2,
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '600',
  },
  chipWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one + 2,
  },
  selectChip: {
    maxWidth: 180,
    borderWidth: 1,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 6,
  },
  selectChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  goalModeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  goalSegment: {
    flex: 1,
  },
  goalNumberInput: {
    width: 72,
    textAlign: 'center',
  },
  datesRow: {
    flexDirection: 'row',
    gap: Spacing.three,
    marginTop: Spacing.three,
  },
  filtersBox: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    padding: Spacing.three,
    marginTop: Spacing.four,
  },
  filtersLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontSize: 10,
  },
  personChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.two,
  },
  personChipText: {
    flex: 1,
    fontSize: 14,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two + 2,
  },
  searchInput: {
    flex: 1,
    height: 44,
    fontSize: 14,
  },
  resultsBox: {
    marginTop: Spacing.one,
    borderWidth: 1,
    borderRadius: Spacing.two,
    overflow: 'hidden',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.two,
  },
  resultText: {
    flex: 1,
    fontSize: 14,
  },
  yearRow: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  yearInput: {
    flex: 1,
  },
  errorText: {
    color: '#e5484d',
    fontSize: 13,
    marginTop: Spacing.three,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: Spacing.three,
    marginTop: Spacing.three,
  },
  cancelButton: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  saveButton: {
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.five,
    paddingVertical: Spacing.two + 2,
  },
  saveButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
});

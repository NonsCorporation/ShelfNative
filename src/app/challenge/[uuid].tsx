import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChallengeAvatarStack, type ChallengeViewer } from '@/components/challenge-avatar-stack';
import { CreateChallengeModal } from '@/components/create-challenge-modal';
import { MediaGridSkeleton, SkeletonBlock } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { CHALLENGE_GOAL_UNIT } from '@/lib/activity';
import { MediaType, NONS_PRIMARY } from '@/lib/media';
import {
  Challenge,
  challengeService,
  challengeTitle,
  ChallengeCondition,
  conditionText,
  goalLabel,
  isGoalChallenge,
  typeWord,
} from '@/services/challengeService';

const BACK_ICON = { ios: 'chevron.left' as const, android: 'arrow_back' as const, web: 'arrow_back' as const };
const TROPHY_ICON = { ios: 'trophy' as const, android: 'emoji_events' as const, web: 'emoji_events' as const };
const RIBBON_ICON = { ios: 'rosette' as const, android: 'military_tech' as const, web: 'military_tech' as const };
const LOCK_ICON = { ios: 'lock' as const, android: 'lock' as const, web: 'lock' as const };
const CHECK_ICON = { ios: 'checkmark' as const, android: 'check' as const, web: 'check' as const };
const PENCIL_ICON = { ios: 'pencil' as const, android: 'edit' as const, web: 'edit' as const };

const COMPLETED_GREEN = '#3ec98a';

function shortDate(unix?: number): string {
  if (!unix) return '';
  const d = new Date(unix * 1000);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

// A condition chip's navigation target, when it has one — person and list
// conditions deep-link to their pages (mirrors web's cond.href links);
// everything else is a plain non-tappable chip.
function conditionHref(cond: ChallengeCondition): { pathname: '/p/[uuid]'; params: { uuid: string } } | { pathname: '/list/[id]'; params: { id: string } } | null {
  if (cond.field === 'person_uuid') return { pathname: '/p/[uuid]', params: { uuid: cond.value } };
  if (cond.field === 'list_id') return { pathname: '/list/[id]', params: { id: cond.value } };
  return null;
}

// Native port of nons-library's ChallengeDetail.tsx (/challenge/<uuid>):
// header + badges + join/leave, goal panel, condition chips, participant
// avatar stack, progress. Owner gets an edit pencil (opens CreateChallengeModal
// in edit mode) and a delete action.
export default function ChallengeDetailScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { uuid = '' } = useLocalSearchParams<{ uuid: string }>();

  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [editingGoal, setEditingGoal] = useState(false);

  useEffect(() => {
    // All setState happens after the await, so there's no synchronous
    // set-state-in-effect (each detail screen is a fresh route mount, so
    // `loading` starts true and never needs resetting mid-life).
    let cancelled = false;
    (async () => {
      const c = await challengeService.getChallenge(uuid);
      if (cancelled) return;
      setChallenge(c);
      setNotFound(!c);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [uuid]);

  const toggleJoin = useCallback(async () => {
    if (!challenge) return;
    setBusy(true);
    try {
      if (challenge.joined) {
        await challengeService.leaveChallenge(challenge.id);
        setChallenge((c) => (c ? { ...c, joined: false, progress: undefined, target: undefined, completed_at: undefined } : c));
      } else {
        setChallenge(await challengeService.joinChallenge(challenge.id));
      }
    } catch {
      // best-effort — reloading the screen shows the true state
    } finally {
      setBusy(false);
    }
  }, [challenge]);

  const saveGoal = useCallback(async () => {
    if (!challenge) return;
    const n = Number(goalInput);
    if (!n || n <= 0) return;
    setBusy(true);
    try {
      setChallenge(await challengeService.setChallengeGoal(challenge.id, n));
      setEditingGoal(false);
      setGoalInput('');
    } catch {
      // best-effort
    } finally {
      setBusy(false);
    }
  }, [challenge, goalInput]);

  const confirmDelete = useCallback(() => {
    if (!challenge) return;
    Alert.alert('Delete challenge?', 'This removes the challenge for everyone who joined it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await challengeService.deleteChallenge(challenge.id);
            router.back();
          } catch {
            Alert.alert('Could not delete', 'Please try again.');
          }
        },
      },
    ]);
  }, [challenge, router]);

  const body = () => {
    if (loading) {
      // Ghost header card + a grid of the challenge's titles, so the page
      // holds its shape instead of collapsing to a centred spinner.
      return (
        <View style={styles.scrollContent}>
          <SkeletonBlock style={styles.headerSkeleton} />
          <MediaGridSkeleton count={6} />
        </View>
      );
    }
    if (notFound || !challenge) {
      return (
        <View style={styles.centered}>
          <ThemedText themeColor="textSecondary">Challenge not found.</ThemedText>
        </View>
      );
    }

    const isOwner = !!user && Number(user.id) === challenge.created_by;
    const goal = isGoalChallenge(challenge);
    const hasProgress = challenge.joined && typeof challenge.target === 'number' && challenge.target > 0;
    const pct = hasProgress ? Math.min(100, Math.round(((challenge.progress ?? 0) / challenge.target!) * 100)) : 0;
    const completed = challenge.joined && (challenge.completed_at ?? 0) > 0;
    const startLabel = shortDate(challenge.start_date);
    const endLabel = shortDate(challenge.end_date);
    const unit = CHALLENGE_GOAL_UNIT[(challenge.media_type || 'book') as MediaType];
    const viewer: ChallengeViewer | null = user
      ? { id: Number(user.id), name: user.username, avatarUrl: user.avatar }
      : null;

    return (
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, { borderColor: theme.backgroundSelected, backgroundColor: theme.backgroundElement }]}>
          <View style={[styles.eyebrow, { backgroundColor: `${NONS_PRIMARY}22` }]}>
            <SymbolView name={TROPHY_ICON} tintColor={NONS_PRIMARY} size={11} />
            <Text style={[styles.eyebrowText, { color: NONS_PRIMARY }]}>Challenge</Text>
          </View>

          <View style={styles.titleRow}>
            <View style={styles.titleTextWrap}>
              <ThemedText type="title" style={styles.title}>
                {challengeTitle(challenge)}
              </ThemedText>
              {challenge.creator_name && (
                <ThemedText type="small" themeColor="textSecondary" style={styles.byline}>
                  by {challenge.creator_name}
                </ThemedText>
              )}
            </View>
          </View>

          <View style={styles.badgeRow}>
            {challenge.official && (
              <View style={[styles.badge, { backgroundColor: `${NONS_PRIMARY}22` }]}>
                <SymbolView name={RIBBON_ICON} tintColor={NONS_PRIMARY} size={12} />
                <Text style={[styles.badgeText, { color: NONS_PRIMARY }]}>Official</Text>
              </View>
            )}
            {challenge.private && (
              <View style={[styles.badge, { backgroundColor: theme.backgroundSelected }]}>
                <SymbolView name={LOCK_ICON} tintColor={theme.textSecondary} size={12} />
                <Text style={[styles.badgeText, { color: theme.textSecondary }]}>Private</Text>
              </View>
            )}
            {completed && (
              <View style={[styles.badge, { backgroundColor: `${COMPLETED_GREEN}22` }]}>
                <Text style={[styles.badgeText, { color: COMPLETED_GREEN }]}>Completed</Text>
              </View>
            )}
            {isOwner && (
              <>
                <Pressable onPress={() => setEditing(true)} hitSlop={6} style={[styles.iconButton, { borderColor: theme.backgroundSelected }]}>
                  <SymbolView name={PENCIL_ICON} tintColor={theme.textSecondary} size={14} />
                </Pressable>
                <Pressable onPress={confirmDelete} hitSlop={6} style={[styles.deleteLink]}>
                  <Text style={[styles.deleteLinkText, { color: theme.textSecondary }]}>Delete</Text>
                </Pressable>
              </>
            )}
          </View>

          {/* Join/Leave — only for non-goal challenges (goal challenges are
              driven by the goal panel below) and only when you're allowed to
              join (public, or your own private one). */}
          {!goal && (!challenge.private || isOwner) && (
            <Pressable
              onPress={toggleJoin}
              disabled={busy}
              style={[
                styles.primaryButton,
                challenge.joined
                  ? { borderWidth: 1, borderColor: theme.backgroundSelected }
                  : { backgroundColor: NONS_PRIMARY },
                busy && { opacity: 0.6 },
              ]}>
              <Text style={[styles.primaryButtonText, { color: challenge.joined ? theme.textSecondary : '#ffffff' }]}>
                {challenge.joined ? 'Leave challenge' : 'Join challenge'}
              </Text>
            </Pressable>
          )}

          {challenge.description ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.description}>
              {challenge.description}
            </ThemedText>
          ) : null}

          <View style={styles.chipRow}>
            {challenge.media_type ? (
              <View style={[styles.chip, { borderColor: theme.backgroundSelected }]}>
                <Text style={[styles.chipText, { color: theme.textSecondary }]}>{typeWord(challenge.media_type as MediaType)}</Text>
              </View>
            ) : null}
            {!goal && (
              <View style={[styles.chip, { borderColor: theme.backgroundSelected }]}>
                <Text style={[styles.chipText, { color: theme.textSecondary }]}>Goal: {goalLabel(challenge)}</Text>
              </View>
            )}
            {(startLabel || endLabel) && (
              <View style={[styles.chip, { borderColor: theme.backgroundSelected }]}>
                <Text style={[styles.chipText, { color: theme.textSecondary }]}>
                  {startLabel || '…'} – {endLabel || '…'}
                </Text>
              </View>
            )}
            <View style={[styles.chip, { borderColor: theme.backgroundSelected }]}>
              <Text style={[styles.chipText, { color: theme.textSecondary }]}>{challenge.participants} joined</Text>
            </View>
          </View>

          <View style={styles.avatarStackWrap}>
            <ChallengeAvatarStack challenge={challenge} viewer={viewer} size={28} />
          </View>

          {challenge.conditions.length > 0 && (
            <View style={styles.chipRow}>
              {challenge.conditions.map((cond, i) => {
                const href = conditionHref(cond);
                const text = conditionText(cond);
                if (href) {
                  return (
                    <Link key={i} href={href} asChild>
                      <Pressable style={[styles.chip, { borderColor: theme.backgroundSelected, backgroundColor: theme.background }]}>
                        <Text style={[styles.chipText, { color: NONS_PRIMARY }]}>{text}</Text>
                      </Pressable>
                    </Link>
                  );
                }
                return (
                  <View key={i} style={[styles.chip, { borderColor: theme.backgroundSelected }]}>
                    <Text style={[styles.chipText, { color: theme.textSecondary }]}>{text}</Text>
                  </View>
                );
              })}
            </View>
          )}

          {/* Goal panel (goal challenges) or a plain progress bar (joined
              non-goal challenges). */}
          {goal ? (
            <View style={[styles.goalPanel, { borderColor: theme.backgroundSelected, backgroundColor: theme.background }]}>
              <View style={styles.goalPanelHeader}>
                <SymbolView name={RIBBON_ICON} tintColor={NONS_PRIMARY} size={14} />
                <ThemedText type="smallBold">Your goal</ThemedText>
              </View>
              {hasProgress && !editingGoal ? (
                <>
                  <View style={styles.progressLabelRow}>
                    <ThemedText type="small" themeColor="textSecondary">
                      {challenge.progress ?? 0} / {challenge.target}
                    </ThemedText>
                    <Text style={[styles.pctText, { color: NONS_PRIMARY }]}>{pct}%</Text>
                  </View>
                  <View style={[styles.progressTrack, { backgroundColor: theme.backgroundSelected }]}>
                    <View style={[styles.progressFill, { width: `${pct}%` }]} />
                  </View>
                  <View style={styles.goalActionsRow}>
                    <Pressable
                      onPress={() => {
                        setGoalInput(String(challenge.target ?? ''));
                        setEditingGoal(true);
                      }}
                      hitSlop={6}>
                      <Text style={[styles.linkText, { color: NONS_PRIMARY }]}>Change goal</Text>
                    </Pressable>
                    <Pressable onPress={toggleJoin} disabled={busy} hitSlop={6}>
                      <Text style={[styles.linkText, { color: theme.textSecondary }]}>Leave challenge</Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <View style={styles.goalInputRow}>
                  <TextInput
                    value={goalInput}
                    onChangeText={setGoalInput}
                    keyboardType="number-pad"
                    placeholder="30"
                    placeholderTextColor={theme.textSecondary}
                    style={[styles.goalInput, { backgroundColor: theme.backgroundSelected, color: theme.text }]}
                  />
                  <Text style={[styles.goalUnit, { color: theme.textSecondary }]}>{unit}</Text>
                  <Pressable
                    onPress={saveGoal}
                    disabled={busy || !goalInput}
                    style={[styles.goalSaveButton, { backgroundColor: NONS_PRIMARY, opacity: busy || !goalInput ? 0.6 : 1 }]}>
                    <Text style={styles.goalSaveButtonText}>{busy ? 'Saving…' : 'Set goal'}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ) : hasProgress ? (
            <View style={styles.plainProgress}>
              <View style={styles.progressLabelRow}>
                <ThemedText type="small" themeColor="textSecondary">
                  {challenge.progress ?? 0} / {challenge.target}
                </ThemedText>
                <Text style={[styles.pctText, { color: NONS_PRIMARY }]}>{pct}%</Text>
              </View>
              <View style={[styles.progressTrack, { backgroundColor: theme.backgroundSelected }]}>
                <View style={[styles.progressFill, { width: `${pct}%` }]} />
              </View>
            </View>
          ) : null}

          {completed && (
            <View style={[styles.completedRow, { backgroundColor: `${COMPLETED_GREEN}22` }]}>
              <SymbolView name={CHECK_ICON} tintColor={COMPLETED_GREEN} size={14} />
              <Text style={[styles.completedText, { color: COMPLETED_GREEN }]}>Goal reached — nice work!</Text>
            </View>
          )}
        </View>
      </ScrollView>
    );
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Pressable onPress={() => router.back()} style={styles.backButton} hitSlop={12}>
          <SymbolView name={BACK_ICON} tintColor={theme.text} size={20} />
        </Pressable>
        {body()}
      </SafeAreaView>

      {challenge && (
        <CreateChallengeModal
          visible={editing}
          challenge={challenge}
          onClose={() => setEditing(false)}
          onSaved={(c) => {
            setChallenge(c);
            setEditing(false);
          }}
        />
      )}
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
    marginTop: Spacing.two,
    marginLeft: Spacing.three,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  scrollContent: {
    padding: Spacing.three,
    paddingBottom: Spacing.six,
  },
  headerSkeleton: {
    height: 150,
    borderRadius: Spacing.three,
    marginBottom: Spacing.four,
  },
  card: {
    borderRadius: Spacing.three,
    borderWidth: 1,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  eyebrow: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 3,
  },
  eyebrowText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  titleTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: 24,
    lineHeight: 30,
  },
  byline: {
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: Spacing.two,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteLink: {
    paddingHorizontal: Spacing.one,
    paddingVertical: Spacing.one,
  },
  deleteLinkText: {
    fontSize: 12,
    fontWeight: '600',
  },
  primaryButton: {
    height: 44,
    borderRadius: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  description: {
    fontSize: 14,
    lineHeight: 21,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.one + 2,
  },
  chip: {
    borderWidth: 1,
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
  },
  avatarStackWrap: {
    flexDirection: 'row',
  },
  goalPanel: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  goalPanelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pctText: {
    fontSize: 13,
    fontWeight: '700',
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: NONS_PRIMARY,
  },
  goalActionsRow: {
    flexDirection: 'row',
    gap: Spacing.four,
    marginTop: Spacing.one,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
  },
  goalInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  goalInput: {
    height: 44,
    width: 80,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two + 2,
    fontSize: 16,
    fontWeight: '600',
  },
  goalUnit: {
    fontSize: 13,
  },
  goalSaveButton: {
    marginLeft: 'auto',
    height: 44,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalSaveButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  plainProgress: {
    gap: Spacing.one + 2,
  },
  completedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  completedText: {
    fontSize: 13,
    fontWeight: '600',
  },
});

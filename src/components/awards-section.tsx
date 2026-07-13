import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import AwardIcon from '@/components/award-icon';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { AppliedAward, AwardSubject, getMediaAwards, getPersonAwards } from '@/lib/awards';

const GOLD = '#d2b781';

// Mirrors nons-library's AwardsSection.tsx (slider layout): winners in gold,
// nominees muted, same icon-forward tile everywhere. Read-only — the
// librarian add/import/remove controls are a web-only workflow, out of scope
// here. Renders nothing once loaded with no awards, so it never shows an
// empty card.
export default function AwardsSection({ subject, subjectId }: { subject: AwardSubject; subjectId: string }) {
  const theme = useTheme();
  const [awards, setAwards] = useState<AppliedAward[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const rows = subject === 'media' ? await getMediaAwards(subjectId) : await getPersonAwards(subjectId);
      if (!cancelled) {
        setAwards(rows);
        setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [subject, subjectId]);

  if (!loaded || awards.length === 0) return null;

  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
        Awards
      </ThemedText>
      {/* Fixed-height + nestedScrollEnabled: a horizontal ScrollView nested
          inside this screen's outer vertical one can't reliably measure its
          own intrinsic height on Android — without a fixed height here it
          reports the wrong content size to the outer scroller, leaving blank
          space and squeezing everything rendered after it. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        nestedScrollEnabled
        style={styles.scroller}
        contentContainerStyle={styles.row}>
        {awards.map((a) => {
          const winner = a.status === 'winner';
          // Cross-shown: this award's real subject is the other type (e.g. a
          // movie also listing its Best Actor win) — show who/what it
          // actually belongs to instead of the (redundant) linked-entity text.
          const crossShown = a.subject_type !== subject;
          const secondary = crossShown && a.subject_name ? a.subject_name : a.linked_media_title || a.linked_person_name;
          const secondaryHref =
            crossShown && a.subject_type === 'media' && a.subject_uuid
              ? { pathname: '/media/[id]' as const, params: { id: a.subject_uuid } }
              : !crossShown && a.linked_media_uuid
                ? { pathname: '/media/[id]' as const, params: { id: a.linked_media_uuid } }
                : null;

          return (
            <View key={a.id} style={styles.tile}>
              <AwardIcon bodyKey={a.body_key} color={winner ? GOLD : theme.textSecondary} size={64} />
              <Text style={[styles.bodyName, { color: theme.text }]} numberOfLines={2}>
                {a.body_name}
              </Text>
              <Text style={[styles.meta, { color: theme.textSecondary }]} numberOfLines={1}>
                {a.category_name} · {a.year}
              </Text>
              {secondary &&
                (secondaryHref ? (
                  <Link href={secondaryHref} asChild>
                    <Text style={StyleSheet.flatten([styles.meta, styles.secondaryLink])} numberOfLines={1}>
                      {secondary}
                    </Text>
                  </Link>
                ) : (
                  <Text style={[styles.meta, { color: theme.textSecondary }]} numberOfLines={1}>
                    {secondary}
                  </Text>
                ))}
              {!winner && (
                <View style={[styles.nomineePill, { backgroundColor: theme.backgroundSelected }]}>
                  <Text style={[styles.nomineeText, { color: theme.textSecondary }]}>NOMINEE</Text>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    alignSelf: 'stretch',
    marginTop: Spacing.four,
  },
  label: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: Spacing.two,
  },
  scroller: {
    height: 180,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
    paddingBottom: Spacing.one,
  },
  tile: {
    width: 96,
    alignItems: 'center',
    gap: 4,
  },
  bodyName: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 15,
  },
  meta: {
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 14,
  },
  secondaryLink: {
    color: '#6768ab',
  },
  nomineePill: {
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 2,
  },
  nomineeText: {
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
});

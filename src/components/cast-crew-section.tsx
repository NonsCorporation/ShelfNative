import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Tappable } from '@/components/tappable';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { colorFor } from '@/lib/reviews';
import { CreditPerson, getMediaCredits, MediaCredits } from '@/lib/credits';

// Mirrors nons-library's MediaOne.tsx Cast & crew section: a wrapping row of
// pill chips (avatar/initial + name, cast chips also carry the character),
// one row per role. Each chip links to /p/<uuid>, same as web.
function PersonChip({ person, sub, theme }: { person: CreditPerson; sub?: string; theme: ReturnType<typeof useTheme> }) {
  return (
    <Link href={{ pathname: '/p/[uuid]', params: { uuid: person.uuid } }} asChild>
      <Tappable
        scaleTo={0.94}
        style={StyleSheet.flatten([
          styles.chip,
          { borderColor: theme.backgroundSelected, backgroundColor: theme.backgroundElement },
        ])}>
        {person.photo_url ? (
          <Image source={{ uri: person.photo_url }} style={styles.avatar} contentFit="cover" />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: colorFor(person.uuid) }]}>
            <Text style={styles.avatarInitial}>{(person.name[0] ?? '?').toUpperCase()}</Text>
          </View>
        )}
        <Text style={[styles.chipText, { color: theme.text }]} numberOfLines={1}>
          {person.name}
          {sub ? <Text style={{ color: theme.textSecondary }}> · {sub}</Text> : null}
        </Text>
      </Tappable>
    </Link>
  );
}

function RoleRow({ label, entries, theme }: { label: string; entries?: { person: CreditPerson }[]; theme: ReturnType<typeof useTheme> }) {
  if (!entries || entries.length === 0) return null;
  return (
    <View style={styles.role}>
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.roleLabel}>
        {label}
      </ThemedText>
      <View style={styles.chipRow}>
        {entries.map((e) => (
          <PersonChip key={e.person.uuid} person={e.person} theme={theme} />
        ))}
      </View>
    </View>
  );
}

export default function CastCrewSection({ mediaId }: { mediaId: string }) {
  const theme = useTheme();
  const [credits, setCredits] = useState<MediaCredits | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const data = await getMediaCredits(mediaId);
      if (!cancelled) setCredits(data);
    })();
    return () => {
      cancelled = true;
    };
  }, [mediaId]);

  if (!credits) return null;
  const hasAny = credits.cast.length > 0 || credits.writers.length > 0 || credits.translators.length > 0;
  if (!hasAny) return null;

  return (
    <View style={styles.section}>
      {credits.cast.length > 0 && (
        <View style={styles.role}>
          <ThemedText type="smallBold" themeColor="textSecondary" style={styles.roleLabel}>
            Cast
          </ThemedText>
          <View style={styles.chipRow}>
            {credits.cast.map((c) => (
              <PersonChip key={c.person.uuid} person={c.person} sub={c.character} theme={theme} />
            ))}
          </View>
        </View>
      )}
      <RoleRow label="Writers" entries={credits.writers} theme={theme} />
      <RoleRow label="Translators" entries={credits.translators} theme={theme} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    alignSelf: 'stretch',
    marginTop: Spacing.three,
    gap: Spacing.three,
  },
  role: {
    gap: Spacing.two,
  },
  roleLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 4,
    paddingRight: Spacing.three,
    paddingLeft: 4,
    maxWidth: 220,
  },
  avatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 9,
    fontWeight: '600',
    color: '#ffffff',
  },
  chipText: {
    fontSize: 12,
    flexShrink: 1,
  },
});

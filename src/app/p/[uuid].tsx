import { Image } from 'expo-image';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AwardsSection from '@/components/awards-section';
import { MediaGridSkeleton, SkeletonBlock } from '@/components/skeleton';
import { Tappable } from '@/components/tappable';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { libraryFetch } from '@/lib/api';

const BACK_ICON = { ios: 'chevron.left' as const, android: 'arrow_back' as const, web: 'arrow_back' as const };
const PERSON_ICON = { ios: 'person' as const, android: 'person' as const, web: 'person' as const };
const BOOK_ICON = { ios: 'book.closed' as const, android: 'menu_book' as const, web: 'menu_book' as const };
const FILM_ICON = { ios: 'film' as const, android: 'movie' as const, web: 'movie' as const };

// Mirrors nons-library-server's GET /api/people/:uuid response (see
// nons-library's src/screens/Person.tsx) — powers the /p/<uuid> page here too.
interface PersonResp {
  person: {
    uuid: string;
    name: string;
    photo_url?: string;
    bio?: string;
    birth_year?: number;
    birth_date?: string;
    death_year?: number;
    death_date?: string;
  };
  aliases: { name: string; lang?: string }[];
  credits: {
    role: string;
    character?: string;
    media: { uuid: string; type: 'book' | 'movie'; title: string; year?: number; cover_url?: string };
  }[];
}

// Same role grouping/order/labels as nons-library's Person.tsx — a person can
// appear under several groups (e.g. an actor who also directs).
const ROLE_ORDER = ['actor', 'director', 'writer', 'author', 'translator'] as const;
const ROLE_LABEL: Record<string, string> = {
  actor: 'Actor',
  director: 'Director',
  writer: 'Writer',
  author: 'Author',
  translator: 'Translator',
};

function formatLifeDate(dateStr: string | undefined, year: number | undefined): string {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const d = new Date(dateStr + 'T00:00:00');
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    }
  }
  return year ? String(year) : '?';
}

export default function PersonScreen() {
  const { uuid } = useLocalSearchParams<{ uuid: string }>();
  const router = useRouter();
  const theme = useTheme();
  const [data, setData] = useState<PersonResp | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!uuid) return;
    try {
      const res = await libraryFetch(`/api/people/${uuid}`);
      if (!res.ok) throw new Error(`request failed (${res.status})`);
      setData(await res.json());
      setError(null);
    } catch {
      setError("Couldn't load this person");
    }
  }, [uuid]);

  useEffect(() => {
    (async () => {
      await load();
    })();
  }, [load]);

  const grouped = data
    ? ROLE_ORDER.map((role) => ({ role, items: data.credits.filter((c) => c.role === role) })).filter(
        (g) => g.items.length > 0
      )
    : [];

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Pressable onPress={() => router.back()} style={styles.backButton} hitSlop={12}>
          <SymbolView name={BACK_ICON} tintColor={theme.text} size={20} />
        </Pressable>

        {!data ? (
          error ? (
            <View style={styles.centered}>
              <ThemedText themeColor="textSecondary">{error}</ThemedText>
            </View>
          ) : (
            // Ghost header + credits grid in the page's own shape.
            <View style={styles.scrollContent}>
              <View style={styles.headerRow}>
                <SkeletonBlock style={styles.photoWrap} />
                <View style={styles.headerSkeletonText}>
                  <SkeletonBlock style={styles.headerSkeletonName} />
                  <SkeletonBlock style={styles.headerSkeletonMeta} />
                  <SkeletonBlock style={styles.headerSkeletonMeta} />
                </View>
              </View>
              <MediaGridSkeleton count={6} />
            </View>
          )
        ) : (
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <View style={styles.headerRow}>
              <View style={[styles.photoWrap, { backgroundColor: theme.backgroundSelected }]}>
                {data.person.photo_url ? (
                  <Image source={{ uri: data.person.photo_url }} style={styles.photo} contentFit="cover" />
                ) : (
                  <SymbolView name={PERSON_ICON} tintColor={theme.textSecondary} size={28} />
                )}
              </View>
              <View style={styles.headerDetails}>
                <ThemedText type="title" style={styles.name}>
                  {data.person.name}
                </ThemedText>
                {(data.person.birth_date || data.person.birth_year || data.person.death_date || data.person.death_year) && (
                  <ThemedText themeColor="textSecondary" style={styles.lifeDates}>
                    {formatLifeDate(data.person.birth_date, data.person.birth_year)}
                    {(data.person.death_date || data.person.death_year)
                      ? ` – ${formatLifeDate(data.person.death_date, data.person.death_year)}`
                      : ''}
                  </ThemedText>
                )}
              </View>
            </View>

            <AwardsSection subject="person" subjectId={data.person.uuid} />

            {data.aliases.length > 0 && (
              <View style={styles.section}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                  Also known as
                </ThemedText>
                <View style={styles.aliasRow}>
                  {data.aliases.map((a, i) => (
                    <View key={i} style={[styles.aliasChip, { borderColor: theme.backgroundSelected }]}>
                      <Text style={[styles.aliasText, { color: theme.text }]}>{a.name}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {data.person.bio && (
              <View style={styles.section}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                  About
                </ThemedText>
                <ThemedText style={styles.bio}>{data.person.bio}</ThemedText>
              </View>
            )}

            {grouped.map(({ role, items }) => (
              <View key={role} style={styles.section}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                  {ROLE_LABEL[role] || role}
                </ThemedText>
                <View style={styles.creditsGrid}>
                  {items.map((c) => (
                    <Link
                      key={`${role}-${c.media.uuid}`}
                      href={{ pathname: '/media/[id]', params: { id: c.media.uuid } }}
                      asChild>
                      <Tappable scaleTo={0.96} style={styles.creditCard}>
                        <View style={[styles.creditCoverWrap, { backgroundColor: theme.backgroundSelected }]}>
                          {c.media.cover_url ? (
                            <Image source={{ uri: c.media.cover_url }} style={styles.creditCover} contentFit="cover" />
                          ) : (
                            <SymbolView
                              name={c.media.type === 'book' ? BOOK_ICON : FILM_ICON}
                              tintColor={theme.textSecondary}
                              size={22}
                            />
                          )}
                        </View>
                        <Text numberOfLines={2} style={[styles.creditTitle, { color: theme.text }]}>
                          {c.media.title}
                        </Text>
                        <Text numberOfLines={1} style={[styles.creditMeta, { color: theme.textSecondary }]}>
                          {c.character || (c.media.year ? String(c.media.year) : '')}
                        </Text>
                      </Tappable>
                    </Link>
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const CREDIT_CARD_WIDTH = 104;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  backButton: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.one,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.five,
    gap: Spacing.four,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
  },
  headerSkeletonText: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.two,
    paddingTop: Spacing.one,
  },
  headerSkeletonName: {
    height: 20,
    width: '70%',
  },
  headerSkeletonMeta: {
    height: 12,
    width: '45%',
  },
  photoWrap: {
    width: 88,
    height: 88 * 1.5,
    borderRadius: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  headerDetails: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 22,
  },
  lifeDates: {
    fontSize: 13,
  },
  section: {
    gap: Spacing.two,
  },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  aliasRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  aliasChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: 4,
  },
  aliasText: {
    fontSize: 12,
  },
  bio: {
    fontSize: 14,
    lineHeight: 21,
  },
  creditsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  creditCard: {
    width: CREDIT_CARD_WIDTH,
    gap: 4,
  },
  creditCoverWrap: {
    width: CREDIT_CARD_WIDTH,
    height: CREDIT_CARD_WIDTH * 1.5,
    borderRadius: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  creditCover: {
    width: '100%',
    height: '100%',
  },
  creditTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  creditMeta: {
    fontSize: 11,
  },
});

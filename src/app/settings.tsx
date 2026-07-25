import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { FEED_BLOCKS, FeedBlock, usePreferences } from '@/contexts/preferences-context';
import { ThemeMode, useThemeMode } from '@/contexts/theme-context';
import { useTheme } from '@/hooks/use-theme';
import { NONS_APP_URL } from '@/lib/api';
import { NONS_PRIMARY } from '@/lib/media';

const BACK_ICON = { ios: 'chevron.left' as const, android: 'arrow_back' as const, web: 'arrow_back' as const };
const OPEN_ICON = { ios: 'arrow.up.right' as const, android: 'open_in_new' as const, web: 'open_in_new' as const };
const LOGOUT_ICON = { ios: 'rectangle.portrait.and.arrow.right' as const, android: 'logout' as const, web: 'logout' as const };
const CHECK_ICON = { ios: 'checkmark.circle.fill' as const, android: 'check_circle' as const, web: 'check_circle' as const };
const LIGHT_ICON = { ios: 'sun.max' as const, android: 'light_mode' as const, web: 'light_mode' as const };
const DARK_ICON = { ios: 'moon' as const, android: 'dark_mode' as const, web: 'dark_mode' as const };
const SYSTEM_ICON = { ios: 'circle.lefthalf.filled' as const, android: 'brightness_auto' as const, web: 'brightness_auto' as const };

const FEED_BLOCK_LABEL: Record<FeedBlock, string> = {
  progress: 'In progress',
  challenge: 'Reading challenge',
  stats: 'Your stats',
  trending: 'Talked about',
};

type SettingsTab = 'account' | 'appearance' | 'preferences';

const TABS: { key: SettingsTab; label: string }[] = [
  { key: 'account', label: 'Account' },
  { key: 'appearance', label: 'Appearance' },
  { key: 'preferences', label: 'Preferences' },
];

const THEME_OPTIONS: { key: ThemeMode; label: string; icon: SymbolViewProps['name'] }[] = [
  { key: 'light', label: 'Light', icon: LIGHT_ICON },
  { key: 'dark', label: 'Dark', icon: DARK_ICON },
  { key: 'system', label: 'System', icon: SYSTEM_ICON },
];

// A dedicated settings page (was a bottom-sheet modal in user.tsx) so there's
// room for a real Appearance section (light/dark/system, persisted) alongside
// account + feed-layout preferences, without everything competing for space
// in a half-screen sheet.
export default function SettingsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { user, logout } = useAuth();
  const { feedBlocks, setFeedBlockVisible } = usePreferences();
  const { mode, setMode } = useThemeMode();
  const [tab, setTab] = useState<SettingsTab>('account');

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.titleRow}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <SymbolView name={BACK_ICON} tintColor={theme.text} size={20} />
          </Pressable>
          <ThemedText type="subtitle" style={styles.title}>
            Settings
          </ThemedText>
        </View>

        <View style={styles.tabsRow}>
          {TABS.map((t) => (
            <Pressable key={t.key} onPress={() => setTab(t.key)} style={styles.tabButton}>
              <ThemedText type="smallBold" themeColor={tab === t.key ? 'text' : 'textSecondary'} style={styles.tabText}>
                {t.label}
              </ThemedText>
              <View style={[styles.tabUnderline, { backgroundColor: tab === t.key ? NONS_PRIMARY : 'transparent' }]} />
            </Pressable>
          ))}
        </View>

        <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: BottomTabInset + Spacing.three }]}>
          {tab === 'account' && user && (
            <View style={styles.section}>
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                Nons account
              </ThemedText>
              <Pressable
                onPress={() => Linking.openURL(`${NONS_APP_URL}/u/${user.username}/edit`)}
                style={[styles.linkRow, { borderColor: theme.backgroundSelected }]}>
                <ThemedText type="small" style={styles.linkRowText}>
                  Edit profile on nons
                </ThemedText>
                <SymbolView name={OPEN_ICON} tintColor={theme.textSecondary} size={14} />
              </Pressable>

              <Pressable
                onPress={() => Linking.openURL(NONS_APP_URL)}
                style={[styles.linkRow, { borderColor: theme.backgroundSelected }]}>
                <ThemedText type="small" style={styles.linkRowText}>
                  Go to Nons
                </ThemedText>
                <SymbolView name={OPEN_ICON} tintColor={theme.textSecondary} size={14} />
              </Pressable>

              <Pressable onPress={logout} style={styles.logoutRow}>
                <SymbolView name={LOGOUT_ICON} tintColor="#ff6b6b" size={16} />
                <ThemedText type="small" style={styles.logoutText}>
                  Log out
                </ThemedText>
              </Pressable>
            </View>
          )}

          {tab === 'appearance' && (
            <View style={styles.section}>
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                Theme
              </ThemedText>
              {THEME_OPTIONS.map((opt) => (
                <Pressable
                  key={opt.key}
                  onPress={() => setMode(opt.key)}
                  style={[styles.optionRow, { borderColor: theme.backgroundSelected }]}>
                  <View style={styles.optionRowLeft}>
                    <SymbolView name={opt.icon} tintColor={theme.textSecondary} size={16} />
                    <ThemedText type="small">{opt.label}</ThemedText>
                  </View>
                  {mode === opt.key && <SymbolView name={CHECK_ICON} tintColor={NONS_PRIMARY} size={18} />}
                </Pressable>
              ))}
            </View>
          )}

          {tab === 'preferences' && (
            <View style={styles.section}>
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
                Feed layout
              </ThemedText>
              {FEED_BLOCKS.map((block) => (
                <View key={block} style={styles.toggleRow}>
                  <ThemedText type="small">{FEED_BLOCK_LABEL[block]}</ThemedText>
                  <Switch
                    value={feedBlocks[block]}
                    onValueChange={(v) => setFeedBlockVisible(block, v)}
                    trackColor={{ true: NONS_PRIMARY, false: theme.backgroundSelected }}
                    thumbColor="#ffffff"
                  />
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
  },
  title: { fontSize: 22, lineHeight: 26 },
  tabsRow: {
    flexDirection: 'row',
    gap: Spacing.four,
    paddingHorizontal: Spacing.four,
  },
  tabButton: { alignItems: 'center', paddingBottom: Spacing.two },
  tabText: { paddingBottom: Spacing.one },
  tabUnderline: { height: 2, width: '100%', borderRadius: 1 },
  scrollContent: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  section: { gap: Spacing.three },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  linkRowText: { flex: 1 },
  logoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  logoutText: { color: '#ff6b6b', fontWeight: '700' },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  optionRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.two,
  },
});

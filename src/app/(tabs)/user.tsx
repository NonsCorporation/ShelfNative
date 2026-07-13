import * as Linking from 'expo-linking';
import { Link } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfileContent } from '@/components/profile-content';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { FEED_BLOCKS, FeedBlock, usePreferences } from '@/contexts/preferences-context';
import { useTheme } from '@/hooks/use-theme';
import { NONS_LOGIN_URL } from '@/lib/api';
import { NONS_PRIMARY } from '@/lib/media';

const SETTINGS_ICON = { ios: 'gearshape' as const, android: 'settings' as const, web: 'settings' as const };
const CLOSE_ICON = { ios: 'xmark' as const, android: 'close' as const, web: 'close' as const };
const OPEN_ICON = { ios: 'arrow.up.right' as const, android: 'open_in_new' as const, web: 'open_in_new' as const };
const LOGOUT_ICON = { ios: 'rectangle.portrait.and.arrow.right' as const, android: 'logout' as const, web: 'logout' as const };

const FEED_BLOCK_LABEL: Record<FeedBlock, string> = {
  progress: 'In progress',
  challenge: 'Reading challenge',
  stats: 'Your stats',
  trending: 'Talked about',
};

export default function UserScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, isLoading, user, logout } = useAuth();
  const { feedBlocks, setFeedBlockVisible } = usePreferences();
  const [settingsOpen, setSettingsOpen] = useState(false);

  if (!isLoading && !isAuthenticated) {
    return (
      <ThemedView style={styles.container}>
        <SafeAreaView style={styles.safeArea}>
          <ThemedText type="subtitle">Your profile</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.centerText}>
            Log in with your nons account to see your profile.
          </ThemedText>
          <Link href="/login" asChild>
            <Pressable>
              <ThemedText type="linkPrimary">Log in</ThemedText>
            </Pressable>
          </Link>
        </SafeAreaView>
      </ThemedView>
    );
  }

  if (isLoading || !user) {
    return (
      <ThemedView style={styles.container}>
        <SafeAreaView style={styles.safeArea} />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.fullSafeArea} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <ThemedText type="subtitle">Mine</ThemedText>
          <Pressable onPress={() => setSettingsOpen(true)} hitSlop={10} style={styles.settingsButton}>
            <SymbolView name={SETTINGS_ICON} tintColor={theme.textSecondary} size={20} />
          </Pressable>
        </View>
        <ProfileContent />
      </SafeAreaView>

      {/* Settings — port of nons-library's SettingsModal, trimmed to what
          shelf-native has today: a link out to nons for account edits, the
          feed layout toggles (usePreferences), and logout. Privacy/import/
          delete-library aren't wired up on native yet. */}
      <Modal visible={settingsOpen} transparent animationType="slide" onRequestClose={() => setSettingsOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setSettingsOpen(false)} />
        <View style={styles.sheetWrap} pointerEvents="box-none">
          <ThemedView type="backgroundElement" style={[styles.sheet, { paddingBottom: insets.bottom + Spacing.three }]}>
            <View style={[styles.sheetHandle, { backgroundColor: theme.backgroundSelected }]} />
            <View style={styles.sheetHeaderRow}>
              <ThemedText type="subtitle" style={styles.sheetTitle}>
                Settings
              </ThemedText>
              <Pressable onPress={() => setSettingsOpen(false)} hitSlop={8}>
                <SymbolView name={CLOSE_ICON} tintColor={theme.textSecondary} size={18} />
              </Pressable>
            </View>

            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionLabel}>
              Nons account
            </ThemedText>
            <Pressable
              onPress={() => Linking.openURL(`${NONS_LOGIN_URL}/u/${user.username}/edit`)}
              style={[styles.linkRow, { borderColor: theme.backgroundSelected }]}>
              <ThemedText type="small" style={styles.linkRowText}>
                Edit profile on nons
              </ThemedText>
              <SymbolView name={OPEN_ICON} tintColor={theme.textSecondary} size={14} />
            </Pressable>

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

            <Pressable
              onPress={() => {
                setSettingsOpen(false);
                logout();
              }}
              style={styles.sheetLogoutRow}>
              <SymbolView name={LOGOUT_ICON} tintColor="#ff6b6b" size={16} />
              <ThemedText type="small" style={styles.sheetLogoutText}>
                Log out
              </ThemedText>
            </Pressable>
          </ThemedView>
        </View>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  centerText: {
    textAlign: 'center',
  },
  fullSafeArea: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.one,
  },
  settingsButton: {
    padding: Spacing.one,
  },
  modalBackdrop: {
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
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: Spacing.two,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.three,
  },
  sheetTitle: {
    fontSize: 20,
    lineHeight: 24,
  },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: Spacing.three,
    marginBottom: Spacing.one,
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
  linkRowText: {
    flex: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.two,
  },
  sheetLogoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    marginTop: Spacing.two,
  },
  sheetLogoutText: {
    color: '#ff6b6b',
    fontWeight: '700',
  },
});

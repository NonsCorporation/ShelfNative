import { Link } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileContent } from '@/components/profile-content';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';

const SETTINGS_ICON = { ios: 'gearshape' as const, android: 'settings' as const, web: 'settings' as const };

export default function UserScreen() {
  const theme = useTheme();
  const { isAuthenticated, isLoading, user } = useAuth();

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
          <View />
          <Link href="/settings" asChild>
            <Pressable hitSlop={10} style={styles.settingsButton}>
              <SymbolView name={SETTINGS_ICON} tintColor={theme.textSecondary} size={20} />
            </Pressable>
          </Link>
        </View>
        <ProfileContent />
      </SafeAreaView>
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
});

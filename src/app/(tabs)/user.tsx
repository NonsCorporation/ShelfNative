import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';

export default function UserScreen() {
  const theme = useTheme();
  const { isAuthenticated, isLoading, user, logout } = useAuth();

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

  const displayName = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.username;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <Image
          source={user.avatar ? { uri: user.avatar } : undefined}
          style={[styles.avatar, { backgroundColor: theme.backgroundElement }]}
          contentFit="cover"
        />
        <ThemedText type="title" style={styles.name}>
          {displayName}
        </ThemedText>
        <ThemedText themeColor="textSecondary">@{user.username}</ThemedText>

        <Pressable onPress={() => logout()} style={styles.logoutButton}>
          <ThemedText type="linkPrimary">Log out</ThemedText>
        </Pressable>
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
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    marginBottom: Spacing.two,
  },
  name: {
    fontSize: 24,
    lineHeight: 28,
    textAlign: 'center',
  },
  logoutButton: {
    marginTop: Spacing.four,
  },
});

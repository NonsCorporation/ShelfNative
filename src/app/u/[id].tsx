import { useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileContent } from '@/components/profile-content';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const BACK_ICON = { ios: 'chevron.left' as const, android: 'arrow_back' as const, web: 'arrow_back' as const };

// Viewing any user's profile by nons username — a thin shell (back button +
// safe area) around the shared ProfileContent (see components/profile-
// content.tsx), which also powers the "Mine" tab directly for the
// signed-in user (see (tabs)/user.tsx) so that case needs no extra tap.
export default function ProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Pressable onPress={() => router.back()} style={styles.backButton} hitSlop={12}>
          <SymbolView name={BACK_ICON} tintColor={theme.text} size={20} />
        </Pressable>
        <ProfileContent usernameOverride={id} />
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
  },
  backButton: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.one,
  },
});

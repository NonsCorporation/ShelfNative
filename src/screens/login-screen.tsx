import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';

// shelf-native has no account system of its own — logging in here means
// opening nons's own hosted login/signup page and getting handed back a
// session once it succeeds (see auth-context.tsx). There's no native form to
// keep in sync with nons-client's login rules (password resets, username
// validation, Google, ...); this screen is just the door to it. It's
// presented as a modal route (src/app/login.tsx), so it dismisses itself once
// the shared session is confirmed rather than the app gating everything
// behind it.
export function LoginScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { isAuthenticated, login, error, clearError } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated && router.canGoBack()) router.back();
  }, [isAuthenticated, router]);

  async function handlePress() {
    if (submitting) return;
    setSubmitting(true);
    clearError();
    await login();
    setSubmitting(false);
  }

  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={[styles.brand, { color: theme.text }]}>shelf</Text>
          <Text style={[styles.tagline, { color: theme.textSecondary }]}>Signed in with your nons account</Text>

          {error ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={handlePress}
            disabled={submitting}
            style={[styles.primaryButton, submitting && styles.buttonDisabled]}>
            {submitting ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Continue with nons</Text>}
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  brand: {
    fontSize: 32,
    fontWeight: '600',
  },
  tagline: {
    opacity: 0.6,
    fontSize: 13,
    marginBottom: Spacing.three,
  },
  primaryButton: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#208AEF',
    borderRadius: 12,
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  errorBanner: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: 'rgba(255,107,107,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,107,107,0.3)',
    borderRadius: 12,
    padding: Spacing.two + 4,
  },
  errorText: {
    color: '#ff6b6b',
    fontSize: 12,
  },
});

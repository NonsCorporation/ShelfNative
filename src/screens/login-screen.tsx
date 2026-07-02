import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { STATUS_COLOR } from '@/lib/media';

// A handful of muted "book spine" rectangles floating behind the content —
// reusing the shelf-status palette (STATUS_COLOR) so even this decoration
// stays on-brand rather than being arbitrary colors. Static, not real covers:
// this screen has no session yet, so no network calls belong here.
const SPINES: { color: string; top: `${number}%`; left: `${number}%`; width: number; height: number; rotate: string }[] = [
  { color: STATUS_COLOR.wishlist, top: '8%', left: '-6%', width: 46, height: 130, rotate: '-14deg' },
  { color: STATUS_COLOR.active, top: '14%', left: '82%', width: 40, height: 110, rotate: '10deg' },
  { color: STATUS_COLOR.done, top: '68%', left: '86%', width: 44, height: 120, rotate: '-8deg' },
  { color: STATUS_COLOR.dnf, top: '74%', left: '-8%', width: 42, height: 100, rotate: '12deg' },
  { color: STATUS_COLOR.active, top: '42%', left: '-10%', width: 36, height: 90, rotate: '6deg' },
];

// shelf-native has no account system of its own — logging in here means
// opening nons's own hosted login/signup page and getting handed back a
// session once it succeeds (see auth-context.tsx). There's no native form to
// keep in sync with nons-client's login rules (password resets, username
// validation, Google, ...); this screen is just the door to it. Root layout
// (_layout.tsx) hard-gates on isAuthenticated via Stack.Protected, so once
// login() resolves, expo-router swaps this screen out for the tabs on its
// own — no manual dismiss/back-navigation needed here.
//
// Always dark, regardless of the system color scheme — an auth/branding
// screen, not a themed content screen (matches how most apps treat this one
// differently from the rest of the UI).
export function LoginScreen() {
  const { login, error, clearError } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  async function handlePress() {
    if (submitting) return;
    setSubmitting(true);
    clearError();
    await login();
    setSubmitting(false);
  }

  return (
    <View style={styles.page}>
      {SPINES.map((s, i) => (
        <View
          key={i}
          pointerEvents="none"
          style={[
            styles.spine,
            {
              backgroundColor: s.color,
              top: s.top,
              left: s.left,
              width: s.width,
              height: s.height,
              transform: [{ rotate: s.rotate }],
            },
          ]}
        />
      ))}

      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <View style={styles.markBadge}>
            <Image source={require('@/assets/images/shelf-mark.png')} style={styles.mark} contentFit="contain" />
          </View>

          <Text style={styles.brand}>Shelf</Text>
          <Text style={styles.brandSub}>:: Nons</Text>
          <Text style={styles.tagline}>Track what you read and watch.</Text>

          {error ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={handlePress}
            disabled={submitting}
            style={[styles.primaryButton, submitting && styles.buttonDisabled]}>
            {submitting ? (
              <ActivityIndicator color="#0d0d0e" />
            ) : (
              <>
                <Image source={require('@/assets/images/nons-mark.png')} style={styles.buttonIcon} contentFit="contain" />
                <Text style={styles.primaryButtonText}>Continue with Nons</Text>
              </>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#0d0d0e',
    overflow: 'hidden',
  },
  spine: {
    position: 'absolute',
    borderRadius: Spacing.one,
    opacity: 0.16,
  },
  safeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  markBadge: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  mark: {
    width: 44,
    height: 44,
  },
  brand: {
    color: '#f5f5f5',
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  brandSub: {
    color: '#9b9b9b',
    fontSize: 15,
    fontWeight: '500',
    marginTop: -Spacing.one,
  },
  tagline: {
    color: '#9b9b9b',
    fontSize: 13,
    marginTop: Spacing.two,
    marginBottom: Spacing.three,
    textAlign: 'center',
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    paddingVertical: Spacing.three,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonIcon: {
    width: 18,
    height: 18,
  },
  primaryButtonText: {
    color: '#0d0d0e',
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
    marginBottom: Spacing.one,
  },
  errorText: {
    color: '#ff6b6b',
    fontSize: 12,
  },
});

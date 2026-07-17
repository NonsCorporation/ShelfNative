import { GlassView, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Tappable } from '@/components/tappable';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';

// See custom-tab-bar.tsx for the same guard: GlassView renders Apple's real
// iOS 26 Liquid Glass material and needs this check before use, everywhere
// else it falls back to a plain View on its own.
const GLASS_AVAILABLE = isGlassEffectAPIAvailable();

// System icons (SF Symbols on iOS, Material Symbols on Android/web — same
// SymbolView used throughout the app) floating faintly behind the content,
// a nod to shelf's two media types (books, film/series) instead of an
// arbitrary pattern.
const DECOR_ICON = {
  book: { ios: 'book.closed.fill', android: 'menu_book', web: 'menu_book' },
  film: { ios: 'film.fill', android: 'movie', web: 'movie' },
} as const;

const DECOR: { kind: keyof typeof DECOR_ICON; top: `${number}%`; left: `${number}%`; size: number; rotate: string; opacity: number }[] = [
  { kind: 'book', top: '5%', left: '-4%', size: 64, rotate: '-16deg', opacity: 0.07 },
  { kind: 'film', top: '9%', left: '80%', size: 52, rotate: '12deg', opacity: 0.06 },
  { kind: 'book', top: '68%', left: '84%', size: 56, rotate: '-10deg', opacity: 0.065 },
  { kind: 'film', top: '74%', left: '-6%', size: 48, rotate: '14deg', opacity: 0.055 },
  { kind: 'book', top: '2%', left: '58%', size: 40, rotate: '9deg', opacity: 0.05 },
  { kind: 'film', top: '30%', left: '90%', size: 36, rotate: '-8deg', opacity: 0.05 },
  { kind: 'book', top: '88%', left: '52%', size: 44, rotate: '11deg', opacity: 0.06 },
  { kind: 'book', top: '46%', left: '-8%', size: 50, rotate: '-12deg', opacity: 0.055 },
  { kind: 'film', top: '55%', left: '68%', size: 34, rotate: '6deg', opacity: 0.045 },
  { kind: 'book', top: '18%', left: '8%', size: 30, rotate: '-5deg', opacity: 0.04 },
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
      {DECOR.map((d, i) => (
        <Animated.View
          key={i}
          entering={FadeIn.delay(i * 40).duration(600)}
          pointerEvents="none"
          style={[
            styles.decorItem,
            {
              top: d.top,
              left: d.left,
              transform: [{ rotate: d.rotate }],
            },
          ]}>
          <SymbolView name={DECOR_ICON[d.kind]} size={d.size} tintColor={`rgba(245,245,245,${d.opacity})`} />
        </Animated.View>
      ))}

      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Animated.View entering={FadeInDown.duration(450)} style={styles.markWrap}>
            {GLASS_AVAILABLE ? (
              <GlassView glassEffectStyle="regular" style={styles.markBadge}>
                <Image source={require('@/assets/images/shelf-mark.png')} style={styles.mark} contentFit="contain" />
              </GlassView>
            ) : (
              <View style={[styles.markBadge, styles.markBadgeFallback]}>
                <Image source={require('@/assets/images/shelf-mark.png')} style={styles.mark} contentFit="contain" />
              </View>
            )}
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(80).duration(450)} style={styles.titleGroup}>
            <View style={styles.brandRow}>
              <Text style={styles.brand}>Shelf</Text>
              <View style={styles.brandDivider} />
              <Text style={styles.brandSub}>Nons</Text>
            </View>
            <Text style={styles.tagline}>Track what you read and watch.</Text>
          </Animated.View>

          {error ? (
            <Animated.View entering={FadeInDown.duration(300)} style={styles.errorBanner}>
              <SymbolView
                name={{ ios: 'exclamationmark.triangle.fill', android: 'error', web: 'error' }}
                size={14}
                tintColor="#ff6b6b"
              />
              <Text style={styles.errorText}>{error}</Text>
            </Animated.View>
          ) : null}

          <Animated.View entering={FadeInDown.delay(160).duration(450)} style={styles.buttonWrap}>
            <Tappable
              onPress={handlePress}
              disabled={submitting}
              scaleTo={0.97}
              style={[styles.primaryButton, submitting && styles.buttonDisabled]}>
              {submitting ? (
                <ActivityIndicator color="#0d0d0e" />
              ) : (
                <>
                  <Image source={require('@/assets/images/nons-mark.png')} style={styles.buttonIcon} contentFit="contain" />
                  <Text style={styles.primaryButtonText}>Continue with Nons</Text>
                </>
              )}
            </Tappable>
            <Text style={styles.disclaimer}>You'll sign in on nonsapp.com and come right back.</Text>
          </Animated.View>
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
  decorItem: {
    position: 'absolute',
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
  markWrap: {
    marginBottom: Spacing.one,
  },
  markBadge: {
    width: 92,
    height: 92,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  markBadgeFallback: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  mark: {
    width: 46,
    height: 46,
  },
  titleGroup: {
    alignItems: 'center',
    gap: Spacing.one,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  brand: {
    color: '#f5f5f5',
    fontSize: 36,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  brandDivider: {
    width: StyleSheet.hairlineWidth,
    height: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  brandSub: {
    color: '#9b9b9b',
    fontSize: 17,
    fontWeight: '500',
  },
  tagline: {
    color: '#8a8a8a',
    fontSize: 14,
    marginTop: Spacing.one,
    textAlign: 'center',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    width: '100%',
    maxWidth: 320,
    backgroundColor: 'rgba(255,107,107,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,107,107,0.3)',
    borderRadius: 12,
    paddingVertical: Spacing.two + 4,
    paddingHorizontal: Spacing.three,
  },
  errorText: {
    flex: 1,
    color: '#ff6b6b',
    fontSize: 12,
  },
  buttonWrap: {
    width: '100%',
    alignItems: 'center',
    marginTop: Spacing.two,
    gap: Spacing.three,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#f5f5f5',
    borderRadius: 14,
    paddingVertical: Spacing.three,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 6,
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
  disclaimer: {
    color: '#5f5f5f',
    fontSize: 11,
    textAlign: 'center',
  },
});

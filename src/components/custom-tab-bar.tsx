import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { GlassView, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useThemeMode } from '@/contexts/theme-context';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// GlassView renders Apple's real iOS 26 Liquid Glass material (UIVisualEffect
// View) — falls back to a plain View everywhere else, per expo-glass-effect's
// own docs. isGlassEffectAPIAvailable() is the officially recommended guard
// (some iOS 26 betas exposed the type without the underlying API, which
// crashes on use) rather than trusting the fallback alone.
const GLASS_AVAILABLE = isGlassEffectAPIAvailable();

// Ported from nons-library's mobile bottom nav (components/layout/Header.tsx
// ~L235-380): a floating pill, centered and inset from the bottom, rather
// than a full-width docked bar. Colors below are pulled straight from
// globals.css since they're translucent overlays (--bg at ~92%, --border-
// subtle, --surface) that don't map onto shelf-native's five-token theme.
const PILL_COLORS = {
  light: {
    bg: 'rgba(244,244,244,0.92)', // --bg (nonslightbg) at ~92%
    border: 'rgba(0,0,0,0.05)', // --border-subtle
    activeBg: 'rgba(0,0,0,0.035)', // --surface
    activeBorder: 'rgba(0,0,0,0.08)',
    text: '#1a1a1a', // --text
    textMuted: '#6e6e6e', // --text-muted
  },
  dark: {
    bg: 'rgba(13,13,14,0.92)', // --bg (nonsdarkbg) at ~92%
    border: 'rgba(255,255,255,0.06)', // --border-subtle
    activeBg: 'rgba(255,255,255,0.04)', // --surface
    activeBorder: 'rgba(255,255,255,0.08)',
    text: '#f5f5f5', // --text
    textMuted: '#9b9b9b', // --text-muted
  },
};

// route.name -> label + icon, in the fixed visual order nons-library uses
// (Home, Discover, Library, Statistics, Profile) — independent of file/
// registration order, same trick as nons-native's own tab bar
// (state.routes.findIndex).
const TAB_ORDER: { name: string; label: string; icon: SymbolViewProps['name'] }[] = [
  { name: 'home', label: 'Home', icon: { ios: 'house', android: 'home', web: 'home' } },
  { name: 'discover', label: 'Discover', icon: { ios: 'safari', android: 'explore', web: 'explore' } },
  { name: 'index', label: 'Library', icon: { ios: 'books.vertical', android: 'collections_bookmark', web: 'collections_bookmark' } },
  { name: 'statistics', label: 'Statistics', icon: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' } },
  { name: 'user', label: 'Profile', icon: { ios: 'person.circle', android: 'account_circle', web: 'account_circle' } },
];

// The selected tab's highlight pill grows in smoothly from slightly smaller
// than full size, rather than just appearing — reads as the background
// "expanding" into place on tab change instead of a flat instant swap.
function TabButton({
  focused,
  onPress,
  icon,
  label,
  colors,
  avatar,
}: {
  focused: boolean;
  onPress: () => void;
  icon: SymbolViewProps['name'];
  label: string;
  colors: (typeof PILL_COLORS)['light'];
  avatar?: string;
}) {
  const scale = useSharedValue(1);

  useEffect(() => {
    if (focused) {
      scale.value = 0.85;
      scale.value = withTiming(1, { duration: 160, easing: Easing.out(Easing.cubic) });
    }
  }, [focused, scale]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedPressable
      onPress={onPress}
      style={[styles.tabButton, focused && { backgroundColor: colors.activeBg, borderColor: colors.activeBorder }, animatedStyle]}>
      {avatar ? (
        <Image source={{ uri: avatar }} style={styles.avatar} contentFit="cover" />
      ) : (
        <SymbolView name={icon} tintColor={focused ? colors.text : colors.textMuted} size={20} />
      )}
      <Text style={[styles.tabLabel, { color: focused ? colors.text : colors.textMuted }]}>{label}</Text>
    </AnimatedPressable>
  );
}

export function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useThemeMode();
  const colors = PILL_COLORS[colorScheme];
  const { user } = useAuth();

  const pillStyle = [styles.pill, { backgroundColor: colors.bg, borderColor: colors.border }];
  const tabs = (
    <>
      {TAB_ORDER.map((tab) => {
        const routeIndex = state.routes.findIndex((r) => r.name === tab.name);
        if (routeIndex === -1) return null;
        const route = state.routes[routeIndex];
        const focused = state.index === routeIndex;
        const options = descriptors[route.key]?.options;
        const label = typeof options?.title === 'string' ? options.title : tab.label;

        function onPress() {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        }

        return (
          <TabButton
            key={route.key}
            focused={focused}
            onPress={onPress}
            icon={tab.icon}
            label={label}
            colors={colors}
            avatar={tab.name === 'user' ? user?.avatar : undefined}
          />
        );
      })}
    </>
  );

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: Math.max(insets.bottom, Spacing.two) + Spacing.two }]}>
      {/* GlassView renders Apple's real iOS 26 Liquid Glass material; the
          rgba tint in pillStyle is both the everyday look (Android, iOS <
          26) and GlassView's own visual fallback, so the bar reads the same
          either way — GlassView on top just adds the real frosted blur and
          touch-reactive squish where the OS actually supports it. */}
      {GLASS_AVAILABLE ? (
        <GlassView glassEffectStyle="regular" isInteractive style={pillStyle}>
          {tabs}
        </GlassView>
      ) : (
        <View style={pillStyle}>{tabs}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.two,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 12,
  },
  tabButton: {
    alignItems: 'center',
    gap: 3,
    borderRadius: Spacing.three,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one + 1,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '500',
  },
  avatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
});

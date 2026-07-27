import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { GlassView, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useThemeMode } from '@/contexts/theme-context';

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
//
// Icons are Ionicons rather than SF Symbols/Material Symbols: nons-library's
// own nav is react-icons/io5, which is this same set, so the app reads as the
// same product on every platform instead of picking up each OS's house style.
// The names below are the direct equivalents of Header.tsx's Io*Outline
// imports (IoHomeOutline, IoCompassOutline, IoLibraryOutline,
// IoCalendarOutline, IoPersonOutline).
const TAB_ORDER: { name: string; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { name: 'index', label: 'Home', icon: 'home-outline' },
  { name: 'discover', label: 'Discover', icon: 'compass-outline' },
  { name: 'library', label: 'Library', icon: 'library-outline' },
  { name: 'statistics', label: 'Statistics', icon: 'calendar-outline' },
  { name: 'user', label: 'Profile', icon: 'person-outline' },
];

// Only the selected tab's grey highlight animates — it grows and fades into
// place behind the icon/label, which themselves stay put. Scaling the whole
// button (icon and text included) is what read as a "pop" on tap.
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
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  colors: (typeof PILL_COLORS)['light'];
  avatar?: string;
}) {
  // 0 = unselected, 1 = selected. Driving both the scale and the opacity off
  // one value keeps the grow and the fade in step, and animating on deselect
  // too means the outgoing tab's highlight shrinks away rather than vanishing.
  const progress = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(focused ? 1 : 0, { duration: 180, easing: Easing.out(Easing.cubic) });
  }, [focused, progress]);

  const highlightStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.8, 1]) }],
  }));

  return (
    <Pressable onPress={onPress} style={styles.tabButton}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.tabHighlight,
          { backgroundColor: colors.activeBg, borderColor: colors.activeBorder },
          highlightStyle,
        ]}
      />
      {avatar ? (
        <Image source={{ uri: avatar }} style={styles.avatar} contentFit="cover" />
      ) : (
        <Ionicons name={icon} color={focused ? colors.text : colors.textMuted} size={20} />
      )}
      <Text style={[styles.tabLabel, { color: focused ? colors.text : colors.textMuted }]}>{label}</Text>
    </Pressable>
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
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one + 1,
  },
  // Sits behind the icon/label as an absolute fill so it can scale on its own
  // without nudging them — the border lives here (not on tabButton) so an
  // unselected tab has no border to fade against.
  tabHighlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: Spacing.three,
    borderWidth: 1,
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

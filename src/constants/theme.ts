/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

// Matches nons-library's actual palette (globals.css --bg/--text/--text-muted/
// --container/--container-2), so shelf-native's cards and backgrounds read as
// the same product rather than an invented set of greys.
export const Colors = {
  light: {
    text: '#1a1a1a', // --text
    background: '#f4f4f4', // --bg (nonslightbg)
    backgroundElement: '#ffffff', // --container (nonslightcontainer) — card bg
    backgroundSelected: '#f3f3f6', // --container-2
    textSecondary: '#6e6e6e', // --text-muted (nonslightgray)
  },
  dark: {
    text: '#f5f5f5', // --text (nonswhitetext)
    background: '#0d0d0e', // --bg (nonsdarkbg)
    backgroundElement: '#1c1c1f', // --container (nonscontainerbg) — card bg
    backgroundSelected: '#252528', // --container-2 (nonscontainer2bg)
    textSecondary: '#9b9b9b', // --text-muted
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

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
    background: '#d6d6d6', // --bg (nonslightbg)
    backgroundElement: '#eeeeee', // --container (nonslightcontainer) — card bg
    backgroundSelected: '#e0e0e0', // --container-2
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

// How much bottom padding a scrollable screen needs so its last content
// clears the floating pill tab bar (see components/custom-tab-bar.tsx) —
// the pill's own height (~71: icon + label + both paddings) plus its bottom
// offset from the screen edge (safe-area inset, at least Spacing.two, plus
// another Spacing.two — see custom-tab-bar.tsx's `wrap` style), plus a little
// breathing room. These are pre-existing values that undercounted the actual
// floating bar (it used to be a plain docked bar), which is why content like
// the library's "Showing X of Y" footer was ending up hidden behind it.
export const BottomTabInset = Platform.select({ ios: 130, android: 115 }) ?? 0;
export const MaxContentWidth = 800;

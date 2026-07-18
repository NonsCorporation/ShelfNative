import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AuthProvider, useAuth } from '@/contexts/auth-context';
import { CollectionProvider } from '@/contexts/collection-context';
import { ListProvider } from '@/contexts/list-context';
import { PreferencesProvider } from '@/contexts/preferences-context';
import { ThemeModeProvider, useThemeMode } from '@/contexts/theme-context';

SplashScreen.preventAutoHideAsync();

// shelf-native has no account system of its own — it shares the nons SSO
// identity (see contexts/auth-context.tsx). Stack.Protected hard-gates the
// tabs + media pages behind isAuthenticated: logging out unmounts them
// (and expo-router redirects away automatically, since the current route is
// no longer in the guarded set), landing on login as the only reachable
// screen instead of leaving the tab bar/shell visible underneath.
function RootNavigator() {
  const { isAuthenticated, isLoading } = useAuth();
  // Nothing to render yet — the initial /api/auth/me check hasn't resolved,
  // so we don't know which branch to mount. AnimatedSplashOverlay (above,
  // outside this component) covers this brief window visually.
  if (isLoading) return null;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={isAuthenticated}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="media/[id]" />
        <Stack.Screen
          name="search"
          options={{ presentation: 'modal', animation: 'slide_from_right', animationDuration: 100 }}
        />
        <Stack.Screen name="list/[id]" />
        <Stack.Screen name="challenge/[uuid]" />
        <Stack.Screen name="u/[id]" />
        <Stack.Screen name="u/[id]/library" />
        <Stack.Screen name="statistics" />
        <Stack.Screen name="settings" />
      </Stack.Protected>
      <Stack.Protected guard={!isAuthenticated}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}

function ThemedApp() {
  const { colorScheme } = useThemeMode();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <AuthProvider>
        <PreferencesProvider>
          <CollectionProvider>
            <ListProvider>
              <RootNavigator />
            </ListProvider>
          </CollectionProvider>
        </PreferencesProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <ThemeModeProvider>
      <ThemedApp />
    </ThemeModeProvider>
  );
}

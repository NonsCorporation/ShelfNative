import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AuthProvider } from '@/contexts/auth-context';

SplashScreen.preventAutoHideAsync();

// shelf-native has no account system of its own — it shares the nons SSO
// identity (see contexts/auth-context.tsx). For now the tab navigator stays
// the default screen regardless of auth state; "login" is just another
// pushable route (presented as a modal) rather than a hard gate in front of
// the whole app.
export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <AuthProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="login" options={{ presentation: 'modal' }} />
          <Stack.Screen name="media/[id]" />
        </Stack>
      </AuthProvider>
    </ThemeProvider>
  );
}

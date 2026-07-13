import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const SEARCH_ICON = { ios: 'magnifyingglass' as const, android: 'search' as const, web: 'search' as const };
const BUTTON_SIZE = 36;

// Opens /search as a modal (see the "search" Stack.Screen in app/_layout.tsx,
// presentation: 'modal' with a slow slide_from_right) rather than expanding
// inline — shelf-native has no live search-results dropdown to grow into, so
// the modal's own slide-in is the "expand" moment instead of the button.
export function ExpandableSearch() {
  const theme = useTheme();
  const router = useRouter();

  return (
    <Pressable
      onPress={() => router.push('/search')}
      hitSlop={Spacing.two}
      style={[styles.button, { backgroundColor: theme.backgroundElement }]}
    >
      <SymbolView name={SEARCH_ICON} tintColor={theme.textSecondary} size={16} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

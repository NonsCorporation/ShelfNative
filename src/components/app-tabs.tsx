import { Tabs } from 'expo-router';

import { CustomTabBar } from '@/components/custom-tab-bar';

// A floating pill nav (see custom-tab-bar.tsx) rather than an OS-styled tab
// bar, matching nons-library's own mobile nav — expo-router/unstable-native-
// tabs can't produce that look, so this uses plain Tabs with a fully custom
// tabBar instead.
export default function AppTabs() {
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      // Bottom-tabs has no transition at all by default (switching is an
      // instant swap) — 'shift' cross-fades the outgoing/incoming screens
      // with a slight lateral shift, closer to how iOS itself animates tab
      // switches than a hard cut.
      //
      // freezeOnBlur: every tab stays mounted once visited, so without this a
      // background screen still re-renders whenever its own state settles
      // (late fetches, per-item progress enrichment) — competing for the JS
      // thread with whichever tab you're actually looking at. Freezing blurred
      // screens keeps that work off the thread until you return to them.
      screenOptions={{ headerShown: false, animation: 'shift', freezeOnBlur: true }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="discover" options={{ title: 'Discover' }} />
      <Tabs.Screen name="library" options={{ title: 'Library' }} />
      <Tabs.Screen name="statistics" options={{ title: 'Statistics' }} />
      <Tabs.Screen name="user" options={{ title: 'Profile' }} />
    </Tabs>
  );
}

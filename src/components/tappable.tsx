import * as Haptics from 'expo-haptics';
import { forwardRef } from 'react';
import { Pressable, type PressableProps, type View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// expo-haptics needs the native module linked (a dev-client/production build,
// not Expo Go, and a fresh native build after it's added) — on setups where
// it isn't, impactAsync rejects. Feedback is a nice-to-have, so swallow that
// rather than letting an unhandled rejection surface as a crash log.
function tick(style: Haptics.ImpactFeedbackStyle) {
  Haptics.impactAsync(style).catch(() => {});
}

// A drop-in Pressable replacement (works as a Link `asChild` target too)
// that adds press feedback: scales down and dims slightly while held,
// springs back on release, and fires a light haptic tick on press — the
// "lightning" touch feedback plain Pressables in this app don't have. Swap
// a Pressable for this anywhere the tap target is a card, tile, or chip.
export const Tappable = forwardRef<View, PressableProps & { scaleTo?: number; haptics?: boolean }>(
  ({ onPress, onLongPress, style, scaleTo = 0.94, haptics = true, ...rest }, ref) => {
    const scale = useSharedValue(1);
    const opacity = useSharedValue(1);

    const animatedStyle = useAnimatedStyle(() => ({
      transform: [{ scale: scale.value }],
      opacity: opacity.value,
    }));

    return (
      <AnimatedPressable
        ref={ref}
        {...rest}
        onPressIn={(e) => {
          scale.value = withTiming(scaleTo, { duration: 90 });
          opacity.value = withTiming(0.85, { duration: 90 });
          rest.onPressIn?.(e);
        }}
        onPressOut={(e) => {
          scale.value = withTiming(1, { duration: 180 });
          opacity.value = withTiming(1, { duration: 180 });
          rest.onPressOut?.(e);
        }}
        onPress={(e) => {
          if (haptics) tick(Haptics.ImpactFeedbackStyle.Light);
          onPress?.(e);
        }}
        onLongPress={
          onLongPress &&
          ((e) => {
            if (haptics) tick(Haptics.ImpactFeedbackStyle.Medium);
            onLongPress(e);
          })
        }
        style={[style, animatedStyle]}>
        {rest.children}
      </AnimatedPressable>
    );
  }
);
Tappable.displayName = 'Tappable';

import { ReactNode, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

// react-native's own `<Modal animationType="slide">` animates the *whole*
// modal, backdrop included — so the dark scrim wipes up from the bottom with
// the panel instead of fading in place, which is what reads as cheap. This
// drives the two independently, the way a real bottom sheet behaves: scrim
// fades, panel slides.
//
// It also solves the exit animation. A Modal drops its children the moment
// `visible` goes false, so an `exiting` animation never gets to play; keeping
// our own `mounted` flag lets the close animation finish before the Modal
// actually goes away.
const DURATION = 260;
const EASING = Easing.bezier(0.32, 0.72, 0, 1);

export function BottomSheet({
  visible,
  onClose,
  children,
  /** Tap-outside-to-dismiss. Off for sheets mid-edit that shouldn't be lost to a stray tap. */
  dismissOnBackdropPress = true,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  dismissOnBackdropPress?: boolean;
}) {
  const { height: windowHeight } = useWindowDimensions();
  // Stays true through the closing animation, so the panel can slide out
  // before the Modal unmounts it.
  const [mounted, setMounted] = useState(visible);
  // The panel's own height, so it travels exactly its own length rather than
  // the whole screen — otherwise a short sheet covers most of that distance
  // off-screen and appears to jump in late.
  const [panelHeight, setPanelHeight] = useState(0);
  const progress = useSharedValue(0);

  // Adjusted during render rather than in an effect: an effect would commit
  // the closed state first and only then mount, so the panel would flash at
  // its final position for a frame before the animation started. (Same
  // render-phase pattern expo-router's own BottomTabView uses to track which
  // tabs have been loaded.)
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (!mounted) return;
    progress.value = withTiming(visible ? 1 : 0, { duration: DURATION, easing: EASING }, (finished) => {
      if (finished && !visible) runOnJS(setMounted)(false);
    });
  }, [visible, mounted, progress]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(progress.value, [0, 1], [panelHeight || windowHeight, 0]) }],
  }));

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismissOnBackdropPress ? onClose : undefined} />
      </Animated.View>
      <View style={styles.wrap} pointerEvents="box-none">
        <Animated.View
          onLayout={(e) => setPanelHeight(e.nativeEvent.layout.height)}
          style={panelStyle}>
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
});

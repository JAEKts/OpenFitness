import { useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Art } from '@/components/art';
import { TapShape } from '@/components/tap';
import { usePickedBarHeight } from '@/components/picked-bar';
import { onInk, Txt } from '@/components/ui';
import { useWorkoutBar, workoutBarHeight } from '@/components/workout-bar';
import type { Picture } from '@/lib/art';
import { useLessMotion } from '@/lib/less-motion';
import { mix } from '@/lib/palette';
import { useRestBarHeight } from '@/state/rest';
import { hush, say, type Toast, useToast } from '@/state/toast';
import { useIsTyping } from '@/state/typing';
import { corner, gutter, useTabBarHeight, useTheme } from '@/theme';

/** How long a line stays. Anyone who needs more time can set that in Android, under Accessibility. */
const stays = { withUndo: 8000, onlyText: 4000 };

/** Out of the way of what's at the bottom of each page: the tabs and the rest timer. */
function usePlace() {
  const segments: string[] = useSegments();
  const { bottom, left, right } = useSafeAreaInsets();
  const hasWorkoutBar = useWorkoutBar() !== null;
  const restBar = useRestBarHeight();
  const pickedBar = usePickedBarHeight();
  const tabs = useTabBarHeight();
  const isOnTabs = segments[0] === '(tabs)';
  const isToday = isOnTabs && segments.length === 1;
  const taken = isOnTabs
    ? tabs + (hasWorkoutBar ? workoutBarHeight : 0) + (isToday ? pickedBar : 0)
    : segments[0] === 'workout'
      ? restBar
      : 0;
  // The keyboard covers all of that.
  const above = useIsTyping() ? 0 : bottom + taken;
  return { marginBottom: above + 16, paddingLeft: left + gutter, paddingRight: right + gutter };
}

/** From 0 to 1 for something that just came up. Right away with less motion. */
function useArrival(arrive: (value: Animated.Value) => Animated.CompositeAnimation) {
  const isStill = useLessMotion();
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (isStill) return value.setValue(1);
    const arrival = arrive(value);
    arrival.start();
    return () => arrival.stop();
  }, [isStill, value, arrive]);
  return value;
}
const rise = (value: Animated.Value) =>
  Animated.timing(value, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true });
const land = (value: Animated.Value) =>
  Animated.spring(value, { toValue: 1, delay: 100, speed: 9, bounciness: 14, useNativeDriver: true });

/** A picture that swings into its place. */
function Award({ art }: { art: Picture }) {
  const arrived = useArrival(land);
  const rotate = arrived.interpolate({ inputRange: [0, 1], outputRange: ['-35deg', '0deg'] });
  return (
    <Animated.View style={{ opacity: arrived, transform: [{ rotate }, { scale: arrived }] }}>
      <Art name={art} size={40} />
    </Animated.View>
  );
}

function Line({ toast }: { toast: Toast }) {
  const theme = useTheme();
  const arrived = useArrival(rise);
  const translateY = arrived.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });
  // A screen reader skips what can't be seen at all, so it doesn't start at nothing.
  const opacity = arrived.interpolate({ inputRange: [0, 1], outputRange: [0.05, 1] });
  return (
    <Animated.View
      style={[
        styles.bar,
        { backgroundColor: theme.ink, borderColor: theme.ground, opacity, transform: [{ translateY }] },
      ]}>
      {toast.art && <Award art={toast.art} />}
      <Txt numberOfLines={3} style={[styles.text, { color: theme.ground }]}>
        {toast.text}
      </Txt>
      {toast.undo && (
        <TapShape
          accessibilityRole="button"
          onPress={() => {
            toast.undo!();
            say('Undone');
          }}
          ripple={onInk}
          slop={4}
          shape={[styles.undo, { backgroundColor: mix(theme.ink, theme.ground, 0.16) }]}
          style={styles.inUndo}>
          <Txt style={[styles.undoLabel, { color: theme.ground }]}>Undo</Txt>
        </TapShape>
      )}
    </Animated.View>
  );
}

/** What just happened, in a line at the bottom of the page. */
export function ToastBar() {
  const place = usePlace();
  const toast = useToast();

  useEffect(() => {
    if (!toast) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isOld = false;
    const wait = (time: number) => {
      if (!isOld) timer = setTimeout(() => hush(toast), time);
    };
    const usual = toast.undo ? stays.withUndo : stays.onlyText;
    if (Platform.OS === 'android') AccessibilityInfo.getRecommendedTimeoutMillis(usual).then(wait, () => wait(usual));
    else wait(usual);
    return () => {
      isOld = true;
      clearTimeout(timer);
    };
  }, [toast]);

  return (
    <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={styles.page}>
      {/* Without collapsable, React Native leaves this view out, and a screen reader says nothing. */}
      <View accessibilityLiveRegion="polite" collapsable={false} pointerEvents="box-none" style={[styles.place, place]}>
        {toast && <Line key={toast.id} toast={toast} />}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, justifyContent: 'flex-end' },
  place: { width: '100%', maxWidth: 600, alignSelf: 'center' },
  // The border keeps it apart from the dark buttons and numbers behind it.
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingLeft: 16,
    paddingRight: 8,
    borderRadius: corner.button,
    borderWidth: 2,
  },
  text: { flex: 1, paddingVertical: 8 },
  undo: { borderRadius: corner.box },
  inUndo: { minHeight: 40, minWidth: 48, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  undoLabel: { fontWeight: '700' },
});

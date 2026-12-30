import { useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Txt } from '@/components/ui';
import { useWorkoutBar, workoutBarHeight } from '@/components/workout-bar';
import { hush, say, useToast } from '@/state/toast';
import { gutter, tabBarHeight, useTheme, useZoom } from '@/theme';

/** How long a line stays. Anyone who needs more time can set that in Android, under Accessibility. */
const stays = { withUndo: 8000, onlyText: 4000 };

function useIsTyping() {
  const [isTyping, setIsTyping] = useState(false);
  useEffect(() => {
    const listeners = [
      Keyboard.addListener('keyboardDidShow', () => setIsTyping(true)),
      Keyboard.addListener('keyboardDidHide', () => setIsTyping(false)),
    ];
    return () => listeners.forEach((listener) => listener.remove());
  }, []);
  return isTyping;
}

/** Out of the way of what's at the bottom of each page: the tabs, the rest timer, Today's plus button. */
function usePlace() {
  const segments: string[] = useSegments();
  const { bottom } = useSafeAreaInsets();
  const hasWorkoutBar = useWorkoutBar() !== null;
  const tabs = tabBarHeight(useZoom());
  const isOnTabs = segments[0] === '(tabs)';
  const taken = isOnTabs ? tabs + (hasWorkoutBar ? workoutBarHeight : 0) : segments[0] === 'workout' ? 76 : 0;
  const isToday = isOnTabs && segments.length === 1;
  // The keyboard covers all of that.
  const above = useIsTyping() ? 0 : bottom + taken;
  return { marginBottom: above + 16, paddingRight: gutter + (isToday ? 56 + 12 : 0) };
}

/** What just happened, in a line at the bottom of the page. */
export function ToastBar() {
  const theme = useTheme();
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
        {toast && (
          <View style={[styles.bar, { backgroundColor: theme.ink, borderColor: theme.ground }]}>
            <Txt numberOfLines={3} style={[styles.text, { color: theme.ground }]}>
              {toast.text}
            </Txt>
            {toast.undo && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  toast.undo!();
                  say('Undone');
                }}
                style={({ pressed }) => [styles.undo, pressed && styles.pressed]}>
                <Txt style={[styles.undoLabel, { color: theme.ground }]}>Undo</Txt>
              </Pressable>
            )}
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, justifyContent: 'flex-end' },
  place: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingLeft: gutter },
  // The border keeps it apart from the dark buttons and numbers behind it.
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingLeft: 16,
    borderRadius: 16,
    borderWidth: 2,
  },
  text: { flex: 1, paddingVertical: 8 },
  undo: { minHeight: 52, minWidth: 48, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  undoLabel: { fontWeight: '700', textDecorationLine: 'underline' },
  pressed: { opacity: 0.6 },
});

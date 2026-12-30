import Ionicons from '@expo/vector-icons/Ionicons';
import { useSegments } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Elapsed } from '@/components/elapsed';
import { Big, Txt } from '@/components/ui';
import { currentWorkout } from '@/db/workouts';
import { showClock } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { useQuery } from '@/state/database';
import { useRest } from '@/state/rest';
import { gutter, useTheme } from '@/theme';

export const workoutBarHeight = 52;

/** The workout that's going on, on the tabs that show a way back to it. The Workouts tab has its own. */
export function useWorkoutBar() {
  const segments: string[] = useSegments();
  const running = useQuery(({ db }) => currentWorkout(db), []);
  return segments[0] === '(tabs)' && segments[1] !== 'workouts' ? running : null;
}

/** The way back to a workout from the other tabs, with the time so far or the rest that's left. */
export function WorkoutBar() {
  const theme = useTheme();
  const running = useWorkoutBar();
  const rest = useRest();
  if (!running) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Continue ${running.name}`}
      onPress={() => openPage({ pathname: '/workout/[id]', params: { id: running.id } })}
      style={({ pressed }) => [
        styles.bar,
        { backgroundColor: theme.field, borderColor: theme.line },
        pressed && styles.pressed,
      ]}>
      <Ionicons name="barbell-outline" size={22} color={theme.ink} />
      <Txt numberOfLines={1} style={styles.name}>
        {running.name}
      </Txt>
      {rest ? (
        <>
          <Txt quiet>Rest</Txt>
          <Big size={18}>{rest.left === 0 ? 'over' : showClock(rest.left)}</Big>
        </>
      ) : (
        <Elapsed since={running.startedAt} />
      )}
      <Ionicons name="chevron-forward" size={22} color={theme.quiet} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: workoutBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: gutter,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  name: { flex: 1, fontWeight: '700' },
  pressed: { opacity: 0.6 },
});

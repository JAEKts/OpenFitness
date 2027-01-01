import { useSegments } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Tap } from '@/components/tap';
import { Elapsed } from '@/components/elapsed';
import { Big, big, Icon, Txt } from '@/components/ui';
import { currentWorkout } from '@/db/workouts';
import { showClock } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { useQuery } from '@/state/database';
import { useRest } from '@/state/rest';
import { gutter, useTheme } from '@/theme';

export const workoutBarHeight = 56;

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
  const { left, right } = useSafeAreaInsets();
  if (!running) return null;
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={`Continue ${running.name}`}
      onPress={() => openPage({ pathname: '/workout/[id]', params: { id: running.id } })}
      style={[
        styles.bar,
        { backgroundColor: theme.field, borderColor: theme.cardEdge },
        { paddingLeft: gutter + left, paddingRight: gutter + right },
      ]}>
      <Icon name="barbell" size={24} color={theme.ink} />
      <Txt numberOfLines={1} style={styles.name}>
        {running.name}
      </Txt>
      {rest ? (
        <>
          <Txt quiet>Rest</Txt>
          <Big size={big.line}>{rest.left === 0 ? 'over' : showClock(rest.left)}</Big>
        </>
      ) : (
        <Elapsed since={running.startedAt} />
      )}
      <Icon name="chevron-forward" size={20} color={theme.quiet} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: workoutBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
  },
  name: { flex: 1, fontWeight: '700' },
});

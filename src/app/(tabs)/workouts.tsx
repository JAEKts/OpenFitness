import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Elapsed } from '@/components/elapsed';
import { Big, Button, Header, Page, Rule, Txt } from '@/components/ui';
import { getWeightUnit } from '@/db/profile';
import { currentWorkout, recentWorkouts, startWorkout } from '@/db/workouts';
import { dayLabel, today, workoutName } from '@/lib/dates';
import { showWeight } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';

const open = (id: string) => router.push({ pathname: '/workout/[id]', params: { id } });

export default function Workouts() {
  const save = useSave();
  const { running, recent, unit } = useQuery(
    ({ db }) => ({ running: currentWorkout(db), recent: recentWorkouts(db), unit: getWeightUnit(db) }),
    [],
  );

  return (
    <Page header={<Header title="Workouts" />}>
      {running ? (
        <View style={styles.running}>
          <View style={styles.line}>
            <Txt kind="section" style={styles.grow}>
              {running.name}
            </Txt>
            <Elapsed since={running.startedAt} />
          </View>
          <Button label="Continue workout" onPress={() => open(running.id)} />
        </View>
      ) : (
        <View style={styles.running}>
          <Button
            label="Start workout"
            onPress={() => open(save(({ db }) => startWorkout(db, today(), workoutName(new Date()))))}
          />
        </View>
      )}

      {recent.length === 0 ? (
        <Txt quiet>{running ? 'Finished workouts will be listed here.' : 'Start empty and add exercises as you go. Finished workouts will be listed here.'}</Txt>
      ) : (
        <>
          <Txt kind="section" style={styles.heading}>
            Recent
          </Txt>
          {recent.map((workout) => (
            <View key={workout.id}>
              <Pressable
                accessibilityRole="button"
                onPress={() => open(workout.id)}
                style={({ pressed }) => [styles.line, styles.row, pressed && styles.pressed]}>
                <View style={styles.grow}>
                  <Txt>{workout.name}</Txt>
                  <Txt kind="small" quiet>
                    {dayLabel(workout.day)}
                  </Txt>
                </View>
                <View style={styles.totals}>
                  <Big size={18}>{workout.sets === 1 ? '1 set' : `${workout.sets} sets`}</Big>
                  {workout.volumeKg > 0 && (
                    <Txt kind="small" quiet>
                      {showWeight(workout.volumeKg, 'kg', unit, 0)} lifted
                    </Txt>
                  )}
                </View>
              </Pressable>
              <Rule />
            </View>
          ))}
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  running: { gap: 12, paddingTop: 8, paddingBottom: 24 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  heading: { paddingBottom: 4 },
  row: { minHeight: 60, paddingVertical: 10 },
  totals: { alignItems: 'flex-end' },
  pressed: { opacity: 0.6 },
});

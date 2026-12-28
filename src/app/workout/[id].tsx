import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Elapsed } from '@/components/elapsed';
import { SetHeadings, SetRow } from '@/components/set-row';
import { Sheet } from '@/components/sheet';
import { Button, Header, IconButton, Page, Rule, Txt } from '@/components/ui';
import { getWeightUnit } from '@/db/profile';
import {
  addSet,
  discardWorkout,
  finishWorkout,
  getExercises,
  getWorkout,
  type LoggedExercise,
  removeExercise,
  removeSet,
} from '@/db/workouts';
import { dayLabel } from '@/lib/dates';
import { useQuery, useSave } from '@/state/database';

type Asking =
  | { about: 'finish' | 'nothing ticked' | 'workout' }
  | { about: 'exercise'; exercise: LoggedExercise }
  | { about: 'set'; id: string; number: number; name: string };

export default function LiveWorkout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const save = useSave();
  const [asking, setAsking] = useState<Asking | null>(null);
  const { workout, exercises, unit } = useQuery(
    ({ db }) => ({ workout: getWorkout(db, id), exercises: getExercises(db, id), unit: getWeightUnit(db) }),
    [id],
  );
  const running = workout?.finishedAt === null;
  const sets = exercises.flatMap((exercise) => exercise.sets);
  const unticked = sets.filter((set) => !set.done).length;

  const close = () => setAsking(null);
  const leave = () => router.dismissTo('/');
  const goAddExercise = () => router.push({ pathname: '/add-exercise', params: { workout: id } });

  function finish() {
    save(({ db }) => finishWorkout(db, id));
    leave();
  }

  function askToFinish() {
    if (unticked === sets.length) setAsking({ about: 'nothing ticked' });
    else if (unticked > 0) setAsking({ about: 'finish' });
    else finish();
  }

  function discard() {
    leave();
    save(({ db }) => discardWorkout(db, id));
  }

  return (
    <Page
      header={
        <Header back title={workout?.name ?? 'Workout'}>
          <IconButton label="Workout options" icon="ellipsis-horizontal" onPress={() => setAsking({ about: 'workout' })} />
        </Header>
      }>
      {workout && (
        <View style={styles.status}>
          {running ? <Elapsed since={workout.startedAt} /> : <Txt quiet>{dayLabel(workout.day)}</Txt>}
        </View>
      )}

      {exercises.map((exercise) => (
        <View key={exercise.id} style={styles.exercise}>
          <View style={styles.name}>
            <Txt kind="section" style={styles.grow}>
              {exercise.name}
            </Txt>
            <IconButton
              label={`${exercise.name} options`}
              icon="ellipsis-horizontal"
              onPress={() => setAsking({ about: 'exercise', exercise })}
            />
          </View>
          {exercise.sets.length > 0 && <SetHeadings tracking={exercise.tracking} unit={unit} />}
          {exercise.sets.map((set, i) => (
            <SetRow
              key={set.id}
              set={set}
              number={i + 1}
              tracking={exercise.tracking}
              unit={unit}
              onOptions={() => setAsking({ about: 'set', id: set.id, number: i + 1, name: exercise.name })}
            />
          ))}
          <Button
            look="plain"
            icon="add"
            label="Add set"
            accessibilityLabel={`Add set to ${exercise.name}`}
            onPress={() => save(({ db }) => addSet(db, exercise.id))}
          />
          <Rule />
        </View>
      ))}

      <View style={styles.actions}>
        {exercises.length === 0 && <Txt quiet>Add your first exercise, then log each set as you go.</Txt>}
        <Button
          icon="add"
          label="Add exercise"
          look={exercises.length === 0 ? 'filled' : 'outlined'}
          onPress={goAddExercise}
        />
        {running && exercises.length > 0 && <Button label="Finish workout" onPress={askToFinish} />}
      </View>

      <Sheet
        open={asking?.about === 'finish'}
        onClose={close}
        title="Finish workout?"
        text={
          unticked === 1 ? 'One set isn’t ticked, so it will be left out.' : `${unticked} sets aren’t ticked, so they will be left out.`
        }>
        <Button label="Finish workout" onPress={finish} />
        <Button look="outlined" label="Keep going" onPress={close} />
      </Sheet>
      <Sheet
        open={asking?.about === 'nothing ticked'}
        onClose={close}
        title="Nothing is ticked yet"
        text="Tick a set to count it, or discard this workout.">
        <Button label="Keep going" onPress={close} />
        <Button look="outlined" icon="trash-outline" label="Discard workout" onPress={discard} />
      </Sheet>
      <Sheet
        open={asking?.about === 'workout'}
        onClose={close}
        title={workout?.name ?? 'Workout'}
        text="Discarding removes the whole workout, with every set in it.">
        <Button look="outlined" icon="trash-outline" label="Discard workout" onPress={discard} />
      </Sheet>
      <Sheet
        open={asking?.about === 'exercise'}
        onClose={close}
        title={asking?.about === 'exercise' ? asking.exercise.name : ''}>
        <Button
          look="outlined"
          icon="trash-outline"
          label="Remove from workout"
          onPress={() => {
            if (asking?.about === 'exercise') save(({ db }) => removeExercise(db, asking.exercise.id));
            close();
          }}
        />
      </Sheet>
      <Sheet
        open={asking?.about === 'set'}
        onClose={close}
        title={asking?.about === 'set' ? `${asking.name}, set ${asking.number}` : ''}>
        <Button
          look="outlined"
          icon="trash-outline"
          label="Remove set"
          onPress={() => {
            if (asking?.about === 'set') save(({ db }) => removeSet(db, asking.id));
            close();
          }}
        />
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  status: { paddingBottom: 4 },
  exercise: { paddingTop: 10 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  actions: { gap: 12, paddingTop: 20 },
});

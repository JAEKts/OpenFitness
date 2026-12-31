import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ExerciseList } from '@/components/exercise-list';
import { Sheet } from '@/components/sheet';
import { Button, Choice, Header, Page, Txt } from '@/components/ui';
import { createExercise } from '@/db/exercises';
import { addExercise, type Holder, swapExercise } from '@/db/sets';
import { getWorkout, lastTime } from '@/db/workouts';
import { goBack } from '@/lib/go-back';
import { musclesIn } from '@/lib/muscles';
import { capital } from '@/lib/text';
import { type Tracking, trackingLabel } from '@/lib/tracking';
import { useSave } from '@/state/database';
import { useRoomBelow } from '@/state/typing';
import { gutter } from '@/theme';

type MuscleGroup = keyof typeof musclesIn;

/** Picks one or more exercises for a workout or a template. With `swap`, one that takes the place of another. */
export default function AddExercises() {
  const { holder, id, swap } = useLocalSearchParams<{ holder: Holder; id: string; swap?: string }>();
  const save = useSave();
  const room = useRoomBelow();
  const [chosen, setChosen] = useState<string[]>([]);
  const [creating, setCreating] = useState<string | null>(null);
  const [group, setGroup] = useState<MuscleGroup | ''>('');

  function add() {
    save(({ db }) => {
      if (swap !== undefined) {
        swapExercise(db, holder, swap, chosen[0]!);
        return;
      }
      const workout = holder === 'workout' ? getWorkout(db, id) : null;
      for (const exerciseId of chosen) {
        // As many sets as last time, so there's nothing to add before you start.
        const last = workout ? lastTime(db, exerciseId, workout) : [];
        addExercise(db, holder, id, exerciseId, last.length > 0 ? last.map((set) => set.type) : undefined);
      }
    });
    goBack();
  }

  function create(tracking: Tracking) {
    const muscle = group === '' ? null : musclesIn[group][0];
    const made = save(({ db }) => createExercise(db, creating!, tracking, muscle));
    setChosen(swap === undefined ? [...chosen, made] : [made]);
    setCreating(null);
    setGroup('');
  }

  return (
    <Page scroll={false} header={<Header back title={swap === undefined ? 'Add exercises' : 'Swap for'} />}>
      <ExerciseList
        chosen={chosen}
        onPress={(exercise) =>
          setChosen(
            chosen.includes(exercise.id)
              ? chosen.filter((other) => other !== exercise.id)
              : [...(swap === undefined ? chosen : []), exercise.id],
          )
        }
        footer={(typed, exists, found) => (
          <View style={styles.own}>
            {typed !== '' && found === 0 && <Txt quiet>Nothing in the list matches “{typed}”.</Txt>}
            {typed !== '' && !exists && (
              <Button
                look="outlined"
                icon="add"
                label={`Create “${capital(typed)}”`}
                onPress={() => setCreating(capital(typed))}
              />
            )}
          </View>
        )}
      />
      {chosen.length > 0 && (
        <View style={[styles.bar, { paddingBottom: room + 12 }]}>
          <Button
            label={
              swap !== undefined ? 'Swap' : chosen.length === 1 ? 'Add 1 exercise' : `Add ${chosen.length} exercises`
            }
            onPress={add}
          />
        </View>
      )}
      <Sheet open={creating !== null} onClose={() => setCreating(null)} title={creating ?? ''}>
        <Txt kind="section" heading>
          Muscle group
        </Txt>
        <Choice
          options={(Object.keys(musclesIn) as MuscleGroup[]).map((name) => ({ value: name, label: name }))}
          value={group}
          onChange={(name) => setGroup(name === group ? '' : name)}
        />
        <Txt kind="section" heading style={styles.question}>
          What do you log for it?
        </Txt>
        {(Object.keys(trackingLabel) as Tracking[]).map((tracking) => (
          <Button key={tracking} look="outlined" label={trackingLabel[tracking]} onPress={() => create(tracking)} />
        ))}
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  own: { gap: 12 },
  bar: { paddingHorizontal: gutter, paddingTop: 12 },
  question: { paddingTop: 12 },
});

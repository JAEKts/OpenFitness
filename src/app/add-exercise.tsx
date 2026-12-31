import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ActionBar } from '@/components/action-bar';
import { ExerciseList } from '@/components/exercise-list';
import { Button, Header, Page } from '@/components/ui';
import { addExercise, type Holder, swapExercise } from '@/db/sets';
import { getWorkout, lastTime } from '@/db/workouts';
import { goBack } from '@/lib/go-back';
import { useSave } from '@/state/database';

/** Picks one or more exercises for a workout or a template. With `swap`, one that takes the place of another. */
export default function AddExercises() {
  const { holder, id, swap } = useLocalSearchParams<{ holder: Holder; id: string; swap?: string }>();
  const save = useSave();
  const [chosen, setChosen] = useState<string[]>([]);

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
        onMade={(id) => setChosen(swap === undefined ? [...chosen, id] : [id])}
      />
      {chosen.length > 0 && (
        <ActionBar>
          <Button
            label={
              swap !== undefined ? 'Swap' : chosen.length === 1 ? 'Add 1 exercise' : `Add ${chosen.length} exercises`
            }
            onPress={add}
          />
        </ActionBar>
      )}
    </Page>
  );
}

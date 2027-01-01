import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { Rows } from '@/components/card';
import { ExerciseSets } from '@/components/exercise-sets';
import { Txt } from '@/components/ui';
import type { Holder, LoggedExercise, LoggedSet } from '@/db/sets';
import { hasEffort } from '@/lib/effort';
import { nextSet } from '@/lib/rest';
import { blocksOf } from '@/lib/supersets';
import type { Units } from '@/lib/units';
import { useSettings } from '@/state/settings';

type Props = {
  holder: Holder;
  /** The workout or template they're in. */
  id: string;
  exercises: LoggedExercise[];
  /** The sets of each exercise last time, in the same order. */
  last?: LoggedSet[][];
  units: Units;
  onTick?: (setId: string, done: boolean) => void;
};

/** Every exercise of a workout or template with its sets, in a block each. A superset is in one block. */
export function ExerciseBlocks({ holder, id, exercises, last, units, onTick }: Props) {
  const { effort } = useSettings();
  /** The set that was ticked last. */
  const [ticked, setTicked] = useState<string | null>(null);
  const exercise = exercises.find(({ sets }) => sets.some(({ id }) => id === ticked));
  const set = exercise?.sets.find(({ id }) => id === ticked);
  // How hard it was comes first, and then the page goes on to the next set.
  const isAsked = exercise && set && hasEffort(effort, exercise.tracking) && set.type !== 'warmup' && set.rpe === null;
  const asked = isAsked ? set.id : null;
  const next = set && !asked ? nextSet(exercises, set.id) : null;
  const blocks = blocksOf(exercises);

  function whenTicked(setId: string, done: boolean) {
    setTicked(done ? setId : null);
    onTick?.(setId, done);
  }

  return blocks.map((block, i) => {
    const isSuperset = block.length > 1;
    const sets = block.map((exercise, j) => (
      <ExerciseSets
        key={exercise.id}
        holder={holder}
        holderId={id}
        exercise={exercise}
        superset={isSuperset ? { then: block[j + 1]?.name ?? null } : null}
        below={blocks[i + 1]?.[0]?.name ?? null}
        lastSets={last?.[exercises.indexOf(exercise)]}
        units={units}
        next={next}
        asked={asked}
        onTick={onTick && whenTicked}
      />
    ));
    // The same kind of wrapper for both, so joining a superset doesn't start the boxes over.
    return (
      <Rows key={block[0]!.id} style={styles.block}>
        {isSuperset && (
          <Txt kind="small" quiet style={styles.superset}>
            Superset
          </Txt>
        )}
        {sets}
      </Rows>
    );
  });
}

const styles = StyleSheet.create({
  // A bit less room at the sides than other blocks have, because the boxes need it.
  block: { paddingHorizontal: 11 },
  superset: { paddingVertical: 8 },
});

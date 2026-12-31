import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ExerciseSets } from '@/components/exercise-sets';
import { Txt } from '@/components/ui';
import type { Holder, LoggedExercise, LoggedSet } from '@/db/sets';
import { hasEffort } from '@/lib/effort';
import { nextSet } from '@/lib/rest';
import { blocksOf } from '@/lib/supersets';
import type { Units } from '@/lib/units';
import { useSettings } from '@/state/settings';
import { gutter, useTheme } from '@/theme';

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

/** Every exercise of a workout or template with its sets. A bar along the side holds a superset together. */
export function ExerciseBlocks({ holder, id, exercises, last, units, onTick }: Props) {
  const theme = useTheme();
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
      <View key={block[0]!.id} style={isSuperset && [styles.superset, { borderColor: theme.ink }]}>
        {isSuperset && <Txt style={styles.name}>Superset</Txt>}
        {sets}
      </View>
    );
  });
}

const styles = StyleSheet.create({
  superset: { marginLeft: 8 - gutter, paddingLeft: gutter - 8 - 3, borderLeftWidth: 3, marginTop: 14 },
  name: { fontWeight: '700' },
});

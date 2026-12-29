import { StyleSheet, View } from 'react-native';

import { ExerciseSets } from '@/components/exercise-sets';
import { Txt } from '@/components/ui';
import type { Holder, LoggedExercise, LoggedSet } from '@/db/sets';
import { blocksOf } from '@/lib/supersets';
import type { WeightUnit } from '@/lib/units';
import { gutter, useTheme } from '@/theme';

type Props = {
  holder: Holder;
  exercises: LoggedExercise[];
  /** The sets of each exercise last time, in the same order. */
  last?: LoggedSet[][];
  unit: WeightUnit;
  onTick?: (setId: string, done: boolean) => void;
};

/** Every exercise of a workout or template with its sets. A bar along the side holds a superset together. */
export function ExerciseBlocks({ holder, exercises, last, unit, onTick }: Props) {
  const theme = useTheme();
  const blocks = blocksOf(exercises);
  return blocks.map((block, i) => {
    const isSuperset = block.length > 1;
    const sets = block.map((exercise, j) => (
      <ExerciseSets
        key={exercise.id}
        holder={holder}
        exercise={exercise}
        superset={isSuperset ? { then: block[j + 1]?.name ?? null } : null}
        below={blocks[i + 1]?.[0]?.name ?? null}
        lastSets={last?.[exercises.indexOf(exercise)]}
        unit={unit}
        onTick={onTick}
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

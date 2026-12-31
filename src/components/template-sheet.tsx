import { StyleSheet, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import { Button, Txt } from '@/components/ui';
import type { LoggedExercise } from '@/db/sets';
import type { Template } from '@/db/templates';
import { rangeText } from '@/lib/progression';
import { bestSet, showSet } from '@/lib/set-summary';
import { blocksOf } from '@/lib/supersets';
import type { Units } from '@/lib/units';
import { useTheme } from '@/theme';

export type Plan = Template & { exercises: LoggedExercise[] };

type Props = {
  plan: Plan | null;
  units: Units;
  /** The workout that's going on, which has to be finished first. */
  running: string | null;
  onClose: () => void;
  onStart: (plan: Plan) => void;
  onEdit: (plan: Plan) => void;
};

/** What's in a template, before you start it. */
export function TemplateSheet({ plan, units, running, onClose, onStart, onEdit }: Props) {
  const theme = useTheme();
  const exercises = plan?.exercises ?? [];
  return (
    <Sheet open={plan !== null} onClose={onClose} title={plan?.name ?? ''}>
      <View style={styles.plan}>
        {blocksOf(exercises).map((block) => (
          <View key={block[0]!.id} style={block.length > 1 && [styles.superset, { borderColor: theme.ink }]}>
            {block.map(({ id, name, tracking, sets, range }) => (
              <View key={id} accessible style={styles.line}>
                <Txt style={styles.grow}>
                  {sets.length} × {name}
                </Txt>
                <Txt quiet style={styles.number}>
                  {range
                    ? `${rangeText(range)} reps`
                    : sets[0]
                      ? showSet(tracking, bestSet(tracking, sets)!, units)
                      : ''}
                </Txt>
              </View>
            ))}
          </View>
        ))}
        {exercises.length === 0 && <Txt quiet>Add exercises to this template first.</Txt>}
      </View>
      {running !== null && <Txt quiet>Finish {running} before you start another workout.</Txt>}
      <Button
        label="Start workout"
        disabled={running !== null || exercises.length === 0}
        onPress={() => plan && onStart(plan)}
      />
      <Button look="outlined" label="Edit template" onPress={() => plan && onEdit(plan)} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  plan: { gap: 8, paddingBottom: 8 },
  superset: { gap: 8, borderLeftWidth: 3, paddingLeft: 10 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  number: { fontVariant: ['tabular-nums'] },
});

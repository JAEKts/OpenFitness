import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { shownUnits } from '@/components/nutrient-row';
import { Button, Txt } from '@/components/ui';
import { type Nutrient, setNeed } from '@/db/nutrients';
import { type Day, dayInText } from '@/lib/dates';
import type { Need } from '@/lib/nutrient-needs';
import { useSave } from '@/state/database';
import { say } from '@/state/toast';

type Props = {
  nutrient: Nutrient;
  need: (Need & { isOwn: boolean }) | undefined;
  /** What it says about the usual target. */
  usual: string;
  day: Day;
};

/** How much of a nutrient to get, and how much to stay under. */
export function NeedForm({ nutrient, need, usual, day }: Props) {
  const save = useSave();
  const [min, setMin] = useState(need?.min ?? null);
  const [max, setMax] = useState(need?.max ?? null);
  const unit = shownUnits[nutrient.unit];
  const isUpsideDown = min !== null && max !== null && min > max;
  const isChanged = min !== (need?.min ?? null) || max !== (need?.max ?? null);

  function keep(next: Need | null) {
    save(({ db }) => setNeed(db, day, nutrient.code, next));
    say(next === null ? 'Back to the usual target' : 'Target saved');
  }

  return (
    <>
      <View style={styles.line}>
        <Txt style={styles.grow}>At least</Txt>
        <NumberBox label={`At least, in ${unit}`} value={min} onChange={setMin} style={styles.box} />
        <Txt aria-hidden quiet style={styles.unit}>
          {unit}
        </Txt>
      </View>
      <View style={styles.line}>
        <Txt style={styles.grow}>At most</Txt>
        <NumberBox label={`At most, in ${unit}`} value={max} onChange={setMax} style={styles.box} />
        <Txt aria-hidden quiet style={styles.unit}>
          {unit}
        </Txt>
      </View>
      {!need?.isOwn && <Txt quiet>{usual}</Txt>}
      {isUpsideDown && <Txt>The first number has to be the smaller one.</Txt>}
      {isChanged && (
        <>
          <Txt quiet>It counts from {dayInText(day)} on.</Txt>
          <Button
            label="Save target"
            disabled={isUpsideDown}
            onPress={() => keep({ min: min || null, max: max || null })}
          />
        </>
      )}
      {need?.isOwn && !isChanged && (
        <Button look="outlined" label="Back to the usual target" onPress={() => keep(null)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  grow: { flex: 1 },
  box: { width: 104 },
  unit: { minWidth: 36 },
});

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { Txt } from '@/components/ui';
import type { Range } from '@/db/sets';

type Props = { range: Range | null; onChange: (range: Range | null) => void };

/** How many reps to aim for in every set, such as 6 to 8. With both boxes empty, there's no goal. */
export function RepRange({ range, onChange }: Props) {
  const [[from, to], setBoth] = useState<[number | null, number | null]>(range ?? [null, null]);

  function change(next: [number | null, number | null]) {
    setBoth(next);
    const [low, high] = [next[0] ?? next[1], next[1] ?? next[0]];
    // On the way to 12 there's a 1, so nothing's saved until the second number is the bigger one.
    if (low === null || high === null) onChange(null);
    else if (low > 0 && low <= high) onChange([low, high]);
  }

  return (
    <View style={styles.row}>
      <Txt style={styles.label}>Reps to aim for</Txt>
      <NumberBox
        kind="whole"
        label="Fewest reps to aim for"
        value={from}
        onChange={(value) => change([value, to])}
        style={styles.box}
      />
      <Txt aria-hidden quiet>
        to
      </Txt>
      <NumberBox
        kind="whole"
        label="Most reps to aim for"
        value={to}
        onChange={(value) => change([from, value])}
        style={styles.box}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52 },
  label: { flex: 1 },
  box: { width: 64 },
});

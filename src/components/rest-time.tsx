import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Big, big, IconButton, Txt } from '@/components/ui';
import { showRest, stepRest } from '@/lib/rest';

type Props = { label: string; seconds: number; onChange: (seconds: number) => void };

/** How long to rest, 15 seconds more or less at a time. All the way down is off. */
export function RestTime({ label, seconds, onChange }: Props) {
  const [isChanged, setChanged] = useState(false);
  const step = (by: 1 | -1) => {
    setChanged(true);
    onChange(stepRest(seconds, by));
  };
  return (
    <View style={styles.row}>
      <Txt style={styles.label}>{label}</Txt>
      <IconButton label="Shorter rest" icon="remove" onPress={() => step(-1)} />
      <Big
        size={big.line}
        accessibilityLabel={`Rest time, ${seconds === 0 ? 'off' : showRest(seconds)}`}
        accessibilityLiveRegion={isChanged ? 'polite' : 'none'} // so the new time is said when you press plus or minus
        style={styles.time}>
        {showRest(seconds)}
      </Big>
      <IconButton label="Longer rest" icon="add" onPress={() => step(1)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, marginRight: -12 },
  label: { flex: 1 },
  time: { minWidth: 64, textAlign: 'center' },
});

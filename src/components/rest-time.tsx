import { StyleSheet, View } from 'react-native';

import { Big, IconButton, Txt } from '@/components/ui';
import { showRest, stepRest } from '@/lib/rest';

type Props = { label: string; seconds: number; onChange: (seconds: number) => void };

/** How long to rest, 15 seconds more or less at a time. All the way down is off. */
export function RestTime({ label, seconds, onChange }: Props) {
  return (
    <View style={styles.row}>
      <Txt style={styles.label}>{label}</Txt>
      <IconButton label="Shorter rest" icon="remove" onPress={() => onChange(stepRest(seconds, -1))} />
      <Big
        size={22}
        accessibilityLabel={`Rest time, ${seconds === 0 ? 'off' : showRest(seconds)}`}
        accessibilityLiveRegion="polite" // so the new time is said when you press plus or minus
        style={styles.time}>
        {showRest(seconds)}
      </Big>
      <IconButton label="Longer rest" icon="add" onPress={() => onChange(stepRest(seconds, 1))} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  label: { flex: 1 },
  time: { minWidth: 64, textAlign: 'center' },
});

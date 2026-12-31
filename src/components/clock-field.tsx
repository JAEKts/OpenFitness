import { StyleSheet, View } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { Choice, Txt } from '@/components/ui';
import type { Clock } from '@/lib/clock';
import { isTwelveHour } from '@/lib/dates';

type Props = {
  label: string;
  /** What screen readers call the box. */
  spoken: string;
  value: Clock;
  onChange: (value: Clock) => void;
};

/** A time of the day to type in. Digits fill the box from the right: 530 is 5:30. */
export function ClockField({ label, spoken, value, onChange }: Props) {
  return (
    <View style={styles.field}>
      <Txt style={styles.label}>{label}</Txt>
      <NumberBox
        kind="clock"
        label={spoken}
        value={value.typed}
        onChange={(typed) => onChange({ ...value, typed })}
        style={styles.box}
      />
      {isTwelveHour() && (
        <Choice
          options={[
            { value: 'am', label: 'AM' },
            { value: 'pm', label: 'PM' },
          ]}
          value={value.half}
          onChange={(half) => onChange({ ...value, half })}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // With large letters, AM and PM go below the box.
  field: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 10 },
  label: { flexGrow: 1 },
  box: { width: 104 },
});

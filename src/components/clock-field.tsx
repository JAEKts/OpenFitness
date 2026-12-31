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
      <View style={styles.line}>
        <Txt style={styles.grow}>{label}</Txt>
        <NumberBox
          kind="clock"
          label={spoken}
          value={value.typed}
          onChange={(typed) => onChange({ ...value, typed })}
          style={styles.box}
        />
      </View>
      {isTwelveHour() && (
        <View style={styles.half}>
          <Choice
            options={[
              { value: 'am', label: 'AM' },
              { value: 'pm', label: 'PM' },
            ]}
            value={value.half}
            onChange={(half) => onChange({ ...value, half })}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 10 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  grow: { flex: 1 },
  box: { width: 104 },
  half: { alignSelf: 'flex-end' },
});

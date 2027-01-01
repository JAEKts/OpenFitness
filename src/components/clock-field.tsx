import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { Choice, Txt } from '@/components/ui';
import type { Clock } from '@/lib/clock';
import { isTwelveHour } from '@/lib/dates';
import { isLarge, useZoom } from '@/theme';

type Props = {
  label: string;
  /** What screen readers call the box. */
  spoken: string;
  value: Clock;
  onChange: (value: Clock) => void;
};

/** A time of the day to type in. Digits fill the box from the right: 530 is 5:30. */
export function ClockField({ label, spoken, value, onChange }: Props) {
  const isWide = isLarge(useZoom());
  const { width } = useWindowDimensions();
  return (
    <View style={isWide || width < 360 ? styles.stacked : styles.field}>
      <Txt>{label}</Txt>
      <View style={styles.time}>
        <NumberBox
          kind="clock"
          label={spoken}
          value={value.typed}
          onChange={(typed) => onChange({ ...value, typed })}
          style={isWide ? styles.wideBox : styles.box}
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
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, minHeight: 56 },
  // With large letters or on a narrow phone, the box goes below its name, together with AM and PM.
  stacked: { alignItems: 'flex-start', gap: 4, paddingVertical: 8 },
  time: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  box: { width: 96 },
  wideBox: { width: 128 },
});

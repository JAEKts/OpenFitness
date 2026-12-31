import { useRef } from 'react';
import { StyleSheet, type TextInputInstance, View } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { Txt } from '@/components/ui';
import type { Measurable } from '@/lib/measures';

type Numbers = { value: number | null; second: number | null };
type Props = Numbers & {
  measure: Measurable;
  onChange: (next: Numbers) => void;
  /** Big, on the page of just this one. */
  big?: boolean;
  autoFocus?: boolean;
  /** In a list, how much room every unit gets, so that the boxes line up. */
  unitRoom?: number;
  /** Says how wide the unit is. */
  onUnit?: (width: number) => void;
};

const words: Record<string, string> = { cm: 'centimeters', in: 'inches', '%': 'percent', bpm: 'beats a minute' };

/** A box for the number, or two for a blood pressure, with the unit beside it. */
export function MeasureBox(props: Props) {
  const { measure, value, second, onChange, big = false, autoFocus = false, unitRoom, onUnit } = props;
  const lower = useRef<TextInputInstance>(null);
  const { name, unit, isPressure } = measure;
  const kind = isPressure || unit === 'bpm' ? 'whole' : 'decimal';
  const size = big ? 36 : 22;
  const style = big ? styles.bigBox : styles.box;
  return (
    <View style={[styles.boxes, big && styles.wide]}>
      <NumberBox
        kind={kind}
        label={isPressure ? `${name}, upper number` : `${name}${unit ? ` in ${words[unit] ?? unit}` : ''}`}
        value={value}
        onChange={(next) => onChange({ value: next, second })}
        onNext={isPressure ? () => lower.current?.focus() : undefined}
        size={size}
        autoFocus={autoFocus}
        style={style}
      />
      {isPressure && (
        <>
          <Txt aria-hidden kind="section" quiet>
            /
          </Txt>
          <NumberBox
            ref={lower}
            kind="whole"
            label={`${name}, lower number`}
            value={second}
            onChange={(next) => onChange({ value, second: next })}
            size={size}
            style={style}
          />
        </>
      )}
      {(unit !== '' || unitRoom !== undefined) && (
        <Txt
          aria-hidden
          kind={big ? 'section' : 'body'}
          quiet
          onLayout={({ nativeEvent }) => onUnit?.(Math.ceil(nativeEvent.layout.width))}
          style={[{ minWidth: unitRoom }, !big && styles.unit]}>
          {unit}
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 'auto' },
  wide: { marginLeft: 0, gap: 10 },
  box: { width: 88 },
  bigBox: { flex: 1, minHeight: 68 },
  // A long one, such as "cups a day", goes on two lines with large text.
  unit: { maxWidth: 96 },
});

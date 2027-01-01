import { type Ref, useRef } from 'react';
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
  /** The keyboard's button goes on to the next measurement, and this moves it there. */
  onNext?: () => void;
  ref?: Ref<TextInputInstance>;
};

const words: Record<string, string> = { cm: 'centimeters', in: 'inches', '%': 'percent', bpm: 'beats a minute' };

/** A box for the number, or two for a blood pressure, with the unit beside it. */
export function MeasureBox(props: Props) {
  const { measure, value, second, onChange, big = false, autoFocus = false, unitRoom, onUnit, onNext, ref } = props;
  const lower = useRef<TextInputInstance>(null);
  const { name, unit, isPressure } = measure;
  const kind = isPressure || unit === 'bpm' ? 'whole' : 'decimal';
  const size = big ? 36 : 22;
  const style = big ? styles.bigBox : styles.box;
  return (
    <View style={[styles.boxes, big && styles.wide]}>
      <NumberBox
        ref={ref}
        kind={kind}
        label={isPressure ? `${name}, upper number` : `${name}${unit ? ` in ${words[unit] ?? unit}` : ''}`}
        value={value}
        onChange={(next) => onChange({ value: next, second })}
        onNext={isPressure ? () => lower.current?.focus() : onNext}
        size={size}
        autoFocus={autoFocus}
        style={style}
      />
      {isPressure && (
        <>
          <Txt aria-hidden quiet>
            /
          </Txt>
          <NumberBox
            ref={lower}
            kind="whole"
            label={`${name}, lower number`}
            value={second}
            onChange={(next) => onChange({ value, second: next })}
            size={size}
            onNext={onNext}
            style={style}
          />
        </>
      )}
      {(unit !== '' || unitRoom !== undefined) && (
        <Txt
          aria-hidden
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
  wide: { marginLeft: 0 },
  box: { width: 88 },
  bigBox: { flex: 1, minHeight: 72 },
  // A long one, such as "cups a day", goes on two lines with large text.
  unit: { maxWidth: 96 },
});

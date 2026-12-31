import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, useRef, useState } from 'react';
import { Pressable, StyleSheet, type TextInputInstance, View } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { Notices, Txt } from '@/components/ui';
import { type Holder, type LoggedSet, saveSetValue, tickSet } from '@/db/sets';
import { buzz } from '@/lib/feedback';
import { withHint } from '@/lib/hints';
import { showSet } from '@/lib/set-summary';
import { missingFrom, type SetField, setFields, type SetNumbers, type Tracking } from '@/lib/tracking';
import { fromMetres, toMetres, type Units } from '@/lib/units';
import { useSave } from '@/state/database';
import { useTheme } from '@/theme';

/** "Set" has to stay as narrow as its column. */
const mostHeadingZoom = 1.35;

type Kind = {
  /** A template has no ticks and no last time. */
  holder: Holder;
  tracking: Tracking;
  units: Units;
  /** Whether there's a column for last time. */
  hasLast: boolean;
};

/** The words over each column of boxes. */
export function SetHeadings({ holder, tracking, units, hasLast }: Kind) {
  const heading: Record<SetField, string> = {
    weight: tracking === 'bodyweight_reps' ? `Added ${units.weight}` : units.weight,
    reps: 'Reps',
    distance_m: units.distance,
    duration_s: 'Time',
  };
  return (
    <View style={[styles.row, styles.headings]}>
      <Txt kind="small" quiet maxFontSizeMultiplier={mostHeadingZoom} style={styles.number}>
        Set
      </Txt>
      {hasLast && (
        <Txt kind="small" quiet style={styles.last}>
          Last
        </Txt>
      )}
      {setFields[tracking].map((field) => (
        <Txt key={field} kind="small" quiet maxFontSizeMultiplier={mostHeadingZoom} style={styles.heading}>
          {heading[field]}
        </Txt>
      ))}
      {holder === 'workout' && <View style={styles.tick} />}
    </View>
  );
}

type Props = Kind & {
  set: LoggedSet;
  /** "1", or W, D or F for a warm-up, drop set or set to failure. */
  label: string;
  /** Read out in place of the label: "Set 2", "Warm-up". */
  spoken: string;
  /** The same set last time. */
  last: LoggedSet | undefined;
  /** Shown faintly in empty boxes, and used if you tick the set as it is. In the unit you use now. */
  hint: SetNumbers | null;
  onOptions: () => void;
  /** Called after a set is ticked, or the tick is taken back. */
  onTick?: (setId: string, done: boolean) => void;
};

export function SetRow(props: Props) {
  const { holder, set, label, spoken, last, hint, hasLast, tracking, units, onOptions, onTick } = props;
  const theme = useTheme();
  const save = useSave();
  const [problem, setProblem] = useState<string | null>(null);
  const secondBox = useRef<TextInputInstance>(null);

  function change(field: SetField, value: number | null) {
    // A ticked set always keeps its numbers. Clearing a box to retype it doesn't erase what was there.
    if (set.done && value === null) return;
    setProblem(null);
    save(({ db }) => saveSetValue(db, holder, set.id, field, value, set.weightUnit ?? units.weight));
  }

  function toggle() {
    const filled = withHint(set, hint, units.weight);
    const missing = set.done ? null : missingFrom(tracking, filled);
    setProblem(missing);
    if (missing) return;
    if (!set.done) buzz();
    save(({ db }) => tickSet(db, set.id, !set.done, filled));
    onTick?.(set.id, !set.done);
  }

  const fields = setFields[tracking];
  const boxes: Record<SetField, ComponentProps<typeof NumberBox>> = {
    weight: {
      label: `${spoken} weight in ${set.weightUnit ?? units.weight}`,
      value: set.weight,
      hint: hint?.weight,
      onChange: (value) => change('weight', value),
    },
    reps: {
      kind: 'whole',
      label: `${spoken} reps`,
      value: set.reps,
      hint: hint?.reps,
      onChange: (value) => change('reps', value),
    },
    distance_m: {
      label: `${spoken} distance in ${units.distance}`,
      value: set.distance_m === null ? null : fromMetres(set.distance_m, units.distance),
      hint: hint?.distance_m == null ? null : fromMetres(hint.distance_m, units.distance),
      onChange: (value) => change('distance_m', value === null ? null : toMetres(value, units.distance)),
    },
    duration_s: {
      kind: 'clock',
      label: `${spoken} time in minutes and seconds`,
      value: set.duration_s,
      hint: hint?.duration_s,
      onChange: (value) => change('duration_s', value),
    },
  };

  return (
    <View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${spoken} options`}
          hitSlop={{ left: 16 }}
          onPress={onOptions}
          style={({ pressed }) => [styles.number, styles.options, pressed && styles.pressed]}>
          <View style={[styles.chip, { backgroundColor: theme.line }]}>
            <Txt maxFontSizeMultiplier={1.4} style={styles.digits}>
              {label}
            </Txt>
          </View>
        </Pressable>
        {hasLast && (
          <Txt
            kind="small"
            quiet
            accessibilityLabel={last ? `Last time, ${showSet(tracking, last, units)}` : 'Nothing last time'}
            style={styles.last}>
            {last ? showSet(tracking, last, units, true) : '–'}
          </Txt>
        )}
        {fields.map((field, i) => (
          <View key={field} style={styles.box}>
            <NumberBox
              {...boxes[field]}
              ref={i === 1 ? secondBox : undefined}
              onNext={i === 0 && fields.length === 2 ? () => secondBox.current?.focus() : undefined}
              settled={set.done}
            />
            {/* Only shown when a set was typed in the other unit. */}
            {field === 'weight' && set.weightUnit !== null && set.weightUnit !== units.weight && (
              <Txt kind="small" quiet style={styles.otherUnit}>
                {set.weightUnit}
              </Txt>
            )}
          </View>
        ))}
        {holder === 'workout' && (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={`${spoken} done`}
            aria-checked={set.done}
            onPress={toggle}
            style={({ pressed }) => [styles.tick, styles.tickButton, pressed && styles.pressed]}>
            <View
              style={[
                styles.plate,
                { borderColor: set.done ? theme.green : theme.edge },
                set.done && { backgroundColor: theme.green },
              ]}>
              <Ionicons name="checkmark" size={24} color={set.done ? theme.onPlate : theme.edge} />
            </View>
          </Pressable>
        )}
      </View>
      <Notices>
        {problem && (
          <Txt kind="small" style={[styles.problem, { color: theme.problem }]}>
            {problem}
          </Txt>
        )}
      </Notices>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  headings: { paddingBottom: 0 },
  number: { width: 32 },
  options: { minHeight: 48, justifyContent: 'center' },
  // A shade behind the number, so it looks like something you can tap.
  chip: { minHeight: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  digits: { fontVariant: ['tabular-nums'], fontWeight: '700' },
  // Wide enough for "102.5 × 12".
  last: { width: 72, fontVariant: ['tabular-nums'] },
  heading: { flex: 1, textAlign: 'center' },
  box: { flex: 1 },
  otherUnit: { position: 'absolute', right: 8, bottom: 4 },
  tick: { width: 48 },
  tickButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  plate: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  problem: { textAlign: 'right', paddingBottom: 6 },
  pressed: { opacity: 0.6 },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { Txt } from '@/components/ui';
import { type Holder, type LoggedSet, saveSetValue, tickSet } from '@/db/sets';
import { buzz } from '@/lib/feedback';
import { showSet } from '@/lib/set-summary';
import { missingFrom, type SetField, setFields, type SetNumbers, type Tracking } from '@/lib/tracking';
import { distanceUnit, fromMetres, toMetres, type WeightUnit } from '@/lib/units';
import { useSave } from '@/state/database';
import { onPlate, useTheme } from '@/theme';

type Kind = {
  /** A template has no ticks and no last time. */
  holder: Holder;
  tracking: Tracking;
  unit: WeightUnit;
  /** Whether there's a last time to show. */
  hasLast: boolean;
};

/** The words over each column of boxes. */
export function SetHeadings({ holder, tracking, unit, hasLast }: Kind) {
  const heading: Record<SetField, string> = {
    weight: tracking === 'bodyweight_reps' ? `Added ${unit}` : unit,
    reps: 'Reps',
    distance_m: distanceUnit(unit),
    duration_s: 'Time',
  };
  return (
    <View style={[styles.row, styles.headings]}>
      <Txt kind="small" quiet style={styles.number}>
        Set
      </Txt>
      {hasLast && (
        <Txt kind="small" quiet style={styles.last}>
          Last
        </Txt>
      )}
      {setFields[tracking].map((field) => (
        <Txt key={field} kind="small" quiet style={styles.heading}>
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
  const { holder, set, label, spoken, last, hint, hasLast, tracking, unit, onOptions, onTick } = props;
  const theme = useTheme();
  const save = useSave();
  const [problem, setProblem] = useState<string | null>(null);

  function change(field: SetField, value: number | null) {
    // A ticked set always keeps its numbers. Clearing a box to retype it doesn't erase what was there.
    if (set.done && value === null) return;
    setProblem(null);
    save(({ db }) => saveSetValue(db, holder, set.id, field, value, set.weightUnit ?? unit));
  }

  /** What's typed, with the hint wherever a box is empty. */
  const filled = {
    weight: set.weight ?? hint?.weight ?? null,
    weightUnit: set.weight === null ? unit : set.weightUnit,
    reps: set.reps ?? hint?.reps ?? null,
    distance_m: set.distance_m ?? hint?.distance_m ?? null,
    duration_s: set.duration_s ?? hint?.duration_s ?? null,
  };

  function toggle() {
    const missing = set.done ? null : missingFrom(tracking, filled);
    setProblem(missing);
    if (missing) return;
    if (!set.done) buzz();
    save(({ db }) => tickSet(db, set.id, !set.done, filled));
    onTick?.(set.id, !set.done);
  }

  const box = {
    weight: (
      <View>
        <NumberBox
          label={`${spoken} weight in ${set.weightUnit ?? unit}`}
          value={set.weight}
          hint={hint?.weight}
          onChange={(value) => change('weight', value)}
          settled={set.done}
        />
        {/* Only shown when a set was typed in the other unit. */}
        {set.weightUnit !== null && set.weightUnit !== unit && (
          <Txt kind="small" quiet style={styles.otherUnit}>
            {set.weightUnit}
          </Txt>
        )}
      </View>
    ),
    reps: (
      <NumberBox
        kind="whole"
        label={`${spoken} reps`}
        value={set.reps}
        hint={hint?.reps}
        onChange={(value) => change('reps', value)}
        settled={set.done}
      />
    ),
    distance_m: (
      <NumberBox
        label={`${spoken} distance in ${distanceUnit(unit)}`}
        value={set.distance_m === null ? null : fromMetres(set.distance_m, unit)}
        hint={hint?.distance_m == null ? null : fromMetres(hint.distance_m, unit)}
        onChange={(value) => change('distance_m', value === null ? null : toMetres(value, unit))}
        settled={set.done}
      />
    ),
    duration_s: (
      <NumberBox
        kind="clock"
        label={`${spoken} time in minutes and seconds`}
        value={set.duration_s}
        hint={hint?.duration_s}
        onChange={(value) => change('duration_s', value)}
        settled={set.done}
      />
    ),
  };

  return (
    <View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${spoken} options`}
          onPress={onOptions}
          style={({ pressed }) => [styles.number, styles.options, pressed && styles.pressed]}>
          <Txt style={styles.digits}>{label}</Txt>
        </Pressable>
        {hasLast && (
          <Txt kind="small" quiet style={styles.last}>
            {last ? showSet(tracking, last, unit, true) : '–'}
          </Txt>
        )}
        {setFields[tracking].map((field) => (
          <View key={field} style={styles.box}>
            {box[field]}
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
                { borderColor: set.done ? theme.green : theme.steel },
                set.done && { backgroundColor: theme.green },
              ]}>
              <Ionicons name="checkmark" size={24} color={set.done ? onPlate.light : theme.steel} />
            </View>
          </Pressable>
        )}
      </View>
      {problem && (
        <Txt kind="small" accessibilityLiveRegion="polite" style={[styles.problem, { color: theme.red }]}>
          {problem}
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  headings: { paddingBottom: 0 },
  number: { width: 30 },
  options: { minHeight: 48, justifyContent: 'center' },
  digits: { fontVariant: ['tabular-nums'], fontWeight: '600' },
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

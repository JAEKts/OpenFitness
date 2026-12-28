import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { Txt } from '@/components/ui';
import { type LoggedSet, saveSetValue, tickSet } from '@/db/workouts';
import { buzz } from '@/lib/feedback';
import { missingFrom, type SetField, setFields, type Tracking } from '@/lib/tracking';
import { distanceUnit, fromMetres, toMetres, type WeightUnit } from '@/lib/units';
import { useSave } from '@/state/database';
import { onPlate, useTheme } from '@/theme';

const numberWidth = 36;
const tickWidth = 56;

/** The words over each column of boxes. */
export function SetHeadings({ tracking, unit }: { tracking: Tracking; unit: WeightUnit }) {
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
      {setFields[tracking].map((field) => (
        <Txt key={field} kind="small" quiet style={styles.heading}>
          {heading[field]}
        </Txt>
      ))}
      <View style={styles.tickColumn} />
    </View>
  );
}

type Props = { set: LoggedSet; number: number; tracking: Tracking; unit: WeightUnit; onOptions: () => void };

export function SetRow({ set, number, tracking, unit, onOptions }: Props) {
  const theme = useTheme();
  const save = useSave();
  const [hint, setHint] = useState<string | null>(null);

  function change(field: SetField, value: number | null) {
    // A ticked set always keeps its numbers. Clearing a box to retype it doesn't erase what was there.
    if (set.done && value === null) return;
    setHint(null);
    save(({ db }) => saveSetValue(db, set.id, field, value, set.weightUnit ?? unit));
  }

  function toggle() {
    const missing = set.done ? null : missingFrom(tracking, set);
    setHint(missing);
    if (missing) return;
    if (!set.done) buzz();
    save(({ db }) => tickSet(db, set.id, !set.done));
  }

  const box = {
    weight: (
      <View style={styles.box}>
        <NumberBox
          label={`Set ${number} weight in ${set.weightUnit ?? unit}`}
          value={set.weight}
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
        label={`Set ${number} reps`}
        value={set.reps}
        onChange={(value) => change('reps', value)}
        settled={set.done}
        style={styles.box}
      />
    ),
    distance_m: (
      <NumberBox
        label={`Set ${number} distance in ${distanceUnit(unit)}`}
        value={set.distance_m === null ? null : fromMetres(set.distance_m, unit)}
        onChange={(value) => change('distance_m', value === null ? null : toMetres(value, unit))}
        settled={set.done}
        style={styles.box}
      />
    ),
    duration_s: (
      <NumberBox
        kind="clock"
        label={`Set ${number} time in minutes and seconds`}
        value={set.duration_s}
        onChange={(value) => change('duration_s', value)}
        settled={set.done}
        style={styles.box}
      />
    ),
  };

  return (
    <View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Set ${number} options`}
          onPress={onOptions}
          style={({ pressed }) => [styles.number, styles.options, pressed && styles.pressed]}>
          <Txt style={styles.digits}>{number}</Txt>
        </Pressable>
        {setFields[tracking].map((field) => (
          <View key={field} style={styles.box}>
            {box[field]}
          </View>
        ))}
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={`Set ${number} done`}
          aria-checked={set.done}
          onPress={toggle}
          style={({ pressed }) => [styles.tick, pressed && styles.pressed]}>
          <View
            style={[
              styles.plate,
              { borderColor: set.done ? theme.green : theme.steel },
              set.done && { backgroundColor: theme.green },
            ]}>
            <Ionicons name="checkmark" size={24} color={set.done ? onPlate.light : theme.steel} />
          </View>
        </Pressable>
      </View>
      {hint && (
        <Txt kind="small" accessibilityLiveRegion="polite" style={[styles.hint, { color: theme.red }]}>
          {hint}
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  headings: { paddingBottom: 0 },
  number: { width: numberWidth },
  options: { minHeight: 48, justifyContent: 'center' },
  digits: { fontVariant: ['tabular-nums'], fontWeight: '600' },
  heading: { flex: 1, textAlign: 'center' },
  box: { flex: 1 },
  otherUnit: { position: 'absolute', right: 8, bottom: 4 },
  tickColumn: { width: tickWidth },
  tick: { width: tickWidth, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  plate: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { textAlign: 'right', paddingBottom: 6 },
  pressed: { opacity: 0.6 },
});

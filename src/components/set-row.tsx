import { type ComponentProps, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, type TextInputInstance, View, type ViewInstance } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { PlateLine } from '@/components/plates';
import { Big, Choice, Icon, IconButton, Notices, Txt, useShow } from '@/components/ui';
import { type Holder, type LoggedSet, type Range, saveSetValue, setEffort, tickSet } from '@/db/sets';
import { effortChoices, showEffort, speakEffort } from '@/lib/effort';
import { buzz } from '@/lib/feedback';
import { withHint } from '@/lib/hints';
import { showClock } from '@/lib/numbers';
import { rangeText } from '@/lib/progression';
import { showSet } from '@/lib/set-summary';
import { missingFrom, type SetField, setFields, type SetNumbers, type Tracking } from '@/lib/tracking';
import { fromMetres, toMetres, type Units } from '@/lib/units';
import { useSave } from '@/state/database';
import { useSettings } from '@/state/settings';
import { startStopwatch, stopStopwatch, useStopwatch } from '@/state/stopwatch';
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
  /** How many reps to aim for. */
  range: Range | null;
};

/** The words over each column of boxes. Every box has its full name for screen readers, so they only stop at what's new. */
export function SetHeadings({ holder, tracking, units, hasLast, range }: Kind) {
  const heading: Record<SetField, string> = {
    weight: tracking === 'bodyweight_reps' ? `Added ${units.weight}` : units.weight,
    reps: range ? `${rangeText(range)} reps` : 'Reps',
    distance_m: units.distance,
    duration_s: 'Time',
  };
  return (
    <View style={[styles.row, styles.headings]}>
      <Txt aria-hidden kind="small" quiet maxFontSizeMultiplier={mostHeadingZoom} style={styles.number}>
        Set
      </Txt>
      {hasLast && (
        <Txt aria-hidden kind="small" quiet style={styles.last}>
          Last
        </Txt>
      )}
      {setFields[tracking].map((field) => (
        <Txt
          key={field}
          aria-hidden={field !== 'reps' || range === null}
          accessibilityLabel={
            field === 'reps' && range ? `Aim for ${rangeText(range).replace('–', ' to ')} reps` : undefined
          }
          kind="small"
          quiet
          maxFontSizeMultiplier={mostHeadingZoom}
          style={styles.heading}>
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
  /** It beat everything before it. */
  isRecord: boolean;
  /** The page has to go here. */
  isNext: boolean;
  /** The bar, for the next set of an exercise with one. Null for any other set. */
  bar: number | null;
  /** Asks how hard it was. The page has to go here too. */
  asksEffort: boolean;
  onOptions: () => void;
  /** Called after a set is ticked, or the tick is taken back. */
  onTick?: (setId: string, done: boolean) => void;
};

export function SetRow(props: Props) {
  const { holder, set, label, spoken, last, hint, hasLast, tracking, units, onOptions, onTick } = props;
  const { isRecord, isNext, bar, asksEffort } = props;
  const { effort } = useSettings();
  const seconds = useStopwatch(set.id);
  const theme = useTheme();
  const save = useSave();
  const [problem, setProblem] = useState<string | null>(null);
  const secondBox = useRef<TextInputInstance>(null);
  const row = useRef<ViewInstance>(null);
  const show = useShow();
  const isWanted = isNext || asksEffort;
  useEffect(() => {
    if (isWanted && row.current) show(row.current);
  }, [isWanted, show]);

  function change(field: SetField, value: number | null) {
    // A ticked set always keeps its numbers. Clearing a box to retype it doesn't erase what was there.
    if (set.done && value === null) return;
    setProblem(null);
    save(({ db }) => saveSetValue(db, holder, set.id, field, value, set.weightUnit ?? units.weight));
  }

  function toggle() {
    if (seconds !== null) time();
    else tick(withHint(set, hint, units.weight));
  }

  /** The first press starts the clock, the second one stops it and ticks the set with that time. */
  function time() {
    if (seconds === null) startStopwatch(set.id, set.duration_s ?? hint?.duration_s ?? null);
    else tick({ ...withHint(set, hint, units.weight), duration_s: Math.max(1, stopStopwatch()) });
  }

  function tick(filled: ReturnType<typeof withHint>) {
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
    <View ref={row} collapsable={false}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isRecord ? `${spoken}, a record, options` : `${spoken} options`}
          hitSlop={{ left: 16 }}
          onPress={onOptions}
          style={({ pressed }) => [styles.number, styles.options, pressed && styles.pressed]}>
          <View style={[styles.chip, { backgroundColor: theme.line }]}>
            {isRecord ? (
              <Icon name="trophy" size={16} color={theme.ink} />
            ) : (
              <Txt maxFontSizeMultiplier={1.4} style={styles.digits}>
                {label}
              </Txt>
            )}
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
        {seconds !== null && (
          <View style={[styles.box, styles.clock]} accessibilityRole="timer">
            <Big size={24}>{showClock(seconds)}</Big>
          </View>
        )}
        {fields.map((field, i) => (
          <View key={field} style={[styles.box, seconds !== null && field === 'duration_s' && styles.hidden]}>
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
        {tracking === 'duration' && onTick && !set.done && (
          <IconButton
            label={
              seconds === null ? `Time ${spoken.toLowerCase()}` : `Stop the clock and tick ${spoken.toLowerCase()}`
            }
            icon={seconds === null ? 'stopwatch-outline' : 'stop-circle-outline'}
            onPress={time}
          />
        )}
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
              <Icon name="checkmark" size={24} color={set.done ? theme.onPlate : theme.edge} />
            </View>
          </Pressable>
        )}
      </View>
      {bar !== null && (
        <PlateLine weight={set.weight ?? hint?.weight ?? 0} bar={bar} unit={set.weightUnit ?? units.weight} />
      )}
      {set.rpe !== null && effort !== 'off' && (
        <Txt kind="small" quiet accessibilityLabel={speakEffort(set.rpe, effort)} style={styles.under}>
          {showEffort(set.rpe, effort)}
        </Txt>
      )}
      {asksEffort && effort !== 'off' && (
        <View style={styles.effort}>
          <Txt kind="small" quiet>
            {effort === 'left' ? 'How many more reps could you have done?' : 'How hard was it, up to 10?'}
          </Txt>
          <Choice
            options={effortChoices[effort].map(({ rpe, label }) => ({ value: String(rpe), label }))}
            value=""
            onChange={(rpe) => save(({ db }) => setEffort(db, set.id, Number(rpe)))}
          />
        </View>
      )}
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
  under: { textAlign: 'right', paddingRight: 56, paddingBottom: 4 },
  effort: { gap: 6, paddingTop: 2, paddingBottom: 10 },
  clock: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  hidden: { display: 'none' },
  pressed: { opacity: 0.6 },
});

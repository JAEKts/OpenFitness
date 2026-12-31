import { Redirect, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, type TextInputInstance, View } from 'react-native';

import { ExerciseChart } from '@/components/charts';
import { NumberBox } from '@/components/number-box';
import { PickDay } from '@/components/pick-day';
import { Sheet } from '@/components/sheet';
import { Button, Header, Notices, Page, Rule, Txt } from '@/components/ui';
import {
  changeMeasurement,
  getMeasurements,
  type Measurement,
  removeMeasurement,
  restoreMeasurement,
  saveMeasurement,
} from '@/db/measurements';
import { getUnits } from '@/db/profile';
import { type Day, dayInText, dayLabel, today } from '@/lib/dates';
import {
  inUnit,
  isLikely,
  lengthUnit,
  type LengthUnit,
  type MeasureKind,
  measures,
  showMeasure,
  type Taken,
  unitOf,
} from '@/lib/measures';
import { showNumber } from '@/lib/numbers';
import { useQuery, useSave } from '@/state/database';
import { say } from '@/state/toast';

/** One measurement: a new one, how it went over time, and every one there is. */
export default function MeasurePage() {
  const { kind } = useLocalSearchParams<{ kind: MeasureKind }>();
  const save = useSave();
  const { all, units } = useQuery(({ db }) => ({ all: getMeasurements(db, kind), units: getUnits(db) }), [kind]);
  const [changing, setChanging] = useState<Measurement | null>(null);
  if (!(kind in measures)) return <Redirect href="/measurements" />;

  const length = lengthUnit(units.weight, units.height);
  const { name, sort, how } = measures[kind];
  const isPressure = sort === 'pressure';
  // The latest one of each day. One day isn't a chart yet.
  const perDay = [...new Map(all.map((one) => [one.day, one])).values()];
  const pointsOf = (field: 'value' | 'second') =>
    perDay.flatMap((one) => (one[field] === null ? [] : { day: one.day, value: inUnit(one[field], one.unit, length) }));
  const show = (value: number) => showMeasure({ value, second: null, unit: unitOf(kind, length) }, length);
  const whole = (value: number) => `${showNumber(value)} mmHg`;

  function remove(one: Measurement) {
    save(({ db }) => removeMeasurement(db, one.id));
    say(`Removed ${showMeasure(one, length)}`, () => save(({ db }) => restoreMeasurement(db, one.id)));
    setChanging(null);
  }

  return (
    <Page header={<Header back title={name} />}>
      <Entry
        key={all.length} // empty again once it's saved
        kind={kind}
        length={length}
        how={how}
        onSave={(taken, day) => {
          save(({ db }) => saveMeasurement(db, kind, day, taken));
          say(`Saved ${showMeasure(taken, length)}`);
        }}
      />
      {perDay.length > 1 && (
        <View style={styles.section}>
          <ExerciseChart
            title={isPressure ? 'Upper number' : name}
            points={pointsOf('value')}
            show={isPressure ? whole : show}
          />
          {isPressure && <ExerciseChart title="Lower number" points={pointsOf('second')} show={whole} />}
        </View>
      )}
      {all.length > 0 && (
        <View style={styles.section}>
          <Txt kind="section" heading>
            So far
          </Txt>
          {[...all].reverse().map((one) => (
            <View key={one.id}>
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Changes or removes it"
                onPress={() => setChanging(one)}
                style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
                <Txt style={styles.grow}>{dayLabel(one.day)}</Txt>
                <Txt>{showMeasure(one, length)}</Txt>
              </Pressable>
              <Rule />
            </View>
          ))}
        </View>
      )}
      <Sheet
        open={changing !== null}
        onClose={() => setChanging(null)}
        title={changing ? `${name}, ${dayInText(changing.day)}` : ''}>
        {changing && (
          <Entry
            kind={kind}
            length={length}
            start={changing}
            onSave={(taken) => {
              save(({ db }) => changeMeasurement(db, changing.id, taken));
              setChanging(null);
            }}
          />
        )}
        <Button look="outlined" icon="trash-outline" label="Remove" onPress={() => changing && remove(changing)} />
      </Sheet>
    </Page>
  );
}

type EntryProps = {
  kind: MeasureKind;
  length: LengthUnit;
  how?: string;
  /** One that's there already. */
  start?: Measurement;
  onSave: (taken: Taken, day: Day) => void;
};

/** A box for the number, or two for a blood pressure. */
function Entry({ kind, length, how, start, onSave }: EntryProps) {
  const unit = unitOf(kind, length);
  const isPressure = unit === 'mmHg';
  const [value, setValue] = useState(start ? inUnit(start.value, start.unit, length) : null);
  const [second, setSecond] = useState(start?.second ?? null);
  const [day, setDay] = useState(start?.day ?? today());
  const [isPicking, setPicking] = useState(false);
  const [problem, setProblem] = useState(false);
  const lower = useRef<TextInputInstance>(null);
  const { name } = measures[kind];

  function confirm() {
    if (value === null) return;
    const taken: Taken = { value, second: isPressure ? second : null, unit };
    if (!isLikely(kind, taken)) return setProblem(true);
    onSave(taken, day);
  }

  return (
    <View style={styles.entry}>
      {how && <Txt quiet>{how}</Txt>}
      <View style={styles.boxes}>
        <NumberBox
          kind={isPressure || unit === 'bpm' ? 'whole' : 'decimal'}
          label={isPressure ? 'Upper number' : `${name} in ${words[unit]}`}
          value={value}
          onChange={(next) => {
            setValue(next);
            setProblem(false);
          }}
          onNext={isPressure ? () => lower.current?.focus() : undefined}
          size={36}
          style={styles.box}
        />
        {isPressure && (
          <>
            <Txt aria-hidden kind="section" quiet>
              /
            </Txt>
            <NumberBox
              ref={lower}
              kind="whole"
              label="Lower number"
              value={second}
              onChange={(next) => {
                setSecond(next);
                setProblem(false);
              }}
              size={36}
              style={styles.box}
            />
          </>
        )}
        <Txt aria-hidden kind="section" quiet>
          {unit}
        </Txt>
      </View>
      <Notices>
        {problem && <Txt>That doesn’t look right. Check {isPressure ? 'both numbers' : 'the number'}.</Txt>}
      </Notices>
      {!start && <Button look="plain" icon="calendar-outline" label={dayLabel(day)} onPress={() => setPicking(true)} />}
      <Button label="Save" disabled={value === null || (isPressure && second === null)} onPress={confirm} />
      <PickDay
        open={isPicking}
        onClose={() => setPicking(false)}
        day={day}
        onChoose={(next) => {
          setDay(next);
          setPicking(false);
        }}
      />
    </View>
  );
}

const words = { cm: 'centimeters', in: 'inches', '%': 'percent', mmHg: 'mmHg', bpm: 'beats a minute' };

const styles = StyleSheet.create({
  entry: { gap: 12, paddingBottom: 8 },
  boxes: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  box: { flex: 1, minHeight: 68 },
  section: { gap: 8, paddingTop: 20 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  grow: { flex: 1 },
  pressed: { opacity: 0.6 },
});

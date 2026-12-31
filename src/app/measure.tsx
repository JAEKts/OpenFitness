import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ExerciseChart } from '@/components/charts';
import { MeasureBox } from '@/components/measure-box';
import { MenuRow } from '@/components/menu-row';
import { PickDay } from '@/components/pick-day';
import { Sheet } from '@/components/sheet';
import { Button, Header, IconButton, Notices, Page, Rule, Txt } from '@/components/ui';
import {
  changeMeasurement,
  getMeasurements,
  type Measurement,
  ownMeasures,
  removeMeasure,
  removeMeasurement,
  restoreMeasurement,
  saveMeasurement,
} from '@/db/measurements';
import { getUnits } from '@/db/profile';
import { type Day, dayInText, dayLabel, today } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import {
  allMeasurables,
  inUnit,
  isBuiltIn,
  isLikely,
  lengthUnit,
  type LengthUnit,
  type Measurable,
  showMeasure,
  type Taken,
} from '@/lib/measures';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { useQuery, useSave } from '@/state/database';
import { say } from '@/state/toast';

/** One measurement: a new one, how it went over time, and every one there is. */
export default function MeasurePage() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  const save = useSave();
  const { all, units, own } = useQuery(
    ({ db }) => ({ all: getMeasurements(db, kind), units: getUnits(db), own: ownMeasures(db) }),
    [kind],
  );
  const [changing, setChanging] = useState<Measurement | null>(null);
  const [asking, setAsking] = useState<'options' | 'delete' | null>(null);
  const length = lengthUnit(units.weight, units.height);
  const measure = allMeasurables(own, length).find((one) => one.kind === kind);
  if (!measure) return <Redirect href="/measurements" />;

  const { name, unit, isPressure } = measure;
  // The latest one of each day. One day isn't a chart yet.
  const perDay = [...new Map(all.map((one) => [one.day, one])).values()];
  const pointsOf = (field: 'value' | 'second') =>
    perDay.flatMap((one) => (one[field] === null ? [] : { day: one.day, value: inUnit(one, one[field], length) }));
  const show = (value: number) => showMeasure({ kind, value, second: null, unit }, length);
  const whole = (value: number) => `${showNumber(value)} mmHg`;

  function remove(one: Measurement) {
    save(({ db }) => removeMeasurement(db, one.id));
    say(`Removed ${showMeasure(one, length)}`, () => save(({ db }) => restoreMeasurement(db, one.id)));
    setChanging(null);
  }

  function removeAll() {
    setAsking(null);
    goBack();
    const undo = save(({ db }) => removeMeasure(db, kind));
    say(`Deleted ${name}`, () => save(() => undo()));
  }

  return (
    <Page
      header={
        <Header back title={name}>
          {!isBuiltIn(kind) && (
            <IconButton label={`${name} options`} icon="ellipsis-horizontal" onPress={() => setAsking('options')} />
          )}
        </Header>
      }>
      <Entry
        key={all.length} // empty again once it's saved
        measure={measure}
        length={length}
        autoFocus={all.length === 0} // or else the keyboard would cover the chart
        onSave={(taken, day) => {
          save(({ db }) => saveMeasurement(db, day, taken));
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
            measure={measure}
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
      <Sheet open={asking === 'options'} onClose={() => setAsking(null)} title={name}>
        <MenuRow
          icon="create-outline"
          label="Change the name or unit"
          onPress={() => {
            setAsking(null);
            openPage({ pathname: '/measure-kind', params: { id: kind } });
          }}
        />
        <MenuRow
          icon="trash-outline"
          label={`Delete ${name}`}
          onPress={() => (all.length > 0 ? setAsking('delete') : removeAll())}
        />
      </Sheet>
      <Sheet
        open={asking === 'delete'}
        onClose={() => setAsking(null)}
        title={`Delete ${name}?`}
        text={all.length === 1 ? 'Its one measurement goes too.' : `Its ${all.length} measurements go too.`}>
        <Button icon="trash-outline" label="Delete it" onPress={removeAll} />
        <Button look="outlined" label="Keep it" onPress={() => setAsking(null)} />
      </Sheet>
    </Page>
  );
}

type EntryProps = {
  measure: Measurable;
  length: LengthUnit;
  /** One that's there already. */
  start?: Measurement;
  autoFocus?: boolean;
  onSave: (taken: Taken, day: Day) => void;
};

/** A big box for one measurement, and the day it's from. */
function Entry({ measure, length, start, autoFocus, onSave }: EntryProps) {
  const { kind, unit, isPressure, how } = measure;
  const [numbers, setNumbers] = useState({
    value: start ? inUnit(start, start.value, length) : null,
    second: start?.second ?? null,
  });
  const [day, setDay] = useState(start?.day ?? today());
  const [isPicking, setPicking] = useState(false);
  const [problem, setProblem] = useState(false);
  const { value, second } = numbers;

  function confirm() {
    if (value === null) return;
    const taken: Taken = { kind, value, second: isPressure ? second : null, unit };
    if (!isLikely(taken)) return setProblem(true);
    onSave(taken, day);
  }

  return (
    <View style={styles.entry}>
      {how && !start && <Txt quiet>{how}</Txt>}
      <MeasureBox
        big
        autoFocus={autoFocus}
        measure={measure}
        {...numbers}
        onChange={(next) => {
          setNumbers(next);
          setProblem(false);
        }}
      />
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

const styles = StyleSheet.create({
  entry: { gap: 12, paddingBottom: 8 },
  section: { gap: 8, paddingTop: 20 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  grow: { flex: 1 },
  pressed: { opacity: 0.6 },
});

import { Redirect, useIsFocused } from 'expo-router';
import { type RefObject, useRef, useState } from 'react';
import { StyleSheet, type TextInputInstance, View } from 'react-native';

import { Card, Rows } from '@/components/card';
import { NumberBox } from '@/components/number-box';
import { Section } from '@/components/section';
import { Field, SetupPage } from '@/components/setup-page';
import { Button, Choice, Notices, Txt } from '@/components/ui';
import { YourData } from '@/components/your-data';
import { getWeighIn, lastWeighIn, saveWeighIn } from '@/db/body';
import { endSetup, getAbout, getUnits, needsSetup, saveBody, setWeightUnit } from '@/db/profile';
import { getTargets } from '@/db/targets';
import { today } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { isAdult, type Sex } from '@/lib/needs';
import { openPage } from '@/lib/open-page';
import { withAnd } from '@/lib/text';
import { convertWeight, fromFeet, type HeightUnit, toFeet, type WeightUnit } from '@/lib/units';
import { getContents } from '@/state/backup';
import { useQuery, useSave } from '@/state/database';
import { useTheme } from '@/theme';

const tenths = (value: number) => Math.round(value * 10) / 10;

/** The first page of the setup. It comes up by itself once, and later from Settings. */
export default function AboutYou() {
  const theme = useTheme();
  const save = useSave();
  const focused = useIsFocused();
  const { isNew, about, weighIn, units, hasTarget, empty } = useQuery(
    ({ db }) => ({
      isNew: needsSetup(db),
      about: getAbout(db),
      weighIn: getWeighIn(db, today()) ?? lastWeighIn(db, today()),
      units: getUnits(db),
      hasTarget: getTargets(db, today()) !== null,
      empty: getContents(db).lastDay === null,
    }),
    [],
  );
  const [first] = useState(isNew);
  const [canRestore] = useState(empty);
  const [knowsCalories, setKnowsCalories] = useState(false);

  const [sex, setSex] = useState<Sex | 'none' | ''>(about.sex ?? (about.heightCm === null ? '' : 'none'));
  const [age, setAge] = useState(about.age);
  const [heightCm, setHeightCm] = useState(about.heightCm);
  const { weight: unit } = units;
  const lastWeight = weighIn && tenths(convertWeight(weighIn.value, weighIn.unit, unit));
  const [weight, setWeight] = useState(lastWeight);
  const [problem, setProblem] = useState<string | null>(null);
  const child = age !== null && age >= 5 && !isAdult(age);
  const heightBox = useRef<TextInputInstance>(null);
  const weightBox = useRef<TextInputInstance>(null);

  // Skipped, or filled in by restoring a copy from another phone
  if (first && !isNew && focused) return <Redirect href={knowsCalories ? '/targets' : '/'} />;

  function changeUnit(next: WeightUnit) {
    if (weight !== null) setWeight(tenths(convertWeight(weight, unit, next)));
    save(({ db }) => setWeightUnit(db, next));
  }

  function confirm() {
    if (sex === '' || age === null || heightCm === null || weight === null) return;
    const kg = convertWeight(weight, unit, 'kg');
    if (age < 5 || age > 110) return setProblem('That age doesn’t look right.');
    if (heightCm < 100 || heightCm > 250) return setProblem('That height doesn’t look right.');
    if (kg < 25 || kg > 350) return setProblem('That weight doesn’t look right.');
    save(({ db }) => {
      saveBody(db, { sex: sex === 'none' ? null : sex, age, heightCm });
      // Only a new number is a weigh-in. The one filled in from last time isn't.
      if (weight !== lastWeight) saveWeighIn(db, today(), weight, unit);
      if (child) endSetup(db);
    });
    if (!child) openPage('/setup/activity');
    else if (!first) goBack();
  }

  return (
    <SetupPage
      step={1}
      title={first ? 'Set up OpenFitness' : 'About you'}
      back={!first}
      next={{
        label: child ? 'Finish' : 'Next',
        disabled: sex === '' || !age || !heightCm || !weight,
        missing: withAnd(
          [sex === '' && 'sex', !age && 'age', !heightCm && 'height', !weight && 'weight'].filter(Boolean).join(', '),
        ),
        onPress: confirm,
      }}
      others={
        first && (
          <View style={styles.others}>
            {!hasTarget && (
              <Button
                look="plain"
                label="I already know my calories"
                onPress={() => {
                  setKnowsCalories(true);
                  save(({ db }) => endSetup(db));
                }}
              />
            )}
            {canRestore && <YourData newPhone />}
            <Button look="plain" label="Skip for now" onPress={() => save(({ db }) => endSetup(db))} />
          </View>
        )
      }>
      <Txt quiet>A few questions work out how much you need to eat. The app keeps your answers on this phone.</Txt>
      {first && ( // after that, Settings has a page for units
        <Choice
          options={[
            { value: 'lb', label: 'Pounds and feet' },
            { value: 'kg', label: 'Kilograms and cm' },
          ]}
          value={unit}
          onChange={changeUnit}
        />
      )}
      <Section title="Sex">
        <Card>
          <Choice
            options={[
              { value: 'male', label: 'Male' },
              { value: 'female', label: 'Female' },
              { value: 'none', label: 'Rather not say' },
            ]}
            value={sex}
            onChange={setSex}
          />
        </Card>
      </Section>
      <Rows>
        <Field label="Age">
          <NumberBox
            kind="whole"
            label="Age in years"
            value={age}
            onChange={setAge}
            onNext={() => heightBox.current?.focus()}
            style={styles.box}
          />
          <Txt aria-hidden quiet style={styles.unit}>
            years
          </Txt>
        </Field>
        <Field label="Height">
          <HeightBoxes
            key={units.height}
            unit={units.height}
            cm={heightCm}
            onChange={setHeightCm}
            first={heightBox}
            onNext={() => weightBox.current?.focus()}
          />
        </Field>
        <Field label="Weight">
          <NumberBox
            key={unit}
            ref={weightBox}
            label={`Weight in ${unit === 'kg' ? 'kilograms' : 'pounds'}`}
            value={weight}
            onChange={setWeight}
            style={styles.box}
          />
          <Txt aria-hidden quiet style={styles.unit}>
            {unit}
          </Txt>
        </Field>
      </Rows>
      {child && (
        <Txt>
          The calculation is made for people of 19 and over, so you’ll go on without a calorie target. Everything else
          in the app works.
        </Txt>
      )}
      <Notices>{problem && <Txt style={{ color: theme.problem }}>{problem}</Txt>}</Notices>
    </SetupPage>
  );
}

type HeightProps = {
  unit: HeightUnit;
  cm: number | null;
  onChange: (cm: number | null) => void;
  first: RefObject<TextInputInstance | null>;
  onNext: () => void;
};

function HeightBoxes({ unit, cm, onChange, first, onNext }: HeightProps) {
  const inchesBox = useRef<TextInputInstance>(null);
  const start = cm === null ? null : toFeet(cm);
  const [feet, setFeet] = useState(start && start.feet);
  const [inches, setInches] = useState(start && start.inches);

  if (unit === 'cm') {
    return (
      <>
        <NumberBox
          ref={first}
          kind="whole"
          label="Height in centimeters"
          value={cm === null ? null : Math.round(cm)}
          onChange={onChange}
          onNext={onNext}
          style={styles.box}
        />
        <Txt aria-hidden quiet style={styles.unit}>
          cm
        </Txt>
      </>
    );
  }
  const change = (nextFeet: number | null, nextInches: number | null) => {
    setFeet(nextFeet);
    setInches(nextInches);
    onChange(nextFeet === null ? null : fromFeet(nextFeet, nextInches ?? 0));
  };
  return (
    <>
      <NumberBox
        ref={first}
        kind="whole"
        label="Height, feet"
        value={feet}
        onChange={(value) => change(value, inches)}
        onNext={() => inchesBox.current?.focus()}
        style={styles.small}
      />
      <Txt aria-hidden quiet>
        ft
      </Txt>
      <NumberBox
        ref={inchesBox}
        kind="whole"
        label="Height, inches"
        value={inches}
        onChange={(value) => change(feet, value)}
        onNext={onNext}
        style={styles.small}
      />
      <Txt aria-hidden quiet style={styles.unit}>
        in
      </Txt>
    </>
  );
}

const styles = StyleSheet.create({
  box: { width: 96 },
  small: { width: 64 },
  // Wide enough to line the boxes up, and wider when the letters are.
  unit: { minWidth: 40 },
  others: { gap: 8, paddingTop: 16 },
});

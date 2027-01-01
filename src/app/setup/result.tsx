import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Rows } from '@/components/card';
import { GoalBar } from '@/components/goals';
import { MacroRow } from '@/components/macro-row';
import { Section } from '@/components/section';
import { SetupPage } from '@/components/setup-page';
import { Big, big, Button, Fact, Txt } from '@/components/ui';
import { getWeighIn, lastWeighIn } from '@/db/body';
import { setGoal } from '@/db/goals';
import { endSetup, getAbout, getNetCarbs, getWeightUnit } from '@/db/profile';
import { getTargets, setTargets } from '@/db/targets';
import { today } from '@/lib/dates';
import { proteinIsCapped, suggestMacros } from '@/lib/macros';
import { workOut } from '@/lib/needs';
import { showNumber } from '@/lib/numbers';
import { convertWeight, showWeight } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';

/** The calculation line by line, and what it comes to. */
export default function YourCalories() {
  const rate = Number(useLocalSearchParams<{ rate: string }>().rate ?? 0);
  const save = useSave();
  const { about, weighIn, unit, current, net } = useQuery(
    ({ db }) => ({
      about: getAbout(db),
      weighIn: getWeighIn(db, today()) ?? lastWeighIn(db, today()),
      unit: getWeightUnit(db),
      current: getTargets(db, today()),
      net: getNetCarbs(db),
    }),
    [],
  );
  const { sex, age, heightCm, walkMinutes, workoutsWeek } = about;
  if (age === null || heightCm === null || walkMinutes === null || workoutsWeek === null || !weighIn) {
    return <Redirect href="/setup" />;
  }

  const weightKg = convertWeight(weighIn.value, weighIn.unit, 'kg');
  const needs = workOut({ sex, age, heightCm, weightKg, walkMinutes, workoutsWeek, rate });
  const grams = suggestMacros(needs.kcal, weightKg);
  const total = (amount: number) => ({ amount, atLeast: false });
  const totals = {
    kcal: total(needs.kcal),
    protein: total(grams.protein),
    carbs: total(grams.carbs),
    fat: total(grams.fat),
  };
  const weekly = showWeight((weightKg * Math.abs(rate)) / 100, 'kg', unit);
  const keeps = current !== null && Math.round(current.kcal) !== needs.kcal;

  function finish(use: boolean) {
    save(({ db }) => {
      setGoal(db, today(), rate);
      if (use) setTargets(db, today(), { kcal: needs.kcal, ...grams }, 'auto');
      endSetup(db);
    });
    router.dismissTo('/');
  }

  return (
    <SetupPage step={4} title="Your calories">
      <View accessible style={styles.total}>
        <Big size={big.today}>{showNumber(needs.kcal)}</Big>
        <Txt kind="strong" quiet>
          kcal a day
        </Txt>
      </View>
      <View style={styles.macros}>
        <GoalBar totals={totals} targets={grams} />
        <MacroRow totals={totals} net={net} />
      </View>
      <Txt quiet>Every day, the plates start empty and fill up as you get to these goals.</Txt>
      <Section title="How it adds up">
        <Rows>
          <Fact label="A quiet day at your age and size" value={showNumber(needs.quiet)} />
          {needs.active > 0 && (
            <Fact
              label={workoutsWeek > 0 ? 'Your walking and workouts' : 'Your walking'}
              value={signed(needs.active)}
            />
          )}
          <Fact
            label="You burn about"
            value={showNumber(needs.burn)}
            more={`Two out of three people like you burn ${showNumber(needs.low)} to ${showNumber(needs.high)}.`}
          />
          {needs.change !== 0 && (
            <Fact
              label={needs.held ? 'To lose weight' : `To ${rate > 0 ? 'gain' : 'lose'} ${weekly} a week`}
              value={signed(needs.change)}
            />
          )}
        </Rows>
        {needs.held && (
          <Txt>
            Losing {weekly} a week would mean eating less than{' '}
            {needs.held === 'rest' ? 'your body needs at rest' : 'is advised without a doctor'}, so this{' '}
            {needs.change < 0
              ? `stops at ${showNumber(needs.kcal)} and you’ll lose more slowly.`
              : 'keeps your weight the same. A doctor can help you plan for less.'}
          </Txt>
        )}
        <Txt quiet>
          {proteinIsCapped(needs.kcal, weightKg)
            ? 'Protein is 35% of your calories, the top of the recommended range.'
            : `Protein is ${unit === 'kg' ? '1.6 g for each kilogram' : '0.7 g for each pound'} you weigh. In 49 pooled studies, more than that built no extra muscle.`}
        </Txt>
        <Txt quiet>
          This is a starting point, from people whose burn was measured. Weigh in often, and change it if your weight
          doesn’t move as planned. If you’re pregnant, breastfeeding or have a health condition, ask a doctor first.
        </Txt>
      </Section>
      <View style={styles.actions}>
        <Button label={`Use ${showNumber(needs.kcal)} kcal a day`} onPress={() => finish(true)} />
        {keeps && <Button look="tonal" label={`Keep my ${showNumber(current.kcal)}`} onPress={() => finish(false)} />}
      </View>
    </SetupPage>
  );
}

const signed = (kcal: number) => `${kcal < 0 ? '−' : '+'}${showNumber(Math.abs(kcal))}`;

const styles = StyleSheet.create({
  macros: { gap: 12, paddingBottom: 4 },
  total: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  actions: { gap: 8, paddingTop: 8 },
});

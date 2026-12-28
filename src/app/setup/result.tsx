import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { LoadedBar } from '@/components/loaded-bar';
import { SetupPage } from '@/components/setup-page';
import { Big, Button, Rule, Txt } from '@/components/ui';
import { getWeighIn, lastWeighIn } from '@/db/body';
import { setGoal } from '@/db/goals';
import { endSetup, getAbout, getNetCarbs, getWeightUnit } from '@/db/profile';
import { getTargets, setTargets } from '@/db/targets';
import { today } from '@/lib/dates';
import { proteinIsCapped, suggestMacros } from '@/lib/macros';
import { dayKinds, workOut } from '@/lib/needs';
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
  const { sex, age, heightCm, dayFactor, workoutsWeek } = about;
  if (age === null || heightCm === null || dayFactor === null || workoutsWeek === null || !weighIn) {
    return <Redirect href="/setup" />;
  }

  const weightKg = convertWeight(weighIn.value, weighIn.unit, 'kg');
  const needs = workOut({ sex, age, heightCm, weightKg, dayFactor, workoutsWeek, rate });
  const grams = suggestMacros(needs.kcal, weightKg);
  const total = (amount: number) => ({ amount, atLeast: false });
  const totals = {
    kcal: total(needs.kcal),
    protein: total(grams.protein),
    carbs: total(grams.carbs),
    fat: total(grams.fat),
  };
  const dayName = dayKinds.find(({ factor }) => factor === dayFactor)?.name.toLowerCase();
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
      <View>
        <Line label="Your body at rest" kcal={needs.rest} />
        <Line label={`Your day, ${dayName}`} kcal={needs.day} />
        {workoutsWeek > 0 && (
          <Line
            label={workoutsWeek === 1 ? '1 workout a week' : `${workoutsWeek} workouts a week`}
            kcal={needs.workouts}
          />
        )}
        <Rule />
        <Line label="You burn about" kcal={needs.burn} strong />
        {needs.change !== 0 && (
          <Line
            label={needs.held ? 'To lose weight' : `To ${rate > 0 ? 'gain' : 'lose'} ${weekly} a week`}
            kcal={needs.change}
            signed
          />
        )}
        <Rule />
      </View>
      <View style={styles.total}>
        <Big size={48}>{showNumber(needs.kcal)}</Big>
        <Txt kind="section" quiet>
          kcal a day
        </Txt>
      </View>
      {needs.held && (
        <Txt>
          Losing {weekly} a week would mean eating less than{' '}
          {needs.held === 'rest' ? 'your body needs at rest' : 'is advised without a doctor'}, so this{' '}
          {needs.change < 0
            ? `stops at ${showNumber(needs.kcal)} and you’ll lose more slowly.`
            : 'keeps your weight the same. A doctor can help you plan for less.'}
        </Txt>
      )}
      <LoadedBar totals={totals} carbsName={net ? 'net carbs' : 'carbs'} />
      <Txt quiet>
        {proteinIsCapped(needs.kcal, weightKg)
          ? 'Protein is 35% of your calories, the top of the recommended range.'
          : `Protein is ${unit === 'kg' ? '1.6 g for each kilogram' : '0.7 g for each pound'} you weigh. In 49 pooled studies, more than that built no extra muscle.`}
      </Txt>
      <Txt quiet>
        This is a starting point. A formula can be a few hundred calories off for any one person, so weigh in often and
        change it if your weight doesn’t move as planned. If you’re pregnant, breastfeeding or have a health condition,
        ask a doctor first.
      </Txt>
      <View style={styles.actions}>
        <Button label={`Use ${showNumber(needs.kcal)} kcal a day`} onPress={() => finish(true)} />
        {keeps && (
          <Button look="outlined" label={`Keep my ${showNumber(current.kcal)}`} onPress={() => finish(false)} />
        )}
      </View>
    </SetupPage>
  );
}

type LineProps = { label: string; kcal: number; strong?: boolean; signed?: boolean };

function Line({ label, kcal, strong = false, signed = false }: LineProps) {
  const sign = signed ? (kcal < 0 ? '−' : '+') : '';
  return (
    <View style={styles.line}>
      <Txt style={[styles.label, strong && styles.strong]}>{label}</Txt>
      <Big size={20}>
        {sign}
        {showNumber(Math.abs(kcal))}
      </Big>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40, paddingVertical: 6 },
  label: { flex: 1 },
  strong: { fontWeight: '700' },
  total: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: -8 },
  actions: { gap: 12, paddingTop: 4 },
});

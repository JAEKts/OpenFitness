import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  BurnChart,
  FoodCharts,
  foodSteps,
  showKcal,
  type Span,
  Timeline,
  TrainingCharts,
  WeightChart,
} from '@/components/charts';
import { Button, Header, Page, Rule, Segments, Txt } from '@/components/ui';
import { type Burn, getBurn } from '@/db/burn';
import { possibleKeyLifts } from '@/db/exercises';
import { getGoalWithStart } from '@/db/goals';
import { getNetCarbs, getWeightUnit } from '@/db/profile';
import { firstDay, foodDays, keyLiftBests, setsByMuscle, trainingDays, weighIns } from '@/db/progress';
import { targetHistory } from '@/db/targets';
import { targetsByDay } from '@/db/training-plan';
import { checkDays, checkNeeds } from '@/lib/burn';
import { addDays, dayNumber, shortDate, today } from '@/lib/dates';
import { startOf, stepFor } from '@/lib/scale';
import { standsOut } from '@/lib/stands-out';
import { strengthLine } from '@/lib/strength';
import { smooth, weeklyChange } from '@/lib/trend';
import { firstWeekday } from '@/lib/weekdays';
import { useListQuery } from '@/state/database';

const ranges = [
  { value: 'month', label: '4 weeks', days: 28 },
  { value: 'quarter', label: '3 months', days: 91 },
  { value: 'year', label: 'A year', days: 365 },
  { value: 'all', label: 'All', days: Infinity },
] as const;
type Range = (typeof ranges)[number]['value'];

/** Strength, food, body weight and burn over time: first together, then one by one. */
export default function Progress() {
  const [range, setRange] = useState<Range>('quarter');
  const to = today();
  const data = useListQuery(
    ({ db }) => {
      const first = firstDay(db) ?? to;
      const wanted = range === 'all' ? first : addDays(to, 1 - ranges.find(({ value }) => value === range)!.days);
      // From your first day on, but never less than four weeks, so a new chart isn't one wide bar.
      const from = [wanted, first].reduce((a, b) => (a > b ? a : b));
      const shortest = addDays(to, 1 - ranges[0].days);
      const span = { from: from < shortest ? from : shortest, to };
      const net = getNetCarbs(db);
      const weights = weighIns(db).filter(({ day }) => day <= to);
      const step = stepFor(dayNumber(to) - dayNumber(span.from) + 1);
      return {
        isEmpty: firstDay(db) === null,
        span: { ...span, step } satisfies Span,
        net,
        unit: getWeightUnit(db),
        food: foodDays(db, startOf(span.from, 'month', 0), to, net),
        lately: foodDays(db, addDays(to, -checkDays), to, net).filter(({ full }) => full),
        targets: targetHistory(db),
        // A bar for a week or a month is an average, and so is the target then.
        barTargets: step === 'day' ? targetsByDay(db, span.from, to) : targetHistory(db),
        weights,
        trend: smooth(weights),
        burn: getBurn(db, to),
        goal: getGoalWithStart(db),
        lifts: keyLiftBests(db),
        hasLifts: possibleKeyLifts(db).length > 0,
        training: trainingDays(db, startOf(span.from, 'month', 0), to),
        muscles: setsByMuscle(db, span.from, to),
      };
    },
    [range, to],
  );
  const { span, unit, targets, weights, trend, burn, goal } = data;
  const steps = foodSteps(data.food, span).filter(({ start }) => start >= startOf(span.from, span.step, firstWeekday));
  const strength = strengthLine(data.lifts, (day) => startOf(day, 'week', firstWeekday));

  const recent = weights.filter(({ day }) => day > addDays(to, -checkDays));
  const weekly = weeklyChange(recent);
  const latest = strength.at(-1);
  const before = latest && strength.filter(({ day }) => day <= addDays(latest.day, -checkDays)).at(-1);
  const proteinTarget = targets.at(-1)?.protein ?? 0;
  const lastDays = data.lately.slice(-7);
  const line = standsOut({
    pace: weekly === null ? null : (weekly / trend.at(-1)!.value) * 100,
    goal: goal?.rate ?? null,
    lowProtein:
      proteinTarget > 0
        ? { days: lastDays.filter(({ protein }) => protein < proteinTarget * 0.95).length, of: lastDays.length }
        : null,
    strength:
      latest && before && latest.day >= addDays(to, -checkDays) ? (latest.value / before.value) * 100 - 100 : null,
  });

  return (
    <Page
      header={
        <>
          <Header title="Progress" />
          <Segments options={ranges.map(({ value, label }) => ({ value, label }))} value={range} onChange={setRange} />
        </>
      }>
      {data.isEmpty ? (
        <View style={styles.section}>
          <Txt>
            Your charts start with the first thing you log. Weigh in most mornings and tick your full days of food, and
            the app can work out what you really burn.
          </Txt>
          <Button look="outlined" label="Weigh in" onPress={() => router.push('/weigh-in')} />
        </View>
      ) : (
        <>
          <View style={styles.section}>
            {line && <Txt kind="section">{line}</Txt>}
            <Timeline
              span={span}
              strength={strength}
              steps={steps}
              targets={data.barTargets}
              trend={trend}
              estimates={burn.estimates}
              unit={unit}
            />
            {data.hasLifts && (
              <Button
                look="plain"
                icon="barbell-outline"
                label={data.lifts.length > 0 ? 'Change your key lifts' : 'Pick your key lifts to see your strength'}
                onPress={() => router.push('/key-lifts')}
              />
            )}
          </View>

          <Section title="Your real burn">
            <BurnStatus burn={burn} />
            {burn.estimates.length > 0 && (
              <BurnChart span={span} estimates={burn.estimates} food={data.food} targets={targets} />
            )}
          </Section>

          <Section title="Body weight">
            {trend.some(({ day }) => day >= span.from) ? (
              <WeightChart span={span} weighIns={weights} trend={trend} unit={unit} goal={goal} />
            ) : (
              <Txt quiet>Your weigh-ins show up here, with a line through the daily swings.</Txt>
            )}
          </Section>

          <Section title="Calories and macros">
            {steps.length > 0 ? (
              <FoodCharts
                span={span}
                steps={steps}
                targets={data.barTargets}
                carbsName={data.net ? 'Net carbs' : 'Carbs'}
              />
            ) : (
              <Txt quiet>What you eat shows up here, next to your targets.</Txt>
            )}
          </Section>

          <Section title="Training">
            {data.training.length > 0 ? (
              <TrainingCharts span={span} days={data.training} muscles={data.muscles} unit={unit} />
            ) : (
              <Txt quiet>Your workouts show up here, with the sets each muscle got.</Txt>
            )}
          </Section>
        </>
      )}
    </Page>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <Rule />
      <View style={styles.section}>
        <Txt kind="section" accessibilityRole="header">
          {title}
        </Txt>
        {children}
      </View>
    </>
  );
}

/** How far along the four weeks are, and the way to the check once they're over. */
function BurnStatus({ burn }: { burn: Burn }) {
  const { estimates, equation, check } = burn;
  const now = today();
  if (equation === null) {
    return (
      <>
        <Txt quiet>
          The app works this out from your food and your weigh-ins. It starts from your size and your days, so answer
          the setup and weigh in first.
        </Txt>
        <Button look="outlined" label="Open the setup" onPress={() => router.push('/setup')} />
      </>
    );
  }
  if (check.ready) {
    return (
      <>
        <Txt>Your four weeks are up. See whether your target still fits what you burn.</Txt>
        <Button label="See your four-week check" onPress={() => router.push('/check-in')} />
      </>
    );
  }
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const have = `${count(check.fullDays, 'full day')} and ${count(check.weighIns, 'weigh-in')}`;
  const missing = [
    check.fullDays < checkNeeds ? count(checkNeeds - check.fullDays, 'more full day') : null,
    check.weighIns < checkNeeds ? count(checkNeeds - check.weighIns, 'more weigh-in') : null,
  ].filter(Boolean);
  return (
    <Txt quiet>
      {estimates.length <= checkDays && `For now this is mostly the setup’s estimate of ${showKcal(equation)}. `}
      {check.on === null
        ? 'The four weeks start with your first full day of food. Tick “Food fully logged” on Today.'
        : check.on > now
          ? `The next check of your target is on ${shortDate(check.on)}. ` +
            (missing.length > 0
              ? `It needs ${checkNeeds} full days of food and ${checkNeeds} weigh-ins from the four weeks before, and so far you have ${have}.`
              : `Your ${have} from the last four weeks are enough for it.`)
          : `The app can check your target after ${missing.join(' and ')}.`}
    </Txt>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10, paddingVertical: 20 },
});

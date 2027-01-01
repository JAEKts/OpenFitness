import { Redirect, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Empty } from '@/components/art';
import { Card, Rows } from '@/components/card';
import { isRange, type Range, RangeTabs, readFood, spanFor } from '@/components/chart-range';
import {
  BurnChart,
  FoodCharts,
  foodSteps,
  showKcal,
  StrengthChart,
  TrainingCharts,
  WeightChart,
} from '@/components/charts';
import { Button, Header, LinkRow, Page, Txt } from '@/components/ui';
import { type Burn, getBurn } from '@/db/burn';
import { possibleKeyLifts } from '@/db/exercises';
import { getGoalWithStart } from '@/db/goals';
import { type LoggedDay, loggedDays } from '@/db/logged-days';
import { getWeightUnit } from '@/db/profile';
import { keyLiftBests, setsByMuscle, trainingDays, weighIns } from '@/db/progress';
import { targetHistory } from '@/db/targets';
import { checkDays, checkNeeds } from '@/lib/burn';
import { addDays, shortDate, today } from '@/lib/dates';
import { arrival } from '@/lib/goal-weight';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { startOf } from '@/lib/scale';
import { strengthLine } from '@/lib/strength';
import { unbroken } from '@/lib/text';
import { smooth, weeklyChange } from '@/lib/trend';
import { showWeight, type WeightUnit } from '@/lib/units';
import { useQuery } from '@/state/database';
import { useFirstWeekday } from '@/state/settings';
import { between } from '@/theme';

type ChartProps = { range: Range };
const pages: Record<string, { title: string; Content: (props: ChartProps) => ReactNode }> = {
  strength: { title: 'Strength', Content: Strength },
  training: { title: 'Training', Content: Training },
  food: { title: 'Calories and macros', Content: Food },
  weight: { title: 'Body weight', Content: Weight },
  burn: { title: 'Your real burn', Content: RealBurn },
};

/** One of the charts of Progress on its own page, with everything that belongs to it. */
export default function ChartPage() {
  const params = useLocalSearchParams<{ of: string; range?: string }>();
  const [range, setRange] = useState<Range>(isRange(params.range) ? params.range : 'quarter');
  const page = pages[params.of];
  if (!page) return <Redirect href="/progress" />;
  const { title, Content } = page;
  return (
    <Page
      header={
        <>
          <Header back title={title} />
          <RangeTabs value={range} onChange={setRange} />
        </>
      }>
      <View style={styles.page}>
        <Content range={range} />
      </View>
    </Page>
  );
}

function Strength({ range }: ChartProps) {
  const to = today();
  const weekStart = useFirstWeekday();
  const { span, bests, lifts, unit } = useQuery(
    ({ db }) => ({
      span: spanFor(db, range, to, weekStart),
      bests: keyLiftBests(db),
      lifts: possibleKeyLifts(db).filter(({ isKeyLift }) => isKeyLift === 1),
      unit: getWeightUnit(db),
    }),
    [range, to, weekStart],
  );
  const weekOf = (day: string) => startOf(day, 'week', weekStart);
  const start = weekOf(span.from);
  return (
    <>
      <Card>
        <StrengthChart span={span} strength={strengthLine(bests, weekOf)} />
      </Card>
      <Txt kind="small" quiet>
        Your key lifts together, by the best estimated one-rep max of each week. Pick three to five that you do every
        week.
      </Txt>
      <Rows>
        {lifts.map(({ id, name }) => {
          // The best of the first week in the chart, against the best of the latest one.
          const own = strengthLine(
            bests.filter(({ exerciseId }) => exerciseId === id),
            weekOf,
          ).filter(({ day }) => day >= start);
          const latest = bests.filter(({ exerciseId }) => exerciseId === id).at(-1);
          const change = own.length > 1 ? (own.at(-1)!.value / own[0]!.value) * 100 - 100 : null;
          return (
            <LinkRow
              key={id}
              label={name}
              detail={
                latest
                  ? `One-rep max about ${unbroken(showWeight(latest.kg, 'kg', unit))}`
                  : 'No sets of 12 reps or fewer yet'
              }
              value={change === null ? undefined : showChange(change)}
              onPress={() => openPage({ pathname: '/exercise/[id]', params: { id } })}
            />
          );
        })}
      </Rows>
      <Button
        look="tonal"
        label={lifts.length > 0 ? 'Change your key lifts' : 'Pick your key lifts'}
        onPress={() => openPage('/key-lifts')}
      />
    </>
  );
}

const showChange = (percent: number) =>
  `${percent >= 0.05 ? '+' : percent <= -0.05 ? '−' : ''}${showNumber(Math.abs(percent), 1)}%`;

function Training({ range }: ChartProps) {
  const to = today();
  const weekStart = useFirstWeekday();
  const { span, days, muscles, unit } = useQuery(
    ({ db }) => {
      const span = spanFor(db, range, to, weekStart);
      return {
        span,
        days: trainingDays(db, startOf(span.from, 'month', 0), to),
        muscles: setsByMuscle(db, span.from, to),
        unit: getWeightUnit(db),
      };
    },
    [range, to, weekStart],
  );
  if (days.length === 0) {
    return <Empty art="kettlebell" title="No workouts yet" text="They show up here, with the sets each muscle got." />;
  }
  return <TrainingCharts span={span} days={days} muscles={muscles} unit={unit} />;
}

function Food({ range }: ChartProps) {
  const to = today();
  const weekStart = useFirstWeekday();
  const { span, food, odd, targets, carbsName } = useQuery(
    ({ db }) => {
      const span = spanFor(db, range, to, weekStart);
      return { span, ...readFood(db, span, loggedDays(db, to)) };
    },
    [range, to, weekStart],
  );
  const steps = foodSteps(food, span).filter(({ start }) => start >= startOf(span.from, span.step, weekStart));
  return (
    <>
      {steps.length > 0 ? (
        <Card>
          <FoodCharts span={span} steps={steps} targets={targets} carbsName={carbsName} />
        </Card>
      ) : (
        <Empty art="bowl" title="No food yet" text="What you eat shows up here, next to your targets." />
      )}
      <Rows>
        {odd.length > 0 && <LeftOut odd={odd} />}
        <LinkRow
          label="Vitamins, minerals and the rest"
          onPress={() => openPage({ pathname: '/nutrients', params: { day: to } })}
        />
      </Rows>
    </>
  );
}

function Weight({ range }: ChartProps) {
  const to = today();
  const weekStart = useFirstWeekday();
  const { span, weights, goal, unit } = useQuery(
    ({ db }) => ({
      span: spanFor(db, range, to, weekStart),
      weights: weighIns(db).filter(({ day }) => day <= to),
      goal: getGoalWithStart(db),
      unit: getWeightUnit(db),
    }),
    [range, to, weekStart],
  );
  const trend = smooth(weights);
  return (
    <>
      {trend.some(({ day }) => day >= span.from) ? (
        <Card>
          <WeightChart span={span} weighIns={weights} trend={trend} unit={unit} goal={goal} />
        </Card>
      ) : (
        <Empty art="scale" title="No weigh-ins yet" text="They show up here, with a line through the daily swings." />
      )}
      <Button look="tonal" label="Weigh in" onPress={() => openPage('/weigh-in')} />
      <GoalWeight
        goal={goal}
        now={trend.at(-1)?.value ?? null}
        weekly={weeklyChange(weights.filter(({ day }) => day > addDays(to, -checkDays)))}
        unit={unit}
      />
    </>
  );
}

type GoalWeightProps = {
  goal: { rate: number; targetKg: number | null } | null;
  /** The trend now, in kilograms. */
  now: number | null;
  /** How much a week it went up lately, in kilograms. */
  weekly: number | null;
  unit: WeightUnit;
};

/** The weight to get to, and when. */
function GoalWeight({ goal, now, weekly, unit }: GoalWeightProps) {
  if (now === null) return null;
  const targetKg = goal?.targetKg ?? null;
  let detail = 'Pick one, and see when you’d get there';
  if (goal && targetKg !== null) {
    const when = arrival({ from: now, to: targetKg, today: today() }, goal.rate, weekly && (weekly / now) * 100);
    const { planned, real } = when.kind === 'reached' ? { planned: null, real: null } : when;
    detail =
      when.kind === 'reached'
        ? 'You’re there'
        : real
          ? `Around ${shortDate(real)} at how it’s going${planned ? `, or ${shortDate(planned)} at your plan’s pace` : ''}`
          : planned
            ? `Around ${shortDate(planned)} at your plan’s pace`
            : 'Your plan doesn’t go there. You can change it in your targets';
  }
  return (
    <Rows>
      <LinkRow
        label="Goal weight"
        value={targetKg === null ? undefined : showWeight(targetKg, 'kg', unit)}
        detail={detail}
        onPress={() => openPage('/goal-weight')}
      />
    </Rows>
  );
}

function RealBurn({ range }: ChartProps) {
  const to = today();
  const weekStart = useFirstWeekday();
  const { span, burn, food, odd, targets } = useQuery(
    ({ db }) => {
      const span = spanFor(db, range, to, weekStart);
      const logged = loggedDays(db, to);
      return { span, burn: getBurn(db, to, logged), ...readFood(db, span, logged), targets: targetHistory(db) };
    },
    [range, to, weekStart],
  );
  return (
    <>
      {burn.estimates.length > 0 && (
        <Card>
          <BurnChart span={span} estimates={burn.estimates} food={food} targets={targets} />
        </Card>
      )}
      <BurnStatus burn={burn} />
      <Rows>{odd.length > 0 && <LeftOut odd={odd} />}</Rows>
    </>
  );
}

/** How far along the four weeks are, and the way to the check once they're over. */
function BurnStatus({ burn }: { burn: Burn }) {
  const { estimates, equation, check } = burn;
  const now = today();
  if (equation === null) {
    return (
      <Empty
        art="scale"
        title="Nothing to go by yet"
        text="The app works this out from your food and your weigh-ins. It starts from your size and your days, so answer the setup and weigh in first.">
        <Button look="tonal" label="Open the setup" onPress={() => openPage('/setup')} />
      </Empty>
    );
  }
  if (check.ready) {
    return (
      <>
        <Txt>Your four weeks are up. See whether your target still fits what you burn.</Txt>
        <Button label="See your four-week check" onPress={() => openPage('/check-in')} />
      </>
    );
  }
  const days = (n: number, more = '') => `${n} ${more}${n === 1 ? 'day' : 'days'} of food`;
  const weighIns = (n: number, more = '') => `${n} ${more}weigh-in${n === 1 ? '' : 's'}`;
  const have = `${days(check.foodDays)} and ${weighIns(check.weighIns)}`;
  const missing = [
    check.foodDays < checkNeeds ? days(checkNeeds - check.foodDays, 'more ') : null,
    check.weighIns < checkNeeds ? weighIns(checkNeeds - check.weighIns, 'more ') : null,
  ].filter(Boolean);
  return (
    <Txt quiet>
      {estimates.length <= checkDays && `For now this is mostly the setup’s estimate of ${showKcal(equation)}. `}
      {check.on === null
        ? 'The four weeks start with your first weigh-in and your first day of food.'
        : check.on > now
          ? `The next check of your target is on ${shortDate(check.on)}. ` +
            (missing.length > 0
              ? `It needs ${days(checkNeeds)} and ${weighIns(checkNeeds)} from the four weeks before, and so far you have ${have}.`
              : `Your ${have} from the last four weeks are enough for it.`)
          : `The app can check your target after ${missing.join(' and ')}.`}
    </Txt>
  );
}

/** The way to the days that don't count. */
function LeftOut({ odd }: { odd: LoggedDay[] }) {
  const out = odd.filter(({ counts }) => !counts).length;
  return (
    <LinkRow
      label={out === 0 ? 'No days left out' : out === 1 ? '1 day left out' : `${out} days left out`}
      detail={
        out === 0
          ? `You let ${odd.length === 1 ? 'one odd day' : `${odd.length} odd days`} count`
          : 'So far from what you usually eat that something may be missing'
      }
      onPress={() => openPage('/left-out')}
    />
  );
}

const styles = StyleSheet.create({ page: { gap: between, paddingTop: 8 } });

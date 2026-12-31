import { Fragment, type ReactNode, useState } from 'react';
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
import { Button, Header, IconButton, LinkRow, Page, Rule, Segments, Txt } from '@/components/ui';
import { type Burn, getBurn } from '@/db/burn';
import { hasPossibleKeyLifts } from '@/db/exercises';
import { getGoalWithStart } from '@/db/goals';
import { type LoggedDay, loggedDays } from '@/db/logged-days';
import { latestMeasurements } from '@/db/measurements';
import { getPhotos } from '@/db/photos';
import { getNetCarbs, getUnits, getWeightUnit } from '@/db/profile';
import { firstDay, foodDays, keyLiftBests, setsByMuscle, trainingDays, weighIns } from '@/db/progress';
import { reportToShow, spanOf, trainingIn } from '@/db/report';
import { targetHistory } from '@/db/targets';
import { targetsByDay } from '@/db/training-plan';
import { checkDays, checkNeeds } from '@/lib/burn';
import { addDays, dayInText, dayNumber, shortDate, today } from '@/lib/dates';
import { arrival } from '@/lib/goal-weight';
import { lengthUnit, measures, showMeasure } from '@/lib/measures';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { type ProgressPart, progressParts } from '@/lib/parts';
import { periodName } from '@/lib/report-text';
import { startOf, stepFor } from '@/lib/scale';
import { standsOut } from '@/lib/stands-out';
import { strengthLine } from '@/lib/strength';
import { smooth, weeklyChange } from '@/lib/trend';
import { showWeight, type WeightUnit } from '@/lib/units';
import { useListQuery } from '@/state/database';
import { useFirstWeekday, useSettings } from '@/state/settings';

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
  const weekStart = useFirstWeekday();
  const settings = useSettings();
  const data = useListQuery(
    ({ db, photos }) => {
      const first = firstDay(db) ?? to;
      const wanted = range === 'all' ? first : addDays(to, 1 - ranges.find(({ value }) => value === range)!.days);
      // From your first day on, but never less than four weeks, so a new chart isn't one wide bar.
      const from = [wanted, first].reduce((a, b) => (a > b ? a : b));
      const shortest = addDays(to, 1 - ranges[0].days);
      const span = { from: from < shortest ? from : shortest, to };
      const net = getNetCarbs(db);
      const units = getUnits(db);
      const period = reportToShow(db, to);
      const weights = weighIns(db).filter(({ day }) => day <= to);
      const step = stepFor(dayNumber(to) - dayNumber(span.from) + 1);
      const logged = loggedDays(db, to);
      const counting = new Set(logged.flatMap(({ day, counts }) => (counts ? day : [])));
      return {
        isEmpty: firstDay(db) === null,
        span: { ...span, step, weekStart } satisfies Span,
        net,
        unit: getWeightUnit(db),
        food: foodDays(db, startOf(span.from, 'month', 0), to, net, counting),
        lately: foodDays(db, addDays(to, -checkDays), to, net, counting).filter(({ counts }) => counts),
        odd: logged.filter(({ day, isOdd }) => isOdd && day >= span.from),
        targets: targetHistory(db),
        // A bar for a week or a month is an average, and so is the target then.
        barTargets: step === 'day' ? targetsByDay(db, span.from, to) : targetHistory(db),
        weights,
        trend: smooth(weights),
        burn: getBurn(db, to, logged),
        goal: getGoalWithStart(db),
        lifts: keyLiftBests(db),
        hasLifts: hasPossibleKeyLifts(db),
        training: trainingDays(db, startOf(span.from, 'month', 0), to),
        muscles: setsByMuscle(db, span.from, to),
        report: { period, workouts: trainingIn(db, spanOf(period)).workouts, isRunning: spanOf(period).to >= to },
        measured: latestMeasurements(db),
        photos: getPhotos(photos),
        length: lengthUnit(units.weight, units.height),
      };
    },
    [range, to, weekStart],
  );
  const { span, unit, targets, weights, trend, burn, goal, report } = data;
  const steps = foodSteps(data.food, span).filter(({ start }) => start >= startOf(span.from, span.step, weekStart));
  const strength = strengthLine(data.lifts, (day) => startOf(day, 'week', weekStart));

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

  const parts: Record<ProgressPart, ReactNode> = {
    report: (
      <>
        <LinkRow
          label={`Your ${periodName(report.period)}`}
          detail={
            report.workouts === 0
              ? 'Workouts, records, food and weight, by month or year'
              : `${showNumber(report.workouts)} ${report.workouts === 1 ? 'workout' : 'workouts'}${report.isRunning ? ' so far' : ''}, and records, food and weight`
          }
          onPress={() => openPage({ pathname: '/report', params: { period: report.period } })}
        />
        <Rule />
      </>
    ),
    together: (
      <View style={styles.section}>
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
            onPress={() => openPage('/key-lifts')}
          />
        )}
      </View>
    ),
    burn: (
      <Section title="Your real burn">
        <BurnStatus burn={burn} />
        {burn.estimates.length > 0 && (
          <BurnChart span={span} estimates={burn.estimates} food={data.food} targets={targets} />
        )}
        <LeftOut odd={data.odd} />
      </Section>
    ),
    weight: (
      <Section title="Body weight">
        {trend.some(({ day }) => day >= span.from) ? (
          <WeightChart span={span} weighIns={weights} trend={trend} unit={unit} goal={goal} />
        ) : (
          <Txt quiet>Your weigh-ins show up here, with a line through the daily swings.</Txt>
        )}
        <GoalWeight goal={goal} now={trend.at(-1)?.value ?? null} weekly={weekly} unit={unit} />
      </Section>
    ),
    body: (
      <>
        <Rule />
        <LinkRow
          label="Measurements"
          detail={
            data.measured
              .slice(0, 3)
              .map((one) => `${measures[one.kind].name} ${showMeasure(one, data.length)}`)
              .join(', ') || 'Waist, body fat, blood pressure and more'
          }
          onPress={() => openPage('/measurements')}
        />
        <Rule />
        <LinkRow
          label="Photos"
          detail={
            data.photos.length === 0
              ? 'Take one now and then, and put them side by side'
              : `${data.photos.length === 1 ? 'One' : data.photos.length}, the last from ${dayInText(data.photos[0]!.day)}`
          }
          onPress={() => openPage('/photos')}
        />
      </>
    ),
    food: (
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
    ),
    training: (
      <Section title="Training">
        {data.training.length > 0 ? (
          <TrainingCharts span={span} days={data.training} muscles={data.muscles} unit={unit} />
        ) : (
          <Txt quiet>Your workouts show up here, with the sets each muscle got.</Txt>
        )}
      </Section>
    ),
  };

  return (
    <Page
      header={
        <>
          <Header title="Progress">
            <IconButton
              label="Choose what Progress shows"
              icon="options-outline"
              onPress={() => openPage('/settings/progress')}
            />
          </Header>
          <Segments options={ranges.map(({ value, label }) => ({ value, label }))} value={range} onChange={setRange} />
        </>
      }>
      {data.isEmpty ? (
        <View style={styles.section}>
          <Txt>
            Your charts start with the first thing you log. Weigh in most mornings and log what you eat, and the app can
            work out what you really burn.
          </Txt>
          <Button look="outlined" label="Weigh in" onPress={() => openPage('/weigh-in')} />
        </View>
      ) : (
        <>
          {line && (
            <Txt kind="section" style={styles.stands}>
              {line}
            </Txt>
          )}
          {progressParts.shown(settings.progressParts).map((part) => (
            <Fragment key={part}>{parts[part]}</Fragment>
          ))}
        </>
      )}
    </Page>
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
    <LinkRow
      label={targetKg === null ? 'Goal weight' : `Goal weight: ${showWeight(targetKg, 'kg', unit)}`}
      detail={detail}
      onPress={() => openPage('/goal-weight')}
    />
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <Rule />
      <View style={styles.section}>
        <Txt kind="section" heading>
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
        <Button look="outlined" label="Open the setup" onPress={() => openPage('/setup')} />
      </>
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

/** The way to the days that don't count, when there are any. */
function LeftOut({ odd }: { odd: LoggedDay[] }) {
  if (odd.length === 0) return null;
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

const styles = StyleSheet.create({
  section: { gap: 10, paddingVertical: 20 },
  stands: { paddingTop: 20 },
});

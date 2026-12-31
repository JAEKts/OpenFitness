import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { type Range, RangeTabs, readFood, spanFor } from '@/components/chart-range';
import { foodSteps, Timeline, timelineRow } from '@/components/charts';
import { Button, Header, IconButton, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { getBurn } from '@/db/burn';
import { hasPossibleKeyLifts } from '@/db/exercises';
import { getGoalWithStart } from '@/db/goals';
import { loggedDays } from '@/db/logged-days';
import { latestMeasurements } from '@/db/measurements';
import { getPhotos } from '@/db/photos';
import { getUnits, getWeightUnit } from '@/db/profile';
import { firstDay, keyLiftBests, trainingDays, weighIns } from '@/db/progress';
import { reportToShow, spanOf, trainingIn } from '@/db/report';
import { targetHistory } from '@/db/targets';
import { checkDays } from '@/lib/burn';
import { addDays, dayInText, today } from '@/lib/dates';
import { lengthUnit, showMeasure } from '@/lib/measures';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { chartNames, type ProgressChart, progressCharts } from '@/lib/parts';
import { periodName } from '@/lib/report-text';
import { startOf } from '@/lib/scale';
import { standsOut } from '@/lib/stands-out';
import { strengthLine } from '@/lib/strength';
import { smooth, weeklyChange } from '@/lib/trend';
import { useListQuery } from '@/state/database';
import { useFirstWeekday, useSettings } from '@/state/settings';

/** The page that says more about each chart. */
const pageOf: Record<ProgressChart, 'strength' | 'training' | 'food' | 'weight' | 'burn'> = {
  strength: 'strength',
  workouts: 'training',
  lifted: 'training',
  calories: 'food',
  protein: 'food',
  carbs: 'food',
  fat: 'food',
  weight: 'weight',
  burn: 'burn',
};

/** What it takes for a chart to show up. */
const waiting: Record<ProgressChart, string> = {
  strength: 'Starts once you pick your key lifts',
  workouts: 'Starts with your first workout',
  lifted: 'Starts with your first workout',
  calories: 'Starts with your first food',
  protein: 'Starts with your first food',
  carbs: 'Starts with your first food',
  fat: 'Starts with your first food',
  weight: 'Starts with your first weigh-in',
  burn: 'Worked out from your food and your weigh-ins',
};

/** Strength, food, body weight and burn over the same dates. Every title opens a page with more about it. */
export default function Progress() {
  const [range, setRange] = useState<Range>('quarter');
  const to = today();
  const weekStart = useFirstWeekday();
  const settings = useSettings();
  const data = useListQuery(
    ({ db, photos }) => {
      const span = spanFor(db, range, to, weekStart);
      const units = getUnits(db);
      const period = reportToShow(db, to);
      const weights = weighIns(db).filter(({ day }) => day <= to);
      const logged = loggedDays(db, to);
      const lately = { ...span, from: addDays(to, -checkDays) };
      return {
        isEmpty: firstDay(db) === null,
        span,
        unit: getWeightUnit(db),
        eaten: readFood(db, span, logged),
        lately: readFood(db, lately, logged).food.filter(({ day, counts }) => counts && day >= lately.from),
        protein: targetHistory(db).at(-1)?.protein ?? 0,
        weights,
        trend: smooth(weights),
        burn: getBurn(db, to, logged),
        goal: getGoalWithStart(db),
        lifts: keyLiftBests(db),
        hasLifts: hasPossibleKeyLifts(db),
        training: trainingDays(db, startOf(span.from, 'month', 0), to),
        report: { period, workouts: trainingIn(db, spanOf(period)).workouts, isRunning: spanOf(period).to >= to },
        measured: latestMeasurements(db),
        photos: getPhotos(photos),
        length: lengthUnit(units.weight, units.height),
      };
    },
    [range, to, weekStart],
  );
  const { span, unit, eaten, trend, burn, report } = data;
  const strength = strengthLine(data.lifts, (day) => startOf(day, 'week', weekStart));

  const recent = data.weights.filter(({ day }) => day > addDays(to, -checkDays));
  const weekly = weeklyChange(recent);
  const latest = strength.at(-1);
  const before = latest && strength.filter(({ day }) => day <= addDays(latest.day, -checkDays)).at(-1);
  const lastDays = data.lately.slice(-7);
  const line = standsOut({
    pace: weekly === null ? null : (weekly / trend.at(-1)!.value) * 100,
    goal: data.goal?.rate ?? null,
    lowProtein:
      data.protein > 0
        ? { days: lastDays.filter(({ protein }) => protein < data.protein * 0.95).length, of: lastDays.length }
        : null,
    strength:
      latest && before && latest.day >= addDays(to, -checkDays) ? (latest.value / before.value) * 100 - 100 : null,
  });

  const open = (chart: ProgressChart) => () =>
    openPage({ pathname: '/chart/[of]', params: { of: pageOf[chart], range } });
  const charts = progressCharts.shown(settings.progressCharts);
  const rows = charts.flatMap((chart) => {
    const row = timelineRow(chart, {
      span,
      strength,
      steps: foodSteps(eaten.food, span).filter(({ start }) => start >= startOf(span.from, span.step, weekStart)),
      targets: eaten.targets,
      trend,
      estimates: burn.estimates,
      training: data.training,
      unit,
      carbsName: eaten.carbsName,
    });
    return row ? { ...row, chart, open: open(chart) } : [];
  });
  // One line for the charts that open the same page, such as protein and calories.
  const missing = charts.filter(
    (chart, i) =>
      !rows.some((row) => pageOf[row.chart] === pageOf[chart]) &&
      charts.findIndex((other) => pageOf[other] === pageOf[chart]) === i,
  );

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
          <RangeTabs value={range} onChange={setRange} />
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
          {burn.check.ready && <LinkRow label="Your four-week check is ready" onPress={() => openPage('/check-in')} />}
          <View style={styles.section}>
            {rows.length > 0 && <Timeline span={span} rows={rows} />}
            {charts.length === 0 && <Txt quiet>Every chart is turned off. The button at the top brings them back.</Txt>}
          </View>
          <Rows>
            {missing.map((chart) => (
              <LinkRow
                key={chart}
                label={chart === 'strength' && data.hasLifts ? 'Pick your key lifts' : chartNames[chart]}
                detail={chart === 'strength' && data.hasLifts ? 'To see how much stronger you get' : waiting[chart]}
                onPress={chart === 'strength' ? () => openPage('/key-lifts') : open(chart)}
              />
            ))}
            <LinkRow
              label={`Your ${periodName(report.period)}`}
              detail={
                report.workouts === 0
                  ? 'Workouts, records, food and weight'
                  : `${showNumber(report.workouts)} ${report.workouts === 1 ? 'workout' : 'workouts'}${report.isRunning ? ' so far' : ''}, and your records`
              }
              onPress={() => openPage({ pathname: '/report', params: { period: report.period } })}
            />
            <LinkRow
              label="Measurements"
              detail={
                data.measured
                  .slice(0, 2)
                  .map((one) => `${one.name} ${showMeasure(one, data.length)}`)
                  .join(', ') || 'Waist, body fat, blood pressure and more'
              }
              onPress={() => openPage('/measurements')}
            />
            <LinkRow
              label="Photos"
              detail={
                data.photos.length === 0
                  ? 'Take one now and then, and put them side by side'
                  : `${data.photos.length === 1 ? 'One' : data.photos.length}, the last from ${dayInText(data.photos[0]!.day)}`
              }
              onPress={() => openPage('/photos')}
            />
          </Rows>
        </>
      )}
    </Page>
  );
}

/** Rows with a line above each of them. */
function Rows({ children }: { children: ReactNode[] }) {
  return children.flat().map((row, i) => (
    <View key={i}>
      <Rule />
      {row}
    </View>
  ));
}

const styles = StyleSheet.create({
  section: { gap: 10, paddingVertical: 16 },
  stands: { paddingTop: 20 },
});

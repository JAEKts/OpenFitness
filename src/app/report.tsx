import { useLocalSearchParams } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { BodyMap } from '@/components/body-map';
import { MuscleList } from '@/components/charts';
import { Big, Button, Header, IconButton, Page, Rule, Segments, Txt } from '@/components/ui';
import { getUnits } from '@/db/profile';
import { getReport, isYear, type Period, type Report, spanOf, stepPeriod, thisMonth } from '@/db/report';
import { dayNumber, monthLabel, today } from '@/lib/dates';
import { shareText } from '@/lib/files';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { changeText, comparedText, hoursText, periodName, reportText } from '@/lib/report-text';
import { showSet } from '@/lib/set-summary';
import { showWeight, type Units } from '@/lib/units';
import { useQuery } from '@/state/database';
import { gutter, useTheme } from '@/theme';

/** What a month or a year came to: workouts, records, muscles, food and body weight. */
export default function ReportPage() {
  const params = useLocalSearchParams<{ period?: Period }>();
  const now = today();
  const [period, setPeriod] = useState<Period>(params.period ?? thisMonth(now));
  const { report, units } = useQuery(
    ({ db }) => ({ report: getReport(db, period, now), units: getUnits(db) }),
    [period, now],
  );
  const next = stepPeriod(period, 1);
  const isRunning = spanOf(period).to >= now;
  const { training, food, weight } = report;
  const isEmpty = training.workouts === 0 && food === null && weight === null;

  return (
    <Page
      header={
        <>
          <Header back title={periodName(period)}>
            <IconButton label="Earlier" icon="chevron-back" onPress={() => setPeriod(stepPeriod(period, -1))} />
            {!isRunning && <IconButton label="Later" icon="chevron-forward" onPress={() => setPeriod(next)} />}
          </Header>
          <Segments
            options={[
              { value: 'month', label: 'Month' },
              { value: 'year', label: 'Year' },
            ]}
            value={isYear(period) ? 'year' : 'month'}
            onChange={(length) =>
              setPeriod(
                length === 'year'
                  ? (period.slice(0, 4) as Period)
                  : isYear(period) && period !== now.slice(0, 4)
                    ? `${period}-12`
                    : thisMonth(now),
              )
            }
          />
        </>
      }>
      {isEmpty ? (
        <Txt quiet style={styles.empty}>
          Nothing logged in {periodName(period)}.
        </Txt>
      ) : (
        <>
          {training.workouts > 0 && <Workouts report={report} units={units} period={period} isRunning={isRunning} />}
          {report.records.length > 0 && <Records report={report} units={units} />}
          {report.muscles.length > 0 && <Muscles report={report} period={period} />}
          {food && (
            <Section title="Food">
              <Fact
                label="A day, on average"
                value={`${showNumber(food.kcal)} kcal`}
                more={food.target && `Your target was ${showNumber(food.target.kcal)}`}
              />
              <Fact
                label="Protein"
                value={`${showNumber(food.protein)} g`}
                more={food.target && `Your target was ${showNumber(food.target.protein)} g`}
              />
              <Txt kind="small" quiet>
                From {food.days === 1 ? 'one day' : `${food.days} days`} of food.
              </Txt>
            </Section>
          )}
          {weight && (
            <Section title="Body weight">
              <Fact
                label="Change"
                value={changeText(weight, units.weight)}
                more={`From ${showWeight(weight.from, 'kg', units.weight)} to ${showWeight(weight.to, 'kg', units.weight)}, without the daily swings`}
              />
            </Section>
          )}
          <View style={styles.share}>
            <Button
              look="outlined"
              icon="share-social-outline"
              label="Share as text"
              onPress={() => shareText(reportText(periodName(period), report, units))}
            />
          </View>
        </>
      )}
    </Page>
  );
}

type PartProps = { report: Report; units: Units; period: Period; isRunning: boolean };

function Workouts({ report, units, period, isRunning }: PartProps) {
  const { training, before, months } = report;
  const when = periodName(stepPeriod(period, -1)) + (isRunning ? ' by this day' : '');
  return (
    <Section title="Workouts">
      <View accessible>
        <Big size={48}>{showNumber(training.workouts)}</Big>
        {before && <Txt quiet>{comparedText(training.workouts, before.workouts, when)}</Txt>}
      </View>
      {months.length > 0 && <Months months={months} />}
      <Fact label="Weight lifted" value={showWeight(training.volumeKg, 'kg', units.weight, 0)} />
      <Fact label="Sets" value={showNumber(training.sets)} />
      <Fact label="Time" value={hoursText(training.minutes)} />
    </Section>
  );
}

/** A bar for the workouts of each month. */
function Months({ months }: { months: Report['months'] }) {
  const theme = useTheme();
  const most = Math.max(...months.map(({ workouts }) => workouts), 1);
  return (
    <View style={styles.months}>
      {months.map(({ month, workouts }) => (
        <View
          key={month}
          accessible
          accessibilityLabel={`${monthLabel(month)}, ${workouts} workouts`}
          style={styles.month}>
          <Txt kind="small" quiet maxFontSizeMultiplier={1.1}>
            {workouts || ''}
          </Txt>
          <View style={[styles.bar, { height: (workouts / most) * 72, backgroundColor: theme.green }]} />
          <Txt kind="small" quiet maxFontSizeMultiplier={1.1}>
            {monthLabel(month).charAt(0)}
          </Txt>
        </View>
      ))}
    </View>
  );
}

const firstShown = 6;

function Records({ report: { records }, units }: Pick<PartProps, 'report' | 'units'>) {
  const [showAll, setShowAll] = useState(false);
  return (
    <Section title={records.length === 1 ? 'One record' : `${records.length} records`}>
      {records.slice(0, showAll ? undefined : firstShown).map(({ exerciseId, name, tracking, set }) => (
        <Pressable
          key={exerciseId}
          accessibilityRole="button"
          onPress={() => openPage({ pathname: '/exercise/[id]', params: { id: exerciseId } })}
          style={({ pressed }) => [styles.line, styles.record, pressed && styles.pressed]}>
          <Txt style={styles.grow}>{name}</Txt>
          <Big size={17}>{showSet(tracking, set, units)}</Big>
        </Pressable>
      ))}
      {!showAll && records.length > firstShown && (
        <Button look="plain" label={`Show all ${records.length}`} onPress={() => setShowAll(true)} />
      )}
    </Section>
  );
}

function Muscles({ report: { muscles }, period }: Pick<PartProps, 'report' | 'period'>) {
  const { width } = useWindowDimensions();
  const { from, to } = spanOf(period);
  const end = to < today() ? to : today();
  return (
    <Section title="Muscles">
      <BodyMap muscles={muscles} width={width - 2 * gutter} />
      <MuscleList muscles={muscles} weeks={Math.max(1, (dayNumber(end) - dayNumber(from) + 1) / 7)} />
    </Section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <View style={styles.section}>
        <Txt kind="section" heading>
          {title}
        </Txt>
        {children}
      </View>
      <Rule />
    </>
  );
}

function Fact({ label, value, more }: { label: string; value: string; more?: string | null }) {
  return (
    <View accessible>
      <View style={styles.line}>
        <Txt style={styles.grow}>{label}</Txt>
        <Big size={20}>{value}</Big>
      </View>
      {more && (
        <Txt kind="small" quiet>
          {more}
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { paddingTop: 16 },
  section: { gap: 10, paddingVertical: 18 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  record: { minHeight: 48 },
  grow: { flex: 1 },
  months: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, paddingVertical: 6 },
  month: { flex: 1, alignItems: 'center', gap: 3 },
  bar: { alignSelf: 'stretch', borderRadius: 3 },
  share: { paddingVertical: 20 },
  pressed: { opacity: 0.6 },
});

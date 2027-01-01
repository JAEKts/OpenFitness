import { useMemo, useState } from 'react';
import { SectionList, StyleSheet, View } from 'react-native';

import { Card, TapCard } from '@/components/card';
import { Month } from '@/components/month';
import { useTopOfList } from '@/components/search-box';
import { Art, Empty } from '@/components/art';
import { Big, big, Button, Txt } from '@/components/ui';
import { pastWorkouts, records } from '@/db/history';
import { getUnits } from '@/db/profile';
import { getExercises } from '@/db/sets';
import type { WorkoutSummary } from '@/db/workouts';
import { type Day, dayLabel, duration, type Month as MonthOf, monthLabel, today, toMonth } from '@/lib/dates';
import { isRow } from '@/lib/is-row';
import { openPage } from '@/lib/open-page';
import { bestSet, showSet } from '@/lib/set-summary';
import { unbroken } from '@/lib/text';
import { showWeight, type Units } from '@/lib/units';
import { useListQuery } from '@/state/database';
import { between, gutter } from '@/theme';

type Section = { month: MonthOf; count: number; data: WorkoutSummary[] };

/** Every finished workout by month, or with the calendar open, the ones in the month it shows. */
export function History({ calendar }: { calendar: boolean }) {
  const { workouts, beaten, units } = useListQuery(
    ({ db }) => ({ workouts: pastWorkouts(db), beaten: records(db), units: getUnits(db) }),
    [],
  );
  const [month, setMonth] = useState<MonthOf>(() => toMonth(workouts[0]?.day ?? today()));
  const [day, setDay] = useState<Day | null>(null);
  const list = useTopOfList(String(calendar));

  const sections = useMemo(() => {
    const all: Section[] = [];
    for (const workout of workouts) {
      const its = toMonth(workout.day);
      if (all.at(-1)?.month !== its) all.push({ month: its, count: 0, data: [] });
      all.at(-1)!.data.push(workout);
      all.at(-1)!.count++;
    }
    return all;
  }, [workouts]);
  const done = useMemo(() => new Set(workouts.map((workout) => workout.day)), [workouts]);

  if (workouts.length === 0) {
    return (
      <View style={styles.empty}>
        <Empty
          art="kettlebell"
          title="No workouts yet"
          text="Finished ones are listed here, with every set. You can also bring yours over from another app.">
          <Button look="tonal" label="Import from Strong or Hevy" onPress={() => openPage('/import-workouts')} />
        </Empty>
      </View>
    );
  }

  const shown = calendar
    ? sections
        .filter((section) => section.month === month)
        .map((section) => (day ? { ...section, data: section.data.filter((workout) => workout.day === day) } : section))
    : sections;

  return (
    <SectionList
      ref={list}
      sections={shown}
      keyExtractor={(workout) => workout.id}
      initialNumToRender={6}
      contentContainerStyle={styles.list}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        calendar ? (
          <Card>
            <Month
              month={month}
              onChangeMonth={(next) => {
                setMonth(next);
                setDay(null);
              }}
              done={done}
              doneMeans="workout"
              chosen={day}
              onChoose={setDay}
            />
          </Card>
        ) : undefined
      }
      ListEmptyComponent={
        <Txt quiet style={styles.none}>
          No workouts in {monthLabel(month)}.
        </Txt>
      }
      renderSectionHeader={({ section }) => (
        <View style={styles.month}>
          {/* The calendar already names its month. */}
          {calendar ? (
            <View style={styles.grow} />
          ) : (
            <Big size={big.line} accessibilityRole="header" style={styles.grow}>
              {monthLabel(section.month)}
            </Big>
          )}
          <Txt kind="small" quiet>
            {section.count === 1 ? '1 workout' : `${section.count} workouts`}
          </Txt>
        </View>
      )}
      renderItem={({ item }) =>
        isRow(item) ? <PastWorkout workout={item} beaten={beaten.get(item.id)} units={units} /> : null
      }
    />
  );
}

/** "43 min, 6,370 lb lifted, 3 records" */
export function workoutTotals(workout: WorkoutSummary, beaten: number, units: Units): string {
  return [
    duration(workout.startedAt, workout.finishedAt ?? workout.startedAt),
    workout.volumeKg > 0 && `${showWeight(workout.volumeKg, 'kg', units.weight, 0)} lifted`,
    beaten > 0 && (beaten === 1 ? '1 record' : `${beaten} records`),
  ]
    .flatMap((part) => (part ? unbroken(part) : []))
    .join(', ');
}

type Props = { workout: WorkoutSummary; beaten: Set<string> | undefined; units: Units };

function PastWorkout({ workout, beaten, units }: Props) {
  const exercises = useListQuery(({ db }) => getExercises(db, 'workout', workout.id), [workout.id]);
  return (
    <View style={styles.room}>
      <TapCard
        onPress={() => openPage({ pathname: '/workout/[id]', params: { id: workout.id } })}
        style={styles.workout}>
        <View style={styles.line}>
          <Txt kind="strong" style={styles.grow}>
            {workout.name}
          </Txt>
          <Txt kind="small" quiet>
            {dayLabel(workout.day)}
          </Txt>
        </View>
        <Txt kind="small" quiet style={styles.totals}>
          {workoutTotals(workout, beaten?.size ?? 0, units)}
        </Txt>
        {exercises.map(({ id, exerciseId, name, tracking, sets }) => {
          const best =
            bestSet(
              tracking,
              sets.filter((set) => set.type !== 'warmup'),
            ) ?? sets[0];
          const record = beaten?.has(exerciseId) ?? false;
          return (
            <View key={id} style={styles.line}>
              <Txt kind="small" style={styles.grow}>
                {sets.length} × {name}
              </Txt>
              {record && <Art name="medal" size={18} label="Record" />}
              <Txt kind="small" style={[styles.best, record && styles.record]}>
                {best ? showSet(tracking, best, units) : '–'}
              </Txt>
            </View>
          );
        })}
      </TapCard>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { gap: between, padding: gutter },
  list: { paddingHorizontal: gutter, paddingTop: gutter, paddingBottom: 48 },
  none: { paddingTop: 16 },
  month: { flexDirection: 'row', alignItems: 'baseline', gap: 16, paddingTop: 12, paddingBottom: 12 },
  grow: { flex: 1 },
  room: { paddingBottom: between },
  workout: { gap: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  totals: { paddingBottom: 4 },
  best: { fontVariant: ['tabular-nums'], textAlign: 'right' },
  record: { fontWeight: '700' },
});

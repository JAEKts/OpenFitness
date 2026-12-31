import { useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, View } from 'react-native';

import { Month } from '@/components/month';
import { useTopOfList } from '@/components/search-box';
import { Big, Button, Icon, Rule, Txt } from '@/components/ui';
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
import { gutter, useTheme } from '@/theme';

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
        <Txt quiet>
          Finished workouts are listed here, with every set. You can also bring yours over from Strong or Hevy.
        </Txt>
        <Button look="outlined" label="Import from Strong or Hevy" onPress={() => openPage('/import-workouts')} />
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
            <Big size={20} accessibilityRole="header" style={styles.grow}>
              {monthLabel(section.month)}
            </Big>
          )}
          <Txt quiet>{section.count === 1 ? '1 workout' : `${section.count} workouts`}</Txt>
        </View>
      )}
      ItemSeparatorComponent={Rule}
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
  const theme = useTheme();
  const exercises = useListQuery(({ db }) => getExercises(db, 'workout', workout.id), [workout.id]);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => openPage({ pathname: '/workout/[id]', params: { id: workout.id } })}
      style={({ pressed }) => [styles.workout, pressed && styles.pressed]}>
      <View style={styles.line}>
        <Txt kind="section" style={styles.grow}>
          {workout.name}
        </Txt>
        <Txt quiet>{dayLabel(workout.day)}</Txt>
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
            {record && <Icon name="trophy" size={13} color={theme.ink} accessibilityLabel="Record" />}
            <Txt kind="small" style={[styles.best, record && styles.record]}>
              {best ? showSet(tracking, best, units) : '–'}
            </Txt>
          </View>
        );
      })}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  empty: { gap: 16, padding: gutter },
  list: { paddingHorizontal: gutter, paddingTop: 8, paddingBottom: 48 },
  none: { paddingTop: 16 },
  month: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingTop: 16, paddingBottom: 4 },
  grow: { flex: 1 },
  workout: { paddingVertical: 12, gap: 3 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  totals: { paddingBottom: 4 },
  best: { fontVariant: ['tabular-nums'], textAlign: 'right' },
  record: { fontWeight: '700' },
  pressed: { opacity: 0.6 },
});

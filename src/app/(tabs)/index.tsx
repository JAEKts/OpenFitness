import { Redirect } from 'expo-router';
import { Fragment, type ReactNode, useEffect, useState } from 'react';
import { BackHandler, StyleSheet } from 'react-native';

import { Rows } from '@/components/card';
import { Tap, wide } from '@/components/tap';
import { Goals } from '@/components/goals';
import { workoutTotals } from '@/components/history';
import { MealSection } from '@/components/meal-section';
import { PickDay } from '@/components/pick-day';
import { PickedBar } from '@/components/picked-bar';
import { PlannedWorkout } from '@/components/planned-workout';
import { SectionHead } from '@/components/section-head';
import { Sheet } from '@/components/sheet';
import { TodaysNutrients } from '@/components/todays-nutrients';
import { TodaysWater } from '@/components/todays-water';
import { Big, big, Button, Header, IconButton, LinkRow, Page, Txt } from '@/components/ui';
import { getWeighIn } from '@/db/body';
import { checkIsReady } from '@/db/burn';
import { addTotals, getEntries, lastDayWithFood } from '@/db/diary';
import { records } from '@/db/history';
import { getMeals } from '@/db/meals';
import { getNote } from '@/db/notes';
import { getNetCarbs, getUnits, needsSetup } from '@/db/profile';
import { getExercises } from '@/db/sets';
import { getDayTargets, setTrains } from '@/db/training-plan';
import { trainingWeek } from '@/db/training-week';
import { hasWorkouts, type WorkoutSummary, workoutsOn } from '@/db/workouts';
import { addDays, dayLabel, today } from '@/lib/dates';
import { buzz } from '@/lib/feedback';
import { openPage } from '@/lib/open-page';
import { foodsText } from '@/lib/portions';
import { type TodayPart, todayParts } from '@/lib/parts';
import { showWeight, type Units } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';
import { useFirstWeekday, useSettings } from '@/state/settings';

export default function Today() {
  const { day, isToday, setDay, openDay, opened } = useLogTarget();
  const save = useSave();
  const settings = useSettings();
  const weekStart = useFirstWeekday();
  const data = useQuery(
    ({ db }) => {
      const workouts = workoutsOn(db, day);
      const isBusy = workouts.some(({ finishedAt }) => finishedAt === null);
      const next = isToday && !isBusy ? trainingWeek(db, day, weekStart)?.(day).next : null;
      return {
        isNew: needsSetup(db),
        meals: getMeals(db, day),
        entries: getEntries(db, day),
        workouts: workouts.map((workout) => ({
          ...workout,
          beaten: records(db, workout.id).get(workout.id)?.size ?? 0,
        })),
        planned: next?.day === day ? { ...next.plan, exercises: getExercises(db, 'template', next.plan.id) } : null,
        weighIn: getWeighIn(db, day),
        note: getNote(db, day),
        units: getUnits(db),
        ...getDayTargets(db, day),
        net: getNetCarbs(db),
        checkReady: isToday && checkIsReady(db, day),
        hasMore: lastDayWithFood(db, day) !== null || hasWorkouts(db),
      };
    },
    [day, weekStart],
  );
  const { isNew, meals, entries, workouts, planned, weighIn, note, units, targets, trains, net } = data;
  const [isAsking, setAsking] = useState(false);
  const [isPicking, setPicking] = useState(false);
  /** The foods that are picked to copy, move or remove together. Null while nobody is picking. */
  const [chosen, setChosen] = useState<string[] | null>(null);
  // Only what's still there, on the day that's shown.
  const picked = chosen && entries.filter(({ id }) => chosen.includes(id)).map(({ id }) => id);
  const isChoosing = picked !== null;
  useEffect(() => {
    if (!isChoosing) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setChosen(null);
      return true;
    });
    return () => back.remove();
  }, [isChoosing]);
  function pick(ids: string[]) {
    if (chosen === null) buzz();
    setChosen(ids.length > 0 ? ids : null);
  }
  const totals = addTotals(entries, net);
  const isFirst = !data.hasMore && entries.length === 0 && weighIn === null && note === null;

  if (isNew) return <Redirect href="/setup" />;

  const parts: Record<TodayPart, ReactNode> = {
    nutrients: <TodaysNutrients day={day} />,
    water: <TodaysWater day={day} />,
    meals: meals.map((meal) => {
      const foods = entries.filter((entry) => entry.mealId === meal.id);
      return (
        foods.length > 0 && <MealSection key={meal.id} meal={meal} entries={foods} picked={picked} onPick={pick} />
      );
    }),
    // One that's still going on is in the bar at the bottom.
    workout: (
      <>
        {workouts.map(
          (workout) => workout.finishedAt !== null && <DoneWorkout key={workout.id} workout={workout} units={units} />,
        )}
        {planned && <PlannedWorkout plan={planned} units={units} />}
      </>
    ),
    weight: weighIn && (
      <Rows>
        <SectionHead
          title="Body weight"
          value={showWeight(weighIn.value, weighIn.unit, units.weight)}
          action="Change body weight"
          onPress={() => openPage('/weigh-in')}
        />
      </Rows>
    ),
    note: note !== null && (
      <Rows ruled={false}>
        <SectionHead title="Note" action="Change your note" onPress={() => openPage('/note')} />
        <Txt style={styles.note}>{note}</Txt>
      </Rows>
    ),
  };

  return (
    <Page
      key={opened} // starts at the top again
      footer={picked && <PickedBar picked={picked} onDone={() => setChosen(null)} />}
      header={
        picked ? (
          <Header title={foodsText(picked.length)}>
            <IconButton label="Stop picking" icon="close" onPress={() => setChosen(null)} />
          </Header>
        ) : (
          <Header title={dayLabel(day)} onTitle={() => setPicking(true)} titleHint="Picks another day">
            <IconButton label="Day before" icon="chevron-back" onPress={() => setDay(addDays(day, -1))} />
            {!isToday && (
              <IconButton label="Day after" icon="chevron-forward" onPress={() => setDay(addDays(day, 1))} />
            )}
            <IconButton label="Settings" icon="settings-outline" onPress={() => openPage('/settings')} />
          </Header>
        )
      }>
      {!isToday && <Button look="plain" label="Go to today" onPress={() => openDay(today())} />}
      <Goals day={day} totals={totals} targets={targets} net={net} />
      {targets === null ? (
        <Button
          look="plain"
          icon="calculator-outline"
          label="Work out your calories"
          onPress={() => openPage('/setup')}
        />
      ) : (
        trains !== null && (
          <Button
            look="plain"
            icon={trains ? 'barbell-outline' : 'cafe-outline'}
            label={trains ? 'Training day' : 'Rest day'}
            onPress={() => setAsking(true)}
          />
        )
      )}

      {data.checkReady && (
        <Rows>
          <LinkRow label="Your four-week check is ready" onPress={() => openPage('/check-in')} />
        </Rows>
      )}
      {todayParts.shown(settings.todayParts).map((part) => (
        <Fragment key={part}>{parts[part]}</Fragment>
      ))}
      {isFirst && <Txt quiet>Nothing here yet. The plus adds food, workouts, your weight and more.</Txt>}
      <PickDay
        open={isPicking}
        onClose={() => setPicking(false)}
        day={day}
        onChoose={(next) => {
          openDay(next);
          setPicking(false);
        }}
      />
      <Sheet
        open={isAsking}
        onClose={() => setAsking(false)}
        title={trains ? 'Training day' : 'Rest day'}
        text="You eat a little more on the days you train, and less on the others.">
        <Button
          label={trains ? 'Make it a rest day' : 'Make it a training day'}
          onPress={() => {
            save(({ db }) => setTrains(db, day, !trains));
            setAsking(false);
          }}
        />
        <Button
          look="tonal"
          label="Change your training days"
          onPress={() => {
            setAsking(false);
            openPage('/targets');
          }}
        />
      </Sheet>
    </Page>
  );
}

type DoneProps = { workout: WorkoutSummary & { beaten: number }; units: Units };

function DoneWorkout({ workout, units }: DoneProps) {
  return (
    <Rows>
      <Tap
        accessibilityRole="button"
        onPress={() => openPage({ pathname: '/workout/[id]', params: { id: workout.id } })}
        style={[wide, styles.workout]}>
        <Big size={big.line}>{workout.name}</Big>
        <Txt kind="small" quiet>
          {workoutTotals(workout, workout.beaten, units)}
        </Txt>
      </Tap>
    </Rows>
  );
}

const styles = StyleSheet.create({
  workout: { gap: 4, paddingVertical: 12 },
  note: { paddingBottom: 16 },
});

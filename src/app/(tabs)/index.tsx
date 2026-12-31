import { Redirect, router } from 'expo-router';
import { Fragment, type ReactNode, useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';

import { AddButton } from '@/components/add-button';
import { AddMenu } from '@/components/add-menu';
import { Goals } from '@/components/goals';
import { MacroRow } from '@/components/macro-row';
import { MealSection } from '@/components/meal-section';
import { PickDay } from '@/components/pick-day';
import { PickedBar } from '@/components/picked-bar';
import { SectionHead } from '@/components/section-head';
import { Sheet } from '@/components/sheet';
import { TodaysNutrients } from '@/components/todays-nutrients';
import { TodaysWater } from '@/components/todays-water';
import { Big, Button, Header, IconButton, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { getWeighIn } from '@/db/body';
import { checkIsReady } from '@/db/burn';
import { addTotals, getEntries, lastDayWithFood } from '@/db/diary';
import { getMeals } from '@/db/meals';
import { getNote } from '@/db/notes';
import { getNetCarbs, getUnits, needsSetup } from '@/db/profile';
import { getExercises, type LoggedExercise } from '@/db/sets';
import { getDayTargets, setTrains } from '@/db/training-plan';
import { type WorkoutSummary, workoutsOn } from '@/db/workouts';
import { addDays, type Day, dayInText, dayLabel, duration, today } from '@/lib/dates';
import { buzz } from '@/lib/feedback';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { foodsText } from '@/lib/portions';
import { summarise } from '@/lib/set-summary';
import { type TodayPart, todayParts } from '@/lib/parts';
import { showWeight, type Units } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';
import { useSettings } from '@/state/settings';

export default function Today() {
  const { day, isToday, setDay, openDay, opened } = useLogTarget();
  const save = useSave();
  const settings = useSettings();
  const { isNew, meals, entries, workouts, weighIn, note, units, targets, trains, net, checkReady, canCopy } = useQuery(
    ({ db }) => ({
      isNew: needsSetup(db),
      meals: getMeals(db, day),
      entries: getEntries(db, day),
      workouts: workoutsOn(db, day).map((workout) => ({ ...workout, done: getExercises(db, 'workout', workout.id) })),
      weighIn: getWeighIn(db, day),
      note: getNote(db, day),
      units: getUnits(db),
      ...getDayTargets(db, day),
      net: getNetCarbs(db),
      checkReady: isToday && checkIsReady(db, day),
      canCopy: lastDayWithFood(db, day) !== null,
    }),
    [day],
  );
  const [isAdding, setAdding] = useState(false);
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

  if (isNew) return <Redirect href="/setup" />;

  const parts: Record<TodayPart, ReactNode> = {
    nutrients: <TodaysNutrients day={day} />,
    water: <TodaysWater day={day} />,
    meals: (
      <>
        {meals.map((meal) => (
          <MealSection
            key={meal.id}
            meal={meal}
            entries={entries.filter((entry) => entry.mealId === meal.id)}
            picked={picked}
            onPick={pick}
          />
        ))}
        {entries.length === 0 && canCopy && (
          <>
            <LinkRow label="Copy from another day" onPress={() => openPage('/pick-foods')} />
            <Rule />
          </>
        )}
      </>
    ),
    workout: <WorkoutSection workouts={workouts} units={units} day={day} isToday={isToday} />,
    weight: (
      <>
        <View style={styles.section}>
          <SectionHead
            title="Body weight"
            value={weighIn && showWeight(weighIn.value, weighIn.unit, units.weight)}
            icon={weighIn ? 'create-outline' : 'add'}
            action={weighIn ? 'Change body weight' : 'Weigh in'}
            onPress={() => openPage('/weigh-in')}
          />
        </View>
        <Rule />
      </>
    ),
    note: note !== null && (
      <>
        <View style={styles.section}>
          <SectionHead title="Note" icon="create-outline" action="Change your note" onPress={() => openPage('/note')} />
          <Txt style={styles.note}>{note}</Txt>
        </View>
        <Rule />
      </>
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
      }
      float={!picked && <AddButton label={`Add to ${dayInText(day)}`} onPress={() => setAdding(true)} />}>
      {!isToday && <Button look="plain" label="Go to today" onPress={() => openDay(today())} />}
      {targets ? (
        <>
          <Goals totals={totals} targets={targets} net={net} />
          {trains !== null && (
            <Button
              look="plain"
              icon={trains ? 'barbell-outline' : 'cafe-outline'}
              label={trains ? 'Training day' : 'Rest day'}
              onPress={() => setAsking(true)}
            />
          )}
        </>
      ) : (
        <>
          <View style={styles.energy}>
            <Big size={52}>
              {showNumber(totals.kcal.amount)}
              {totals.kcal.atLeast && '+'}
            </Big>
            <Txt kind="section" quiet>
              kcal
            </Txt>
          </View>
          <MacroRow totals={totals} net={net} />
          <Button
            look="plain"
            icon="calculator-outline"
            label="Work out your calories"
            onPress={() => openPage('/setup')}
          />
        </>
      )}

      <View style={styles.sections}>
        {checkReady && (
          <>
            <LinkRow label="Your four-week check is ready" onPress={() => openPage('/check-in')} />
            <Rule />
          </>
        )}
        {todayParts.shown(settings.todayParts).map((part) => (
          <Fragment key={part}>{parts[part]}</Fragment>
        ))}
      </View>
      <AddMenu open={isAdding} onClose={() => setAdding(false)} />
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
          look="outlined"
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

type Props = {
  workouts: (WorkoutSummary & { done: LoggedExercise[] })[];
  units: Units;
  day: Day;
  isToday: boolean;
};

function WorkoutSection({ workouts, units, day, isToday }: Props) {
  const running = workouts.some((workout) => workout.finishedAt === null);
  return (
    <>
      <View style={styles.section}>
        {!running && (
          <SectionHead
            title="Workout"
            icon="add"
            action={isToday ? 'Start workout' : 'Log a workout'}
            onPress={() =>
              isToday
                ? router.navigate({ pathname: '/workouts', params: { view: 'start' } })
                : openPage({ pathname: '/past-workout', params: { day } })
            }
          />
        )}
        {workouts.map((workout) => (
          <Pressable
            key={workout.id}
            accessibilityRole="button"
            onPress={() => openPage({ pathname: '/workout/[id]', params: { id: workout.id } })}
            style={({ pressed }) => [styles.workout, pressed && styles.pressed]}>
            <View style={styles.line}>
              <Txt kind="section" style={styles.grow}>
                {workout.name}
              </Txt>
              <Txt quiet>
                {workout.finishedAt === null ? 'In progress' : duration(workout.startedAt, workout.finishedAt)}
              </Txt>
            </View>
            {workout.done.map((exercise) => (
              <View key={exercise.id}>
                <Txt>{exercise.name}</Txt>
                <Txt kind="small" quiet>
                  {summarise(exercise, units)}
                </Txt>
              </View>
            ))}
          </Pressable>
        ))}
      </View>
      <Rule />
    </>
  );
}

const styles = StyleSheet.create({
  energy: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: 8,
    marginTop: 4,
    marginBottom: 10,
  },
  sections: { marginTop: 10 },
  section: { paddingVertical: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  workout: { gap: 8, paddingVertical: 10 },
  note: { paddingBottom: 10 },
  pressed: { opacity: 0.6 },
});

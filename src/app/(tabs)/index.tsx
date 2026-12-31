import { Redirect, router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AddButton } from '@/components/add-button';
import { AddMenu } from '@/components/add-menu';
import { Goals } from '@/components/goals';
import { MacroRow } from '@/components/macro-row';
import { PickDay } from '@/components/pick-day';
import { Sheet } from '@/components/sheet';
import { TodaysNutrients } from '@/components/todays-nutrients';
import { Big, Button, Header, IconButton, type IconName, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { getWeighIn } from '@/db/body';
import { checkIsReady } from '@/db/burn';
import { addTotals, type Entry, getEntries } from '@/db/diary';
import { getMeals, later, type Meal, mealInText } from '@/db/meals';
import { getNote } from '@/db/notes';
import { getNetCarbs, getUnits, needsSetup } from '@/db/profile';
import { getExercises, type LoggedExercise } from '@/db/sets';
import { getDayTargets, setTrains } from '@/db/training-plan';
import { type WorkoutSummary, workoutsOn } from '@/db/workouts';
import { addDays, type Day, dayInText, dayLabel, duration, today } from '@/lib/dates';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { amountText } from '@/lib/portions';
import { summarise } from '@/lib/set-summary';
import { showWeight, type Units } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';
import { useTheme } from '@/theme';

export default function Today() {
  const { day, isToday, setDay, openDay, opened } = useLogTarget();
  const save = useSave();
  const { isNew, meals, entries, workouts, weighIn, note, units, targets, trains, net, checkReady } = useQuery(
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
    }),
    [day],
  );
  const [isAdding, setAdding] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const [isPicking, setPicking] = useState(false);
  const totals = addTotals(entries, net);

  if (isNew) return <Redirect href="/setup" />;
  return (
    <Page
      key={opened} // starts at the top again
      header={
        <Header title={dayLabel(day)} onTitle={() => setPicking(true)} titleHint="Picks another day">
          <IconButton label="Day before" icon="chevron-back" onPress={() => setDay(addDays(day, -1))} />
          {!isToday && <IconButton label="Day after" icon="chevron-forward" onPress={() => setDay(addDays(day, 1))} />}
          <IconButton label="Settings" icon="settings-outline" onPress={() => openPage('/settings')} />
        </Header>
      }
      float={<AddButton label={`Add to ${dayInText(day)}`} onPress={() => setAdding(true)} />}>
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
        <TodaysNutrients day={day} />
        {checkReady && (
          <>
            <LinkRow label="Your four-week check is ready" onPress={() => openPage('/check-in')} />
            <Rule />
          </>
        )}
        {meals.map((meal) => (
          <MealSection key={meal.id} meal={meal} entries={entries.filter((entry) => entry.mealId === meal.id)} />
        ))}
        <WorkoutSection workouts={workouts} units={units} day={day} isToday={isToday} />
        <View style={styles.section}>
          <SectionHead
            title="Body weight"
            value={weighIn && showWeight(weighIn.value, weighIn.unit, units.weight)}
            icon={weighIn ? 'create-outline' : 'add'}
            action={weighIn ? 'Change body weight' : 'Weigh in'}
            onPress={() => openPage('/weigh-in')}
          />
        </View>
        {note !== null && (
          <>
            <Rule />
            <View style={styles.section}>
              <SectionHead
                title="Note"
                icon="create-outline"
                action="Change your note"
                onPress={() => openPage('/note')}
              />
              <Txt style={styles.note}>{note}</Txt>
            </View>
          </>
        )}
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

type HeadProps = {
  title: string;
  value?: string | null;
  /** The value with its unit, for screen readers. */
  spoken?: string;
  icon: IconName;
  action: string;
  onPress: () => void;
};

/** A section's first line. The whole line is the button, so it's easy to hit. */
function SectionHead({ title, value, spoken, icon, action, onPress }: HeadProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${title}, ${spoken ?? value}. ${action}` : action}
      onPress={onPress}
      style={({ pressed }) => [styles.line, styles.head, pressed && styles.pressed]}>
      <Txt kind="section" style={styles.grow}>
        {title}
      </Txt>
      {value && <Big size={18}>{value}</Big>}
      <View style={styles.action}>
        <Ionicons name={icon} size={24} color={theme.ink} />
      </View>
    </Pressable>
  );
}

function MealSection({ meal, entries }: { meal: Meal; entries: Entry[] }) {
  const { setMealId } = useLogTarget();
  const { kcal } = addTotals(entries);
  const isLater = meal.id === later.id;
  const total = showNumber(kcal.amount) + (kcal.atLeast ? '+' : '');
  return (
    <>
      <View style={styles.section}>
        <SectionHead
          title={meal.name}
          value={entries.length > 0 ? total : null}
          spoken={`${total} calories`}
          icon="add"
          action={`Add food to ${isLater ? 'sort later' : mealInText(meal.name)}`}
          onPress={() => {
            setMealId(meal.id);
            openPage('/add-food');
          }}
        />
        {entries.map((entry) => {
          const { id, name, brand, portion, quantity, amount, unit, kcal } = entry;
          const detail = [brand, amountText(portion, quantity, amount, unit)].filter(Boolean).join(', ');
          const calories = kcal === null ? 'calories unknown' : `${showNumber(kcal)} calories`;
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={`${name}, ${detail}, ${calories}`}
              onPress={() => openPage({ pathname: '/amount', params: { entry: id } })}
              style={({ pressed }) => [styles.line, styles.entry, pressed && styles.pressed]}>
              <View style={styles.grow}>
                <Txt>{name}</Txt>
                <Txt kind="small" quiet>
                  {detail}
                </Txt>
              </View>
              <Txt style={styles.number}>{kcal === null ? '–' : showNumber(kcal)}</Txt>
              <View style={styles.action} />
            </Pressable>
          );
        })}
        {isLater && <Button look="outlined" label="Sort into meals" onPress={() => openPage('/sort-food')} />}
      </View>
      <Rule />
    </>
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
  head: { minHeight: 48 },
  grow: { flex: 1 },
  entry: { minHeight: 48, paddingVertical: 6 },
  number: { fontVariant: ['tabular-nums'] },
  // Empty on food lines, so every number on the page lines up in one column.
  action: { width: 28, alignItems: 'flex-end' },
  workout: { gap: 8, paddingVertical: 10 },
  note: { paddingBottom: 10 },
  pressed: { opacity: 0.6 },
});

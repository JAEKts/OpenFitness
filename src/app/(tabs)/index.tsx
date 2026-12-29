import { Redirect, router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Goals } from '@/components/goals';
import { LoadedBar } from '@/components/loaded-bar';
import { Sheet } from '@/components/sheet';
import { Big, Button, CheckRow, Header, IconButton, type IconName, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { getWeighIn } from '@/db/body';
import { checkIsReady } from '@/db/burn';
import { addTotals, type Entry, getEntries, isFullyLogged, setFullyLogged } from '@/db/diary';
import { getMeals, type Meal, mealInText } from '@/db/meals';
import { getNetCarbs, getWeightUnit, needsSetup } from '@/db/profile';
import { getExercises, type LoggedExercise } from '@/db/sets';
import { getDayTargets, setTrains } from '@/db/training-plan';
import { type WorkoutSummary, workoutsOn } from '@/db/workouts';
import { addDays, dayLabel, duration, today } from '@/lib/dates';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { amountText } from '@/lib/portions';
import { summarise } from '@/lib/set-summary';
import { showWeight, type WeightUnit } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';
import { useTheme } from '@/theme';

export default function Today() {
  const { day, isToday, setDay } = useLogTarget();
  const save = useSave();
  const { isNew, meals, entries, fullyLogged, workouts, weighIn, unit, targets, trains, net, checkReady } = useQuery(
    ({ db }) => ({
      isNew: needsSetup(db),
      meals: getMeals(db, day),
      entries: getEntries(db, day),
      fullyLogged: isFullyLogged(db, day),
      workouts: workoutsOn(db, day).map((workout) => ({ ...workout, done: getExercises(db, 'workout', workout.id) })),
      weighIn: getWeighIn(db, day),
      unit: getWeightUnit(db),
      ...getDayTargets(db, day),
      net: getNetCarbs(db),
      checkReady: isToday && checkIsReady(db, day),
    }),
    [day],
  );
  const [isAsking, setAsking] = useState(false);
  const totals = addTotals(entries, net);
  const carbsName = net ? 'net carbs' : 'carbs';

  if (isNew) return <Redirect href="/setup" />;
  return (
    <Page
      header={
        <Header title={dayLabel(day)}>
          <IconButton label="Day before" icon="chevron-back" onPress={() => setDay(addDays(day, -1))} />
          {!isToday && <IconButton label="Day after" icon="chevron-forward" onPress={() => setDay(addDays(day, 1))} />}
          <IconButton label="Settings" icon="settings-outline" onPress={() => openPage('/settings')} />
        </Header>
      }>
      {!isToday && <Button look="plain" label="Go to today" onPress={() => setDay(today())} />}
      {targets ? (
        <>
          <Goals totals={totals} targets={targets} carbsName={carbsName} />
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
          <LoadedBar totals={totals} carbsName={carbsName} />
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
        {meals.map((meal) => (
          <MealSection key={meal.id} meal={meal} entries={entries.filter((entry) => entry.mealId === meal.id)} />
        ))}
        {entries.length > 0 && (
          <>
            <View style={styles.section}>
              <CheckRow
                label="Food fully logged"
                detail="Tick it once everything you ate is in. Your real burn is worked out from these days."
                checked={fullyLogged}
                onChange={(done) => save(({ db }) => setFullyLogged(db, day, done))}
              />
            </View>
            <Rule />
          </>
        )}
        <WorkoutSection workouts={workouts} unit={unit} canStart={isToday} />
        <View style={styles.section}>
          <SectionHead
            title="Body weight"
            value={weighIn && showWeight(weighIn.value, weighIn.unit, unit)}
            icon={weighIn ? 'create-outline' : 'add'}
            action={weighIn ? 'Change body weight' : 'Weigh in'}
            onPress={() => openPage('/weigh-in')}
          />
        </View>
      </View>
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

type HeadProps = { title: string; value?: string | null; icon: IconName; action: string; onPress: () => void };

/** A section's first line. The whole line is the button, so it's easy to hit. */
function SectionHead({ title, value, icon, action, onPress }: HeadProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${title}, ${value}. ${action}` : action}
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
  return (
    <>
      <View style={styles.section}>
        <SectionHead
          title={meal.name}
          value={entries.length > 0 ? showNumber(kcal.amount) + (kcal.atLeast ? '+' : '') : null}
          icon="add"
          action={`Add food to ${mealInText(meal.name)}`}
          onPress={() => {
            setMealId(meal.id);
            router.navigate('/food');
          }}
        />
        {entries.map((entry) => (
          <Pressable
            key={entry.id}
            accessibilityRole="button"
            onPress={() => openPage({ pathname: '/amount', params: { entry: entry.id } })}
            style={({ pressed }) => [styles.line, styles.entry, pressed && styles.pressed]}>
            <View style={styles.grow}>
              <Txt>{entry.name}</Txt>
              <Txt kind="small" quiet>
                {[entry.brand, amountText(entry.portion, entry.quantity, entry.amount, entry.unit)]
                  .filter(Boolean)
                  .join(', ')}
              </Txt>
            </View>
            <Txt style={styles.number}>{entry.kcal === null ? '–' : showNumber(entry.kcal)}</Txt>
            <View style={styles.action} />
          </Pressable>
        ))}
      </View>
      <Rule />
    </>
  );
}

type Props = { workouts: (WorkoutSummary & { done: LoggedExercise[] })[]; unit: WeightUnit; canStart: boolean };

function WorkoutSection({ workouts, unit, canStart }: Props) {
  const running = workouts.some((workout) => workout.finishedAt === null);
  if (workouts.length === 0 && !canStart) return null;
  return (
    <>
      <View style={styles.section}>
        {canStart && !running && (
          <SectionHead
            title="Workout"
            icon="add"
            action="Start workout"
            onPress={() => router.navigate({ pathname: '/workouts', params: { view: 'start' } })}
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
                  {summarise(exercise, unit)}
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
  energy: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 4, marginBottom: 10 },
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
  pressed: { opacity: 0.6 },
});

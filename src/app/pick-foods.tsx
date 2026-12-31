import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActionBar } from '@/components/action-bar';
import { PickDay } from '@/components/pick-day';
import { Button, CheckRow, Choice, Header, IconButton, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { copyEntries, getEntries, lastDayWithFood, removeEntry } from '@/db/diary';
import { getMeals, later } from '@/db/meals';
import { getRecipe, logApart } from '@/db/recipes';
import { type Day, dayInText, dayLabel } from '@/lib/dates';
import { buzz } from '@/lib/feedback';
import { goBack } from '@/lib/go-back';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { amountText, foodsText } from '@/lib/portions';
import { useQuery, useSave } from '@/state/database';
import { useWhere } from '@/state/log-food';
import { useLogTarget } from '@/state/log-target';
import { say } from '@/state/toast';

/** A recipe whose foods are logged one by one. Without one, it's about the foods of another day. */
type Params = { recipe?: string };

/** Several foods to log at once, all of them ticked to start with. */
export default function PickFoods() {
  const { recipe: recipeId } = useLocalSearchParams<Params>();
  const target = useLogTarget();
  const where = useWhere();
  const save = useSave();
  const [chosenDay, setChosenDay] = useState<Day | null>(null);
  const [isPicking, setPicking] = useState(false);
  /** The ones that were ticked off. Null until someone does, and then it's the ones in `doubled`. */
  const [tickedOff, setWithout] = useState<string[] | null>(null);
  const [mealId, setMealId] = useState(recipeId === undefined ? 'same' : target.mealId);

  const { from, meals, groups, name, doubled } = useQuery(
    ({ db }) => {
      const meals = getMeals(db);
      if (recipeId !== undefined) {
        const recipe = getRecipe(db, recipeId);
        const groups = [{ title: null, foods: recipe?.ingredients ?? [] }];
        return { from: null, meals, name: recipe?.name, groups, doubled: [] };
      }
      const from = chosenDay ?? lastDayWithFood(db, target.day);
      const entries = from === null ? [] : getEntries(db, from);
      const groups = from === null ? [] : getMeals(db, from);
      const there = getEntries(db, target.day).map(({ foodId }) => foodId);
      return {
        from,
        meals,
        name: undefined,
        groups: groups
          .map(({ id, name }) => ({ title: name, foods: entries.filter((entry) => entry.mealId === id) }))
          .filter(({ foods }) => foods.length > 0),
        // What repeats is on that day already.
        doubled: entries.filter(({ repeats, foodId }) => repeats === 1 && there.includes(foodId)).map(({ id }) => id),
      };
    },
    [recipeId, chosenDay, target.day],
  );
  const without = tickedOff ?? doubled;
  const all = groups.flatMap(({ foods }) => foods);
  const picked = all.filter(({ id }) => !without.includes(id));
  const kcal = picked.reduce((sum, food) => sum + (food.kcal ?? 0), 0);
  const meal = meals.find(({ id }) => id === mealId);
  const to = mealId === 'same' ? dayInText(target.day) : where(meal);

  function tick(ids: string[], on: boolean) {
    setWithout(on ? without.filter((id) => !ids.includes(id)) : [...new Set([...without, ...ids])]);
  }

  function confirm() {
    const ids = picked.map(({ id }) => id);
    const added = save(({ db, ref }) =>
      recipeId === undefined
        ? copyEntries(db, ref, ids, target.day, mealId === 'same' ? undefined : mealId)
        : logApart(db, ref, recipeId, target.day, mealId, ids),
    );
    buzz();
    say(`Added ${foodsText(added.length)} to ${to}`, () =>
      save(({ db }) => added.forEach((id) => removeEntry(db, id))),
    );
    target.countLogged();
    // Past the recipe and the list where you found it, as for any food you log.
    if (router.canDismiss()) router.dismissAll();
    else goBack();
  }

  return (
    <Page
      footer={
        <ActionBar>
          <Button
            label={picked.length === 0 ? 'Nothing picked' : `Add ${foodsText(picked.length)} to ${to}`}
            disabled={picked.length === 0}
            onPress={confirm}
          />
        </ActionBar>
      }
      header={
        <Header back title={name ?? 'Copy from a day'}>
          {recipeId !== undefined && (
            <IconButton
              label="Change what’s in it"
              icon="create-outline"
              onPress={() => openPage({ pathname: '/recipe/[id]', params: { id: recipeId } })}
            />
          )}
        </Header>
      }>
      {recipeId === undefined && (
        <>
          <LinkRow
            label="From which day"
            detail={from === null ? 'No day with food yet' : dayLabel(from)}
            onPress={() => setPicking(true)}
          />
          <Rule />
        </>
      )}
      {groups.map(({ title, foods }) => {
        const ids = foods.map(({ id }) => id);
        const none = ids.some((id) => without.includes(id));
        return (
          <View key={title ?? 'all'} style={styles.group}>
            {title !== null && (
              <View style={styles.head}>
                <Txt kind="section" heading style={styles.grow}>
                  {title}
                </Txt>
                {foods.length > 1 && (
                  <Button
                    look="plain"
                    label={none ? 'All of it' : 'None of it'}
                    accessibilityLabel={`${none ? 'All of it' : 'None of it'}, ${title}`}
                    onPress={() => tick(ids, none)}
                  />
                )}
              </View>
            )}
            {foods.map(({ id, name, portion, quantity, amount, unit, kcal }) => (
              <CheckRow
                key={id}
                label={name}
                detail={`${amountText(portion, quantity, amount, unit)}, ${kcal === null ? 'calories unknown' : `${showNumber(kcal)} kcal`}`}
                checked={!without.includes(id)}
                onChange={(on) => tick([id], on)}
              />
            ))}
          </View>
        );
      })}
      <Rule />
      <View style={styles.content}>
        <Txt kind="section" heading>
          Meal
        </Txt>
        <Choice
          options={[
            ...(recipeId === undefined ? [{ value: 'same', label: 'Same as there' }] : []),
            ...meals.map(({ id, name }) => ({ value: id, label: name })),
            ...(recipeId === undefined ? [] : [{ value: later.id, label: later.name }]),
          ]}
          value={mealId}
          onChange={setMealId}
        />
        <Txt quiet>{showNumber(kcal)} kcal together.</Txt>
      </View>
      <PickDay
        open={isPicking}
        onClose={() => setPicking(false)}
        title="From which day?"
        day={from ?? target.day}
        canChoose={(day) => day !== target.day}
        onChoose={(next) => {
          setChosenDay(next);
          setWithout(null);
          setPicking(false);
        }}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  group: { paddingVertical: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  grow: { flex: 1 },
  content: { gap: 14, paddingTop: 16 },
});

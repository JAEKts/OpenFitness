import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FoodNutrients } from '@/components/food-nutrients';
import { LoadedBar } from '@/components/loaded-bar';
import { NumberBox } from '@/components/number-box';
import { Big, Button, Choice, Header, IconButton, Page, Rule, Segments, Txt } from '@/components/ui';
import { addTotals, changeEntry, changeFood, getEntry, lastAmount, removeEntry, restoreEntry } from '@/db/diary';
import { type Food, getFood, isFavorite, newestVersion, scaleMacros, setFavorite, usdaName, waysOf } from '@/db/foods';
import { getMeals, later } from '@/db/meals';
import { getNetCarbs } from '@/db/profile';
import {
  addIngredient,
  changeIngredient,
  getIngredient,
  getRecipe,
  removeIngredient,
  restoreIngredient,
} from '@/db/recipes';
import type { Db } from '@/db/types';
import { today } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { misfitText } from '@/lib/label';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { type FoodUnit, stepQuantity, usualPortion } from '@/lib/portions';
import { capital } from '@/lib/text';
import { useQuery, useSave } from '@/state/database';
import { useLogFood, useWhere } from '@/state/log-food';
import { useLogTarget } from '@/state/log-target';
import { say } from '@/state/toast';
import { gutter, useTheme } from '@/theme';

/**
 * A new entry of a `food`, or one already in the diary. In a `recipe`, a new ingredient or one of its `item`s.
 * After switching between raw and cooked, `food` is the other one and `weight` what was on the scale. `portion` is
 * the weight of the portion to start with, from a list that says what's in it.
 */
type Params = { food?: string; entry?: string; recipe?: string; item?: string; weight?: string; portion?: string };

export default function AmountPage() {
  const params = useLocalSearchParams<Params>();
  // Correcting a food while this page is open makes a new version of it, and then the page starts over
  // with that one. Null, once an entry is removed, isn't a reason to: the page is on its way out.
  const current = useQuery(({ db }) => foodOn(db, params), [params.food, params.entry, params.item]);
  const [shown, setShown] = useState(current);
  if (current !== null && current !== shown) setShown(current);
  return <Amount key={shown} foodId={shown ?? ''} {...params} />;
}

function foodOn(db: Db, { food, entry, item }: Params): string | null {
  // An entry that was removed has no food anymore, also if it was switched to another one before that.
  if (entry !== undefined) {
    const saved = getEntry(db, entry)?.foodId ?? null;
    return saved === null || food === undefined ? saved : food;
  }
  if (item !== undefined) return getIngredient(db, item)?.foodId ?? null;
  return food === undefined ? null : newestVersion(db, food);
}

const units: Record<Exclude<FoodUnit, 'serving'>, { name: string; choice: string }> = {
  g: { name: 'Grams', choice: 'Weigh it in grams' },
  ml: { name: 'Milliliters', choice: 'Measure it in milliliters' },
};

function Amount(params: Params & { foodId: string }) {
  const { foodId, entry: entryId, recipe: recipeId, item: itemId, weight, portion: asked } = params;
  const target = useLogTarget();
  const logFood = useLogFood();
  const where = useWhere();
  const save = useSave();
  const insets = useSafeAreaInsets();

  const loaded = useQuery(
    ({ db, ref }) => {
      const food = getFood(db, ref, foodId);
      const entry = entryId === undefined ? null : getEntry(db, entryId);
      const saved = entry?.foodId === foodId ? entry : null;
      const last = saved ?? (itemId === undefined ? food && lastAmount(db, foodId) : getIngredient(db, itemId));
      const weighed = weight === undefined ? null : { portionId: null, quantity: Number(weight) };
      const portion = usualPortion(food?.portions ?? []);
      const same = food?.portions.find(({ amount }) => Math.abs(amount - Number(asked)) < 0.5);
      const chosen = asked === undefined ? null : { portionId: same?.id ?? null, quantity: same ? 1 : Number(asked) };
      return {
        food,
        official: usdaName(ref, foodId),
        meal: entry?.mealId ?? target.mealId,
        meals: getMeals(db, target.day).filter(({ id }) => id !== later.id),
        recipe: recipeId === undefined ? null : getRecipe(db, recipeId)?.name,
        net: getNetCarbs(db),
        // Start from this entry, or what you had last time, or one usual portion.
        start: weighed ?? chosen ?? last ?? { portionId: portion?.id ?? null, quantity: portion ? 1 : 100 },
        // Raw or cooked, for food that weighs something else once it's cooked.
        both: itemId === undefined ? waysOf(ref, foodId) : null,
      };
    },
    [foodId, entryId, itemId, recipeId, weight, asked],
  );
  // Keep what it opened with. Otherwise removing an entry would blank this page on its way out.
  const [{ food, official, meal: firstMeal, meals, recipe, net, start, both }] = useState(loaded);

  const [portionId, setPortionId] = useState(start.portionId);
  const [quantity, setQuantity] = useState<number | null>(start.quantity);
  const [mealId, setMealId] = useState(firstMeal);
  const isNew = entryId === undefined && itemId === undefined;
  const hasStar = useQuery(({ db }) => isFavorite(db, foodId), [foodId]);

  if (!food) {
    return (
      <Page header={<Header back title="Food not found" />}>
        <Txt>This food is no longer in your diary or the food list.</Txt>
      </Page>
    );
  }

  const byWeight = portionId === null;
  const perPortion = food.portions.find((portion) => portion.id === portionId)?.amount ?? 1;
  const amount = (quantity ?? 0) * perPortion;
  const macros = scaleMacros(food.per100, amount);

  function choosePortion(id: string | null) {
    if (id === null) setQuantity(Math.round(amount) || 100);
    else if (portionId === null) setQuantity(1);
    setPortionId(id);
  }

  /** The weight stays, since it's the same plate on the same scale. Portions are of another size. */
  function switchTo(id: string) {
    router.setParams({ food: id, weight: byWeight && quantity ? String(quantity) : undefined });
  }

  function confirm() {
    if (!quantity) return;
    const chosen = { portionId, quantity, amount };
    if (isNew && recipeId === undefined) {
      logFood({ id: foodId, name: food!.name }, chosen, mealId);
      target.countLogged();
    } else {
      save(({ db, ref }) => {
        if (entryId !== undefined) {
          if (getEntry(db, entryId)?.foodId !== foodId) changeFood(db, ref, entryId, foodId);
          changeEntry(db, entryId, mealId, chosen);
        } else if (itemId !== undefined) changeIngredient(db, itemId, chosen, today());
        else addIngredient(db, ref, recipeId!, foodId, chosen, today());
      });
    }
    // Past the pages where you found it: an ingredient takes you back to its recipe, and other food to
    // the tab you came from.
    if (isNew && recipeId !== undefined) router.dismissTo({ pathname: '/recipe/[id]', params: { id: recipeId } });
    else if (isNew && router.canDismiss()) router.dismissAll();
    else goBack();
  }

  function remove() {
    const undo = save(({ db }): ((db: Db) => void) | null => {
      if (entryId !== undefined) {
        removeEntry(db, entryId);
        return (db) => restoreEntry(db, entryId);
      }
      const removed = itemId === undefined ? null : removeIngredient(db, itemId, today());
      return removed && ((db) => restoreIngredient(db, removed, today()));
    });
    if (undo) say(`Removed ${food!.name}`, () => save(({ db }) => undo(db)));
    goBack();
  }

  const button = !isNew ? 'Save changes' : `Add to ${recipe ?? where(meals.find(({ id }) => id === mealId))}`;
  const hasMeal = recipe === null && itemId === undefined;
  const mealChoice = hasMeal && (
    <>
      <Txt kind="section" heading style={styles.heading}>
        Meal
      </Txt>
      <Choice
        options={[...meals.map(({ id, name }) => ({ value: id, label: name })), { value: later.id, label: later.name }]}
        value={mealId}
        onChange={setMealId}
      />
    </>
  );
  return (
    <Page
      scroll={false}
      header={
        <Header back title={both?.name ?? food.name}>
          <IconButton
            label={hasStar ? 'Remove from favorites' : 'Add to favorites'}
            icon={hasStar ? 'star' : 'star-outline'}
            onPress={() => save(({ db, ref }) => setFavorite(db, ref, foodId, !hasStar))}
          />
        </Header>
      }>
      {/* This part stays put, so the numbers and the button are in view while you pick a portion or type. */}
      <View style={styles.summary}>
        {food.brand && <Txt quiet>{food.brand}</Txt>}
        {both && (
          <Segments
            options={both.ways.map(({ id, way }) => ({ value: id, label: capital(way) }))}
            value={foodId}
            onChange={switchTo}
          />
        )}
        <View style={styles.quantity}>
          <IconButton
            label="Less"
            icon="remove"
            onPress={() => setQuantity(stepQuantity(quantity ?? 1, false, byWeight))}
          />
          <NumberBox
            label={byWeight && food.unit !== 'serving' ? units[food.unit].name : 'Number of portions'}
            value={quantity}
            onChange={setQuantity}
            size={26}
            style={styles.quantityBox}
          />
          <IconButton
            label="More"
            icon="add"
            onPress={() => setQuantity(stepQuantity(quantity ?? 0, true, byWeight))}
          />
          <View style={styles.energy}>
            <Big size={30}>{macros.kcal === null ? '–' : showNumber(macros.kcal)}</Big>
            <Txt quiet>kcal</Txt>
          </View>
        </View>
        <LoadedBar totals={addTotals([macros], net)} carbsName={net ? 'net carbs' : 'carbs'} height={44} />
        <Button label={button} disabled={!quantity} onPress={confirm} />
      </View>
      <Rule />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.options, { paddingBottom: insets.bottom + 32 }]}>
        {/* Food without a meal is opened to give it one, so that's the first thing it asks. */}
        {!isNew && firstMeal === later.id && mealChoice}
        <Portions food={food} chosen={portionId} onChoose={choosePortion} />
        {(isNew || firstMeal !== later.id) && mealChoice}
        <FoodNutrients id={foodId} amount={amount} day={target.day} />
        <Origin food={food} official={official} isEarlier={!target.isToday} />
        {!isNew && (
          <View style={styles.remove}>
            <Button
              look="outlined"
              icon="trash-outline"
              label={itemId === undefined ? 'Remove from diary' : 'Remove from recipe'}
              onPress={remove}
            />
          </View>
        )}
      </ScrollView>
    </Page>
  );
}

function Portions({
  food,
  chosen,
  onChoose,
}: {
  food: Food;
  chosen: string | null;
  onChoose: (id: string | null) => void;
}) {
  const theme = useTheme();
  const { unit } = food;
  const rows: { id: string | null; name: string; weight: string }[] = food.portions.map(({ id, name, amount }) => ({
    id,
    name,
    weight: unit === 'serving' ? '' : `${showNumber(amount, 1)} ${unit}`,
  }));
  if (unit !== 'serving') rows.push({ id: null, name: units[unit].choice, weight: '' });
  return (
    <View accessibilityRole="radiogroup">
      <Txt kind="section" heading style={styles.heading}>
        Portion
      </Txt>
      {rows.map(({ id, name, weight }) => (
        <Pressable
          key={id ?? 'weight'}
          accessibilityRole="radio"
          accessibilityLabel={weight ? `${name}, ${weight}` : name}
          aria-checked={id === chosen}
          onPress={() => onChoose(id)}
          style={({ pressed }) => [styles.portion, pressed && styles.pressed]}>
          <Ionicons
            name={id === chosen ? 'radio-button-on' : 'radio-button-off'}
            size={22}
            color={id === chosen ? theme.ink : theme.quiet}
          />
          <Txt style={styles.grow}>{name}</Txt>
          <Txt quiet style={styles.number}>
            {weight}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

/** Where a food's numbers are from, and how to change them. USDA's plain foods are as they are. */
function Origin({ food, official, isEarlier }: { food: Food; official: string | null; isEarlier: boolean }) {
  if (food.kind === 'generic') {
    const called = official === null || official === food.name ? '' : `, where it’s called “${official}”`;
    return (
      <View style={styles.origin}>
        <Txt kind="section" heading>
          About these numbers
        </Txt>
        <Txt quiet>{`From USDA’s FoodData Central${called}.`}</Txt>
      </View>
    );
  }
  if (food.kind === 'recipe') {
    return (
      <View style={styles.origin}>
        <Button
          look="outlined"
          label="Open the recipe"
          onPress={() => openPage({ pathname: '/recipe/[id]', params: { id: food.id } })}
        />
      </View>
    );
  }
  const isOwn = food.kind === 'custom';
  const from =
    food.source === 'open_food_facts'
      ? 'From Open Food Facts, where anyone can add food.'
      : `From the label${food.year === null ? '' : ` in ${food.year}`}, as its maker sent it to USDA.`;
  const source = food.barcode === null ? 'the menu' : 'your pack';
  const odd = misfitText(scaleMacros(food.per100, food.portions[0]?.amount ?? 100));
  return (
    <View style={styles.origin}>
      <Txt kind="section" heading>
        About these numbers
      </Txt>
      {odd !== null && <Txt>{odd}</Txt>}
      <Txt quiet>{isOwn ? 'You typed this one in.' : `${from} Recipes change, so see if ${source} says the same.`}</Txt>
      <Button
        look="outlined"
        label={isOwn ? 'Change this food' : 'Correct the numbers'}
        onPress={() =>
          openPage({ pathname: '/food-form', params: { food: food.id, ...(isEarlier && { earlier: 'yes' }) } })
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { paddingHorizontal: gutter, paddingBottom: 16, gap: 12 },
  // The minus sign itself lines up with the text above, not the edge of its button.
  quantity: { flexDirection: 'row', alignItems: 'center', marginLeft: -12 },
  quantityBox: { width: 96, minHeight: 52, marginHorizontal: 2 },
  energy: { flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'flex-end', gap: 6 },
  options: { paddingHorizontal: gutter },
  heading: { paddingTop: 16, paddingBottom: 6 },
  portion: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 6 },
  grow: { flex: 1 },
  number: { fontVariant: ['tabular-nums'] },
  origin: { gap: 10, paddingTop: 24 },
  remove: { marginTop: 28 },
  pressed: { opacity: 0.6 },
});

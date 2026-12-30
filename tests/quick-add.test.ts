import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { getWeighIn, removeWeighIn, restoreWeighIn, saveWeighIn } from '../src/db/body.ts';
import { addEntry, changeEntry, getEntries, moveEntry, removeEntry, restoreEntry } from '../src/db/diary.ts';
import { recentFoods, usualFoods } from '../src/db/foods.ts';
import { keepDay } from '../src/db/logged-days.ts';
import { addMeal, getMeals, later, moveMeal, removeMeal, restoreMeal } from '../src/db/meals.ts';
import { getNote, saveNote } from '../src/db/notes.ts';
import { insertFood } from '../src/db/own-foods.ts';
import { addIngredient, createRecipe, getRecipe, removeIngredient, restoreIngredient } from '../src/db/recipes.ts';
import { setUp } from '../src/db/setup.ts';
import { setTrains } from '../src/db/training-plan.ts';
import type { Db } from '../src/db/types.ts';
import { addDays } from '../src/lib/dates.ts';
import { freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));

const [yesterday, today] = ['2026-12-28', '2026-12-29'];
const grams = (amount: number) => ({ portionId: null, quantity: amount, amount });
const names = (db: Db, day?: string) => getMeals(db, day).map(({ name }) => name);
const makeFood = (db: Db, name: string, kcal = 100) =>
  insertFood(db, {
    kind: 'custom',
    name,
    brand: null,
    barcode: null,
    unit: 'g',
    source: 'user',
    serving: null,
    per100: new Map([[208, kcal]]),
  });

test('food can wait for its meal, above the others', () => {
  const { db, ref } = phone();
  const usual = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
  const shake = makeFood(db, 'Shake');
  const first = addEntry(db, ref, today, later.id, shake, grams(300));
  const second = addEntry(db, ref, today, later.id, shake, grams(200));
  assert.deepEqual(names(db, today), [later.name, ...usual]);
  assert.deepEqual(names(db), usual, 'it isn’t a meal of its own');
  assert.deepEqual(names(db, yesterday), usual, 'and other days don’t show it');

  // Moving the meals and starting the app again leave it alone.
  moveMeal(db, 'lunch', 'up');
  setUp(db, ref, 'kg');
  assert.deepEqual(names(db, today), [later.name, 'Lunch', 'Breakfast', 'Dinner', 'Snacks']);

  moveEntry(db, first, 'breakfast');
  changeEntry(db, second, 'dinner', grams(250));
  assert.deepEqual(
    getEntries(db, today).map(({ mealId, amount }) => [mealId, amount]),
    [
      ['breakfast', 300],
      ['dinner', 250],
    ],
  );
  assert.ok(!names(db, today).includes(later.name), 'once everything has a meal, it’s gone');

  // Back out of a meal, also when nothing was ever without one.
  const other = phone();
  const entry = addEntry(other.db, other.ref, today, 'lunch', makeFood(other.db, 'Soup'), grams(400));
  moveEntry(other.db, entry, later.id);
  assert.deepEqual(names(other.db, today), [later.name, ...usual]);
});

test('the lists offer what you had last time', () => {
  const { db, ref } = phone();
  const oats = makeFood(db, 'Oats', 370);
  const eggs = makeFood(db, 'Eggs', 150);
  addEntry(db, ref, yesterday, 'breakfast', oats, grams(80));
  addEntry(db, ref, today, 'breakfast', eggs, grams(120));
  const latest = addEntry(db, ref, today, 'snacks', oats, grams(40));
  const listed = () => recentFoods(db).map(({ name, per, kcal }) => [name, per, Math.round(kcal!)]);
  assert.deepEqual(listed(), [
    ['Oats', '40 g', 148],
    ['Eggs', '120 g', 180],
  ]);

  // Taken back, it's what you had before that.
  removeEntry(db, latest);
  assert.deepEqual(listed(), [
    ['Eggs', '120 g', 180],
    ['Oats', '80 g', 296],
  ]);
  restoreEntry(db, latest);
  assert.equal(getEntries(db, today).length, 2);
  assert.deepEqual(recentFoods(db)[0]!.usual, grams(40));
});

test('the plus offers what you usually have with a meal', () => {
  const { db, ref } = phone();
  const [oats, milk, berries, steak, old] = ['Oats', 'Milk', 'Berries', 'Steak', 'Old favorite'].map((name) =>
    makeFood(db, name),
  ) as [string, string, string, string, string];
  const offered = (mealId: string, limit = 4) =>
    usualFoods(db, today, mealId, limit).map(({ name, per }) => `${per} ${name}`);
  assert.deepEqual(offered('breakfast'), [], 'nothing to go by yet');

  for (let i = 1; i <= 10; i++) {
    const day = addDays(today, -i);
    addEntry(db, ref, day, 'breakfast', milk, grams(240));
    if (i <= 6) addEntry(db, ref, day, 'breakfast', oats, grams(80));
    addEntry(db, ref, day, 'dinner', steak, grams(200));
    addEntry(db, ref, day, 'snacks', milk, grams(30)); // later the same day, in coffee
  }
  addEntry(db, ref, yesterday, 'breakfast', berries, grams(150));
  addEntry(db, ref, yesterday, 'breakfast', berries, grams(100)); // twice on one day is still one day
  for (let i = 40; i < 60; i++) addEntry(db, ref, addDays(today, -i), 'breakfast', old, grams(100));
  assert.deepEqual(offered('breakfast'), ['240 g Milk', '80 g Oats', '100 g Berries'], 'most often first');
  assert.deepEqual(offered('breakfast', 2), ['240 g Milk', '80 g Oats']);
  assert.deepEqual(offered('snacks'), ['30 g Milk'], 'each meal has its own amount');
  assert.deepEqual(offered('lunch'), []);

  // Once a food is on the day, the rest of the meal is what's left. It comes back when that's undone.
  const first = addEntry(db, ref, today, 'breakfast', milk, grams(240));
  addEntry(db, ref, today, later.id, oats, grams(80));
  addEntry(db, ref, today, 'snacks', berries, grams(50));
  assert.deepEqual(offered('breakfast'), ['100 g Berries']);
  assert.deepEqual(offered('snacks'), ['30 g Milk'], 'in another meal it can come again');
  removeEntry(db, first);
  assert.deepEqual(offered('breakfast'), ['240 g Milk', '100 g Berries']);
});

test('a day can have a note', () => {
  const { db } = phone();
  assert.equal(getNote(db, today), null);
  saveNote(db, today, 'Birthday dinner');
  setTrains(db, today, true);
  keepDay(db, today, true);
  assert.equal(getNote(db, today), 'Birthday dinner', 'next to everything else about the day');
  assert.equal(getNote(db, yesterday), null);
  saveNote(db, today, 'Slept badly');
  assert.equal(getNote(db, today), 'Slept badly');
  saveNote(db, today, null);
  assert.equal(getNote(db, today), null);
});

test('what’s removed can come back', () => {
  const { db, ref } = phone();
  saveWeighIn(db, today, 90, 'kg');
  const weighIn = getWeighIn(db, today)!;
  removeWeighIn(db, today);
  assert.equal(getWeighIn(db, today), null);
  restoreWeighIn(db, weighIn);
  assert.deepEqual(getWeighIn(db, today), weighIn);
  removeWeighIn(db, today);
  saveWeighIn(db, today, 91, 'kg');
  restoreWeighIn(db, weighIn);
  assert.equal(getWeighIn(db, today)!.value, 91, 'but not over a newer one');

  const extra = addMeal(db, 'After training');
  removeMeal(db, extra);
  restoreMeal(db, extra);
  assert.equal(names(db).at(-1), 'After training');

  const [rice, beans, salt] = ['Rice', 'Beans', 'Salt'].map((name) => makeFood(db, name));
  const chili = createRecipe(db, 'Chili');
  for (const food of [rice!, beans!, salt!]) addIngredient(db, ref, chili, food, grams(100), today);
  const inside = () => getRecipe(db, chili)!.ingredients.map(({ name }) => name);
  const removed = removeIngredient(db, getRecipe(db, chili)!.ingredients[1]!.id, today)!;
  assert.deepEqual(inside(), ['Rice', 'Salt']);
  restoreIngredient(db, removed, today);
  assert.deepEqual(inside(), ['Rice', 'Beans', 'Salt'], 'in its old place');
});

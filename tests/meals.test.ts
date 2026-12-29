import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { addEntry } from '../src/db/diary.ts';
import { favoriteFoods, isFavorite, newestVersion, recentFoods, setFavorite } from '../src/db/foods.ts';
import { addMeal, getMeals, mealAt, mealInText, moveMeal, removeMeal, renameMeal } from '../src/db/meals.ts';
import { insertFood, type NewFood, replaceFood } from '../src/db/own-foods.ts';
import { addIngredient, createRecipe, renameRecipe } from '../src/db/recipes.ts';
import { setUp } from '../src/db/setup.ts';
import type { Db } from '../src/db/types.ts';
import { freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));

const yesterday = '2026-12-28';
const today = '2026-12-29';
const names = (db: Db, day?: string) => getMeals(db, day).map(({ name }) => name);
const weight = (amount: number) => ({ portionId: null, quantity: amount, amount });
const bar = (kcal: number): NewFood => ({
  kind: 'custom',
  name: 'Peanut bar',
  brand: null,
  barcode: null,
  unit: 'g',
  source: 'user',
  serving: { name: '1 bar', amount: 40 },
  per100: new Map([[208, kcal]]),
});

test('meals can be added, renamed and moved', () => {
  const { db, ref } = phone();
  assert.deepEqual(names(db), ['Breakfast', 'Lunch', 'Dinner', 'Snacks']);
  const shake = addMeal(db, 'After training');
  assert.deepEqual(names(db), ['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'After training']);

  moveMeal(db, shake, 'up');
  moveMeal(db, shake, 'up');
  renameMeal(db, 'dinner', 'Supper');
  assert.deepEqual(names(db), ['Breakfast', 'Lunch', 'After training', 'Supper', 'Snacks']);
  moveMeal(db, 'breakfast', 'up');
  moveMeal(db, 'snacks', 'down');
  assert.deepEqual(names(db), ['Breakfast', 'Lunch', 'After training', 'Supper', 'Snacks'], 'the ends stay put');

  // The next time the app starts, nothing goes back to how it was.
  setUp(db, ref, 'kg');
  assert.deepEqual(names(db), ['Breakfast', 'Lunch', 'After training', 'Supper', 'Snacks']);
});

test('a deleted meal stays on the days that have food in it', () => {
  const { db, ref } = phone();
  const food = insertFood(db, bar(500));
  addEntry(db, ref, yesterday, 'lunch', food, weight(100));
  removeMeal(db, 'lunch');
  assert.deepEqual(names(db), ['Breakfast', 'Dinner', 'Snacks']);
  assert.deepEqual(names(db, today), ['Breakfast', 'Dinner', 'Snacks']);
  assert.deepEqual(names(db, yesterday), ['Breakfast', 'Lunch', 'Dinner', 'Snacks']);
  setUp(db, ref, 'kg');
  assert.deepEqual(names(db), ['Breakfast', 'Dinner', 'Snacks'], 'and it doesn’t come back');

  // Moving the others doesn't need the deleted one.
  moveMeal(db, 'dinner', 'up');
  assert.deepEqual(names(db), ['Dinner', 'Breakfast', 'Snacks']);
});

test('the next food goes in the meal that fits the hour', () => {
  const usual = ['breakfast', 'lunch', 'dinner', 'snacks'].map((id) => ({ id, name: id }));
  assert.equal(mealAt(usual, 8), 'breakfast');
  assert.equal(mealAt(usual, 13), 'lunch');
  const own = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }));
  assert.deepEqual(
    [8, 13, 19].map((hour) => mealAt(own, hour)),
    ['a', 'b', 'c'],
    'by order, for meals of your own',
  );
  assert.equal(mealAt([own[0]!], 19), 'a');
  assert.equal(mealAt(usual.slice(0, 2), 19), 'lunch', 'dinner is gone, so the last one before it');
  assert.equal(mealInText('Breakfast'), 'breakfast');
  assert.equal(mealInText('Mom’s place'), 'Mom’s place');
});

test('any food can be a favorite, and stays one when it changes', () => {
  const { db, ref } = phone();
  const [builtIn] = ref.getAllSync<{ id: number; name: string }>('SELECT id, name FROM food ORDER BY id LIMIT 1');
  const id = `fdc:${builtIn!.id}`;
  assert.equal(isFavorite(db, id), false);
  setFavorite(db, ref, id, true);
  assert.equal(isFavorite(db, id), true);
  assert.deepEqual(recentFoods(db), [], 'a star doesn’t count as having eaten it');

  const food = insertFood(db, bar(500));
  setFavorite(db, ref, food, true);
  assert.deepEqual(
    favoriteFoods(db)
      .map(({ name }) => name)
      .sort(),
    [builtIn!.name, 'Peanut bar'].sort(),
  );

  // Correcting a food makes a new version of it, and only that one is on the list.
  addEntry(db, ref, yesterday, 'lunch', food, weight(100));
  const next = replaceFood(db, food, bar(510), today);
  assert.equal(isFavorite(db, food), true, 'seen from a day that still has the old one');
  assert.deepEqual(
    favoriteFoods(db)
      .filter(({ name }) => name === 'Peanut bar')
      .map(({ id }) => id),
    [next],
  );
  setFavorite(db, ref, food, false);
  assert.equal(isFavorite(db, next), false);
  assert.deepEqual(
    favoriteFoods(db).map(({ name }) => name),
    [builtIn!.name],
  );
  setFavorite(db, ref, id, false);
  assert.deepEqual(favoriteFoods(db), []);

  // So does a recipe.
  const recipe = createRecipe(db, 'Chili');
  addIngredient(db, ref, recipe, next, weight(200), yesterday);
  setFavorite(db, ref, recipe, true);
  addEntry(db, ref, yesterday, 'dinner', newestVersion(db, recipe), weight(100));
  addIngredient(db, ref, recipe, next, weight(50), today);
  renameRecipe(db, recipe, 'Hot chili');
  assert.deepEqual(
    favoriteFoods(db).map(({ id }) => id),
    [newestVersion(db, recipe)],
  );
});

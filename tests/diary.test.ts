import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import {
  addEntry,
  changeEntry,
  copyEntries,
  getEntries,
  getEntry,
  moveAll,
  putBack,
  removeEntry,
  setEatenAt,
} from '../src/db/diary.ts';
import { getMeals, later, removeMeal } from '../src/db/meals.ts';
import { insertFood, removeFood, replaceFood } from '../src/db/own-foods.ts';
import { addIngredient, createRecipe, getRecipe, logApart, saveTogether, setApart, setServings } from '../src/db/recipes.ts';
import {
  fillRepeats,
  getRepeats,
  goOnRepeating,
  isRepeatDue,
  repeatLike,
  repeatOf,
  setWeekdays,
  startRepeat,
  stopRepeat,
} from '../src/db/repeats.ts';
import type { Db } from '../src/db/types.ts';
import { addWater, getDrinks, removeWater, restoreWater, waterByDay, waterOn } from '../src/db/water.ts';
import { addDays } from '../src/lib/dates.ts';
import { freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));

const [yesterday, today] = ['2026-12-28', '2026-12-29']; // a Monday and a Tuesday
const grams = (amount: number) => ({ portionId: null, quantity: amount, amount });
const newFood = (name: string, kcal: number) => ({
  kind: 'custom' as const,
  name,
  brand: null,
  barcode: null,
  unit: 'g' as const,
  source: 'user' as const,
  serving: { name: '1 scoop', amount: 30 },
  per100: new Map([[208, kcal]]),
});
const scoop = (db: Db, food: string) =>
  db.getFirstSync<{ id: string }>('SELECT id FROM food_portion WHERE food_id = ? AND position = 0', food)!.id;
const onDay = (db: Db, day: string) =>
  getEntries(db, day).map(({ name, mealId, amount }) => `${amount} g ${name}, ${mealId}`);

test('a meal, a day or a few foods once more on another day', () => {
  const { db, ref } = phone();
  const oats = insertFood(db, newFood('Oats', 380));
  const milk = insertFood(db, newFood('Milk', 60));
  const ids = [
    addEntry(db, ref, yesterday, 'breakfast', oats, grams(80)),
    addEntry(db, ref, yesterday, 'breakfast', milk, { portionId: scoop(db, milk), quantity: 1, amount: 30 }),
    addEntry(db, ref, yesterday, 'snacks', milk, grams(200)),
  ];
  setEatenAt(db, ids[0]!, '07:40');
  const copies = copyEntries(db, ref, ids, today);
  assert.deepEqual(onDay(db, today), ['80 g Oats, breakfast', '30 g Milk, breakfast', '200 g Milk, snacks']);
  assert.equal(getEntry(db, copies[0]!)!.eatenAt, null, 'nobody said when that was');
  assert.equal(getEntry(db, copies[1]!)!.portion, '1 scoop');
  assert.equal(onDay(db, yesterday).length, 3, 'and they’re still where they were');

  // All in one meal, and from a meal that's gone.
  copyEntries(db, ref, ids.slice(0, 2), today, 'dinner');
  assert.equal(getEntries(db, today).filter(({ mealId }) => mealId === 'dinner').length, 2);
  removeMeal(db, 'snacks');
  const [homeless] = copyEntries(db, ref, [ids[2]!], today);
  assert.equal(getEntry(db, homeless!)!.mealId, later.id);

  // A label that was wrong isn't copied along.
  const better = replaceFood(db, oats, newFood('Oats', 370), today);
  const [fresh] = copyEntries(db, ref, [ids[0]!], addDays(today, 1));
  assert.equal(getEntry(db, fresh!)!.foodId, better);
  assert.equal(Math.round(getEntry(db, fresh!)!.kcal!), 296);
});

test('several foods move to another day or meal, and back', () => {
  const { db, ref } = phone();
  const oats = insertFood(db, newFood('Oats', 380));
  const ids = ['breakfast', 'lunch'].map((meal) => addEntry(db, ref, today, meal, oats, grams(50)));
  const places = moveAll(db, ids, { day: yesterday });
  assert.deepEqual(onDay(db, yesterday), ['50 g Oats, breakfast', '50 g Oats, lunch']);
  moveAll(db, ids, { mealId: later.id });
  assert.deepEqual(
    getMeals(db, yesterday).map(({ name }) => name),
    [later.name, 'Breakfast', 'Lunch', 'Dinner', 'Snacks'],
  );
  putBack(db, places);
  assert.deepEqual(onDay(db, today), ['50 g Oats, breakfast', '50 g Oats, lunch']);
  assert.deepEqual(onDay(db, yesterday), []);
});

test('foods you have together, logged one by one', () => {
  const { db, ref } = phone();
  const oats = insertFood(db, newFood('Oats', 380));
  const milk = insertFood(db, newFood('Milk', 60));
  const ids = [
    addEntry(db, ref, yesterday, 'breakfast', oats, grams(80)),
    addEntry(db, ref, yesterday, 'breakfast', milk, grams(250)),
  ];
  const usual = saveTogether(db, 'Usual breakfast', ids);
  const saved = getRecipe(db, usual)!;
  assert.deepEqual([saved.isApart, saved.servings, saved.ingredients.length], [true, 1, 2]);
  logApart(db, ref, usual, today, 'lunch');
  assert.deepEqual(onDay(db, today), ['80 g Oats, lunch', '250 g Milk, lunch']);
  logApart(db, ref, usual, today, 'dinner', [saved.ingredients[1]!.id]);
  assert.deepEqual(onDay(db, today).slice(2), ['250 g Milk, dinner'], 'or only some of them');

  // Any recipe can become one, and then it's always all of it.
  const stew = createRecipe(db, 'Stew');
  addIngredient(db, ref, stew, oats, grams(100), today);
  setServings(db, stew, 4, today);
  setApart(db, stew, true, today);
  assert.deepEqual([getRecipe(db, stew)!.isApart, getRecipe(db, stew)!.servings], [true, 1]);
  setApart(db, stew, false, today);
  assert.equal(getRecipe(db, stew)!.isApart, false);
});

test('a food that logs itself on some weekdays', () => {
  const { db, ref } = phone();
  const creatine = insertFood(db, newFood('Creatine', 0));
  const first = addEntry(db, ref, today, 'breakfast', creatine, grams(5));
  setEatenAt(db, first, '08:00');
  const id = startRepeat(db, first, [2, 4, 6], today); // Tuesday, Thursday and Saturday
  assert.equal(getEntry(db, first)!.repeats, 1);
  assert.deepEqual(repeatOf(db, first)!.weekdays, [2, 4, 6]);
  assert.equal(isRepeatDue(db, today), false, 'today has it already');
  fillRepeats(db, today);
  assert.equal(getEntries(db, today).length, 1);

  // A week away from the app.
  const later = addDays(today, 7);
  assert.equal(isRepeatDue(db, later), true);
  fillRepeats(db, later);
  fillRepeats(db, later);
  const days = [1, 2, 3, 4, 5, 6, 7].map((n) => getEntries(db, addDays(today, n)).length);
  assert.deepEqual(days, [0, 1, 0, 1, 0, 0, 1]);
  const [thursday] = getEntries(db, addDays(today, 2));
  assert.deepEqual([thursday!.amount, thursday!.mealId, thursday!.eatenAt, thursday!.repeats], [5, 'breakfast', '08:00', 1]);

  // What you take off stays off, and what you change is only for that day, unless you say so.
  removeEntry(db, getEntries(db, later)[0]!.id);
  fillRepeats(db, later);
  assert.equal(getEntries(db, later).length, 0);
  changeEntry(db, thursday!.id, 'dinner', grams(10));
  setWeekdays(db, id, [0, 1, 2, 3, 4, 5, 6]);
  fillRepeats(db, addDays(later, 1));
  assert.deepEqual(onDay(db, addDays(later, 1)), ['5 g Creatine, breakfast']);
  repeatLike(db, id, thursday!.id);
  fillRepeats(db, addDays(later, 2));
  assert.deepEqual(onDay(db, addDays(later, 2)), ['10 g Creatine, dinner']);

  stopRepeat(db, id);
  assert.deepEqual([getRepeats(db).length, isRepeatDue(db, addDays(later, 3))], [0, false]);
  assert.equal(getEntry(db, first)!.repeats, 0);
  goOnRepeating(db, id);
  assert.equal(getRepeats(db)[0]!.name, 'Creatine');
});

test('a repeating food goes on as its new version, and ends with the food or the meal', () => {
  const { db, ref } = phone();
  const every = [0, 1, 2, 3, 4, 5, 6];
  const shake = insertFood(db, newFood('Shake', 100));
  startRepeat(db, addEntry(db, ref, today, 'snacks', shake, grams(300)), every, today);
  const better = replaceFood(db, shake, newFood('Shake', 110), today);
  removeMeal(db, 'snacks');
  const next = addDays(today, 1);
  fillRepeats(db, next);
  const [entry] = getEntries(db, next);
  assert.deepEqual([entry!.foodId, entry!.mealId], [better, later.id]);
  removeFood(db, better);
  fillRepeats(db, addDays(next, 1));
  assert.deepEqual([getEntries(db, addDays(next, 1)).length, getRepeats(db).length], [0, 0]);

  // Nobody wants a year of these after coming back.
  const tea = insertFood(db, newFood('Tea', 1));
  startRepeat(db, addEntry(db, ref, today, 'lunch', tea, grams(200)), every, today);
  const muchLater = addDays(today, 400);
  fillRepeats(db, muchLater);
  assert.equal(getEntries(db, addDays(muchLater, -30)).length, 1);
  assert.equal(getEntries(db, addDays(muchLater, -31)).length, 0);
});

test('water adds up', () => {
  const { db } = phone();
  assert.equal(waterOn(db, today), 0);
  addWater(db, today, 250);
  const bottle = addWater(db, today, 500);
  addWater(db, yesterday, 330);
  assert.equal(waterOn(db, today), 750);
  removeWater(db, bottle);
  assert.deepEqual(
    getDrinks(db, today).map(({ ml }) => ml),
    [250],
  );
  restoreWater(db, bottle);
  assert.deepEqual(waterByDay(db, yesterday, today), [
    { day: yesterday, ml: 330 },
    { day: today, ml: 750 },
  ]);
});

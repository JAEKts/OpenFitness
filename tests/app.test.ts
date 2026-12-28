import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { getWeighIn, lastWeighIn, removeWeighIn, saveWeighIn } from '../src/db/body.ts';
import { addEntry, addTotals, changeEntry, getEntries, lastAmount, removeEntry } from '../src/db/diary.ts';
import { foodCount, getFood, recentFoods, scaleMacros, searchFoods } from '../src/db/foods.ts';
import { getWeightUnit, setWeightUnit } from '../src/db/profile.ts';
import { migrations } from '../src/db/schema.ts';
import { setUp } from '../src/db/setup.ts';
import { newId } from '../src/db/types.ts';
import {
  addExercise,
  addSet,
  allExercises,
  createExercise,
  currentWorkout,
  discardWorkout,
  finishWorkout,
  getExercises,
  recentWorkouts,
  removeExercise,
  removeSet,
  saveSetValue,
  startWorkout,
  tickSet,
  workoutsOn,
} from '../src/db/workouts.ts';
import { freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));

const near = (actual: number | null | undefined, expected: number) =>
  assert.ok(Math.abs((actual ?? NaN) - expected) < 0.01, `${actual} should be about ${expected}`);
const day = '2026-12-27';

test('a first run builds the database, and later runs leave it alone', () => {
  const { db, ref } = phone();
  assert.equal(db.getFirstSync<{ user_version: number }>('PRAGMA user_version')!.user_version, migrations.length);
  assert.equal(allExercises(db).length, 897);
  assert.equal(getWeightUnit(db), 'kg');

  setWeightUnit(db, 'lb');
  setUp(db, ref, 'kg');
  assert.equal(getWeightUnit(db), 'lb', 'a second run must not reset a setting');
  assert.equal(allExercises(db).length, 897);

  db.execSync('PRAGMA user_version = 99');
  assert.throws(() => setUp(db, ref, 'kg'), /newer version/);
});

test('ids are valid and different', () => {
  const { db } = phone();
  const ids = Array.from({ length: 500 }, () => newId(db));
  assert.equal(new Set(ids).size, 500);
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('food search puts the obvious food first', () => {
  const { ref } = phone();
  const first = (text: string) => searchFoods(ref, text)[0]?.name;
  assert.match(first('rice')!, /^Rice, /);
  assert.match(first('eggs')!, /^Egg, whole/);
  assert.match(first('chicken breast')!, /^Chicken breast, /);
  assert.match(first('CHICKEN  brea')!, /^Chicken breast, /);
  assert.equal(first('banan'), 'Banana, raw');
  assert.equal(first('salmon baked'), 'Salmon, baked or broiled, no added fat');
  // USDA writes names back to front. People don't.
  assert.match(first('greek yogurt')!, /^Yogurt, Greek/);
  assert.match(first('white rice')!, /^Rice, white/);
  assert.match(first('egg whites')!, /^Egg, white/);
  assert.deepEqual(searchFoods(ref, 'chicken raw'), [], '"from raw" is how it was weighed, not raw chicken');
  assert.deepEqual(searchFoods(ref, '   '), []);
  assert.deepEqual(searchFoods(ref, "100% ' _ zz"), []);
  assert.equal(foodCount(ref), 30);

  const eggs = searchFoods(ref, 'egg').map((food) => food.name);
  assert.ok(eggs.indexOf('Egg roll, with chicken or turkey') > eggs.indexOf('Egg, whole, boiled or poached'));
  assert.equal(eggs.at(-1), 'Eggplant, cooked, no added fat');
});

test('logging a food copies it, and the day adds up', () => {
  const { db, ref } = phone();
  const [egg] = searchFoods(ref, 'egg whole boiled');
  const large = getFood(db, ref, egg!.id)!.portions.find((p) => p.name === '1 large')!;
  assert.equal(large.grams, 50);
  addEntry(db, ref, day, 'breakfast', egg!.id, { portionId: large.id, quantity: 2, grams: 100 });

  const [oats] = searchFoods(ref, 'oatmeal');
  const oatsEntry = addEntry(db, ref, day, 'breakfast', oats!.id, { portionId: null, quantity: 234, grams: 234 });

  const entries = getEntries(db, day);
  assert.equal(entries.length, 2);
  assert.equal(entries[0]!.portion, '1 large');
  const totals = addTotals(entries);
  near(totals.kcal.amount, 155 + 71 * 2.34);
  near(totals.protein.amount, 12.6 + 2.5 * 2.34);
  assert.equal(totals.kcal.atLeast, false);

  // The database's own daily total, used by later stages, has to agree.
  const view = db.getFirstSync<{ kcal: number; protein_g: number }>('SELECT * FROM v_day_food WHERE log_date = ?', day)!;
  near(view.kcal, totals.kcal.amount);
  near(view.protein_g, totals.protein.amount);

  // The copy matches the original, nutrient for nutrient.
  const copied = getFood(db, ref, egg!.id)!;
  assert.deepEqual(copied.per100, { kcal: 155, protein: 12.6, carbs: 1.1, fat: 10.6 });
  assert.equal(copied.portions.length, 5);
  assert.deepEqual(scaleMacros(copied.per100, 50).kcal, 77.5);

  changeEntry(db, oatsEntry, 'snacks', { portionId: null, quantity: 100, grams: 100 });
  near(getEntries(db, day)[1]!.kcal, 71);
  assert.equal(getEntries(db, day)[1]!.mealId, 'snacks');
  assert.deepEqual(lastAmount(db, oats!.id), { portionId: null, quantity: 100, grams: 100 });

  removeEntry(db, oatsEntry);
  assert.equal(getEntries(db, day).length, 1);
  assert.deepEqual(recentFoods(db).map((food) => food.id), [egg!.id]);
  assert.equal(getEntries(db, '2026-12-26').length, 0);
});

test('plain ingredients keep their extra nutrients', () => {
  const { db, ref } = phone();
  const oil = searchFoods(ref, 'oil olive salad')[0]!;
  const egg = searchFoods(ref, 'egg hard boiled')[0]!;
  for (const food of [oil, egg]) {
    addEntry(db, ref, day, 'lunch', food.id, { portionId: `${food.id}:0`, quantity: 1, grams: 13.5 });
  }
  const leucine = db.getAllSync<{ food_id: string; per_100: number }>(
    'SELECT food_id, per_100 FROM food_nutrient WHERE nutrient_id = 504',
  );
  assert.deepEqual(leucine, [{ food_id: egg.id, per_100: 1.086 }]);
});

test('a missing value makes a total "at least", never a quiet zero', () => {
  const known = { kcal: 100, protein: 10, carbs: 5, fat: 2 };
  const totals = addTotals([known, { ...known, protein: null }]);
  assert.deepEqual(totals.protein, { amount: 10, atLeast: true });
  assert.deepEqual(totals.kcal, { amount: 200, atLeast: false });
  assert.equal(scaleMacros({ ...known, fat: null }, 50).fat, null);
});

test('a workout from start to finish', () => {
  const { db } = phone();
  const find = (name: string) => allExercises(db).find((e) => e.name === name)!;
  const id = startWorkout(db, day, 'Evening workout');
  assert.equal(startWorkout(db, day, 'Another'), id, 'only one workout runs at a time');
  assert.equal(currentWorkout(db)!.id, id);

  const squat = addExercise(db, id, find('Barbell Full Squat').id);
  const [first] = getExercises(db, id)[0]!.sets;
  saveSetValue(db, first!.id, 'weight', 100, 'kg');
  saveSetValue(db, first!.id, 'reps', 5, 'kg');
  tickSet(db, first!.id, true);

  const second = addSet(db, squat);
  assert.deepEqual(getExercises(db, id)[0]!.sets[1], {
    id: second, weight: 100, weightUnit: 'kg', reps: 5, distance_m: null, duration_s: null, done: false,
  });
  saveSetValue(db, second, 'weight', 225, 'lb');
  tickSet(db, second, true);
  addSet(db, squat); // never ticked
  const extra = addSet(db, squat);
  removeSet(db, extra);

  addExercise(db, id, find('Plank').id); // never ticked
  const dropped = addExercise(db, id, find('Barbell Deadlift').id);
  removeExercise(db, dropped);
  assert.deepEqual(getExercises(db, id).map((e) => e.name), ['Barbell Full Squat', 'Plank']);

  finishWorkout(db, id);
  assert.equal(currentWorkout(db), null);
  const [done] = recentWorkouts(db);
  assert.equal(done!.sets, 2);
  assert.equal(done!.exercises, 1);
  near(done!.volumeKg, 100 * 5 + 225 * 0.45359237 * 5);
  assert.deepEqual(getExercises(db, id).map((e) => [e.name, e.sets.length]), [['Barbell Full Squat', 2]]);
  assert.equal(getExercises(db, id)[0]!.sets[1]!.weight, 225, 'pounds stay pounds');
  assert.equal(workoutsOn(db, day).length, 1);
  assert.equal(find('Barbell Full Squat').timesUsed, 1);
  assert.equal(find('Plank').timesUsed, 0);

  // Food, training and body weight line up by date for the later stages.
  saveWeighIn(db, day, 82.4, 'kg');
  const row = db.getFirstSync<{ day_type: string; working_sets: number; weight_kg: number }>(
    'SELECT * FROM v_day WHERE log_date = ?',
    day,
  )!;
  assert.deepEqual([row.day_type, row.working_sets, row.weight_kg], ['training', 2, 82.4]);
});

test('discarded workouts leave no trace on the day', () => {
  const { db } = phone();
  const id = startWorkout(db, day, 'Morning workout');
  const own = createExercise(db, 'Zercher carry', 'weight_reps');
  addExercise(db, id, own);
  discardWorkout(db, id);
  assert.equal(currentWorkout(db), null);
  assert.deepEqual(workoutsOn(db, day), []);
  assert.equal(allExercises(db).find((e) => e.id === own)!.timesUsed, 0);
});

test('one weigh-in a day, replaced rather than repeated', () => {
  const { db } = phone();
  saveWeighIn(db, '2026-12-25', 180, 'lb');
  saveWeighIn(db, day, 82.4, 'kg');
  saveWeighIn(db, day, 82.1, 'kg');
  assert.equal(getWeighIn(db, day)!.value, 82.1);
  assert.equal(lastWeighIn(db, day)!.unit, 'lb');
  removeWeighIn(db, day);
  assert.equal(getWeighIn(db, day), null);
  saveWeighIn(db, day, 82, 'kg');
  assert.equal(getWeighIn(db, day)!.value, 82);
});

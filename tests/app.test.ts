import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';

import { getWeighIn, lastWeighIn, removeWeighIn, saveWeighIn } from '../src/db/body.ts';
import { addEntry, addTotals, changeEntry, getEntries, lastAmount, removeEntry } from '../src/db/diary.ts';
import { allExercises } from '../src/db/exercises.ts';
import { foodCount, getFood, recentFoods, scaleMacros } from '../src/db/foods.ts';
import { saveNote } from '../src/db/notes.ts';
import { getWeightUnit, setWeightUnit } from '../src/db/profile.ts';
import { migrations } from '../src/db/schema.ts';
import { setUp, startEmpty } from '../src/db/setup.ts';
import { getTargets, setTargets } from '../src/db/targets.ts';
import { newId } from '../src/db/types.ts';
import { macroKcal, suggestMacros, toGrams, toPercent } from '../src/lib/macros.ts';
import { readExercises } from '../scripts/build-reference.ts';
import { freshPhone, usdaFoods, wrap } from './helpers.ts';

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
const exerciseCount = readExercises().length;

test('a first run builds the database, and later runs leave it alone', () => {
  const { db, ref } = phone();
  assert.equal(db.getFirstSync<{ user_version: number }>('PRAGMA user_version')!.user_version, migrations.length);
  assert.equal(allExercises(db).length, exerciseCount);
  assert.equal(getWeightUnit(db), 'kg');

  setWeightUnit(db, 'lb');
  setUp(db, ref, 'kg');
  assert.equal(getWeightUnit(db), 'lb', 'a second run must not reset a setting');
  assert.equal(allExercises(db).length, exerciseCount);

  db.execSync('PRAGMA user_version = 99');
  assert.throws(() => setUp(db, ref, 'kg'), /newer version/);
});

test('deleting everything leaves an empty database in its place', async () => {
  const { ref } = phone();
  const folder = mkdtempSync(join(tmpdir(), 'openfitness-'));
  phones.push({ cleanUp: () => rmSync(folder, { recursive: true, force: true }) });
  const file = join(folder, 'user.db');
  const full = new DatabaseSync(file);
  full.exec('PRAGMA journal_mode = WAL');
  setUp(wrap(full), ref, 'lb');
  saveNote(wrap(full), day, 'Something private');
  full.close();

  const blank = new DatabaseSync(':memory:');
  startEmpty(wrap(blank));
  await backup(blank, file);
  const again = new DatabaseSync(file);
  setUp(wrap(again), ref, 'kg');
  again.exec('VACUUM');
  assert.equal(again.prepare('SELECT count(*) AS n FROM day').get()!.n, 0);
  assert.equal(again.prepare('SELECT weight_unit FROM profile').get()!.weight_unit, 'kg');
  again.close();
  assert.ok(!readFileSync(file).includes('Something private'));
});

test('ids are valid and different', () => {
  const { db } = phone();
  const ids = Array.from({ length: 500 }, () => newId(db));
  assert.equal(new Set(ids).size, 500);
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('food search puts the obvious food first', () => {
  const { ref } = phone();
  const first = (text: string) => usdaFoods(ref, text)[0]?.name;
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
  assert.deepEqual(usdaFoods(ref, 'chicken raw'), [], '"from raw" is how it was weighed, not raw chicken');
  assert.deepEqual(usdaFoods(ref, '   '), []);
  assert.deepEqual(usdaFoods(ref, "100% ' _ zz"), []);
  assert.equal(foodCount(ref), 30);

  const eggs = usdaFoods(ref, 'egg').map((food) => food.name);
  assert.ok(eggs.indexOf('Egg roll, with chicken or turkey') > eggs.indexOf('Egg, whole, boiled or poached'));
  assert.equal(eggs.at(-1), 'Eggplant, cooked, no added fat');
});

test('logging a food copies it, and the day adds up', () => {
  const { db, ref } = phone();
  const [egg] = usdaFoods(ref, 'egg whole boiled');
  const large = getFood(db, ref, egg!.id)!.portions.find((p) => p.name === '1 large')!;
  assert.equal(large.amount, 50);
  addEntry(db, ref, day, 'breakfast', egg!.id, { portionId: large.id, quantity: 2, amount: 100 });

  const [oats] = usdaFoods(ref, 'oatmeal');
  const oatsEntry = addEntry(db, ref, day, 'breakfast', oats!.id, { portionId: null, quantity: 234, amount: 234 });

  const entries = getEntries(db, day);
  assert.equal(entries.length, 2);
  assert.equal(entries[0]!.portion, '1 large');
  const totals = addTotals(entries);
  near(totals.kcal.amount, 155 + 71 * 2.34);
  near(totals.protein.amount, 12.6 + 2.5 * 2.34);
  assert.equal(totals.kcal.atLeast, false);

  // The database's own daily total, used by later stages, has to agree.
  const view = db.getFirstSync<{ kcal: number; protein_g: number }>(
    'SELECT * FROM v_day_food WHERE log_date = ?',
    day,
  )!;
  near(view.kcal, totals.kcal.amount);
  near(view.protein_g, totals.protein.amount);

  // The copy matches the original, nutrient for nutrient.
  const copied = getFood(db, ref, egg!.id)!;
  assert.deepEqual(copied.per100, { kcal: 155, protein: 12.6, carbs: 1.1, fibre: 0, fat: 10.6, partial: null });
  assert.equal(copied.portions.length, 5);
  assert.deepEqual(scaleMacros(copied.per100, 50).kcal, 77.5);

  changeEntry(db, oatsEntry, 'snacks', { portionId: null, quantity: 100, amount: 100 });
  near(getEntries(db, day)[1]!.kcal, 71);
  assert.equal(getEntries(db, day)[1]!.mealId, 'snacks');
  assert.deepEqual(lastAmount(db, oats!.id), { portionId: null, quantity: 100, amount: 100 });

  removeEntry(db, oatsEntry);
  assert.equal(getEntries(db, day).length, 1);
  assert.deepEqual(
    recentFoods(db).map((food) => food.id),
    [egg!.id],
  );
  assert.equal(getEntries(db, '2026-12-26').length, 0);
});

test('plain ingredients keep their extra nutrients', () => {
  const { db, ref } = phone();
  const oil = usdaFoods(ref, 'oil olive salad')[0]!;
  const egg = usdaFoods(ref, 'egg hard boiled')[0]!;
  for (const food of [oil, egg]) {
    addEntry(db, ref, day, 'lunch', food.id, { portionId: `${food.id}:0`, quantity: 1, amount: 13.5 });
  }
  const leucine = db.getAllSync<{ food_id: string; per_100: number }>(
    'SELECT food_id, per_100 FROM food_nutrient WHERE nutrient_id = 504',
  );
  assert.deepEqual(leucine, [{ food_id: egg.id, per_100: 1.086 }]);
});

test('a missing value makes a total "at least", never a quiet zero', () => {
  const known = { kcal: 100, protein: 10, carbs: 5, fibre: 1, fat: 2 };
  const totals = addTotals([known, { ...known, protein: null }]);
  assert.deepEqual(totals.protein, { amount: 10, atLeast: true });
  assert.deepEqual(totals.kcal, { amount: 200, atLeast: false });
  assert.equal(scaleMacros({ ...known, fat: null }, 50).fat, null);
});

test('net carbs leave out the fibre', () => {
  const oats = { kcal: 71, protein: 2.5, carbs: 12, fibre: 1.7, fat: 1.5 };
  const noFibreValue = { ...oats, fibre: null };
  near(addTotals([oats, oats]).carbs.amount, 24);
  near(addTotals([oats, oats], true).carbs.amount, 20.6);
  near(addTotals([oats, noFibreValue], true).carbs.amount, 22.3);
  assert.equal(addTotals([{ ...oats, carbs: null }], true).carbs.atLeast, true);
});

test('a new target counts from the day it was set', () => {
  const { db } = phone();
  assert.equal(getTargets(db, day), null);
  const first = { kcal: 2987, protein: 187, carbs: 336, fat: 99.6 };
  setTargets(db, '2026-12-20', first);
  assert.deepEqual(getTargets(db, '2026-12-20'), first);
  assert.deepEqual(getTargets(db, '2027-06-01'), first);
  assert.deepEqual(getTargets(db, '2026-12-01'), first, 'days before the first target are shown with it');

  const second = { ...first, kcal: 3200 };
  setTargets(db, day, { ...first, kcal: 3100 });
  setTargets(db, day, second); // changed again on the same day
  assert.deepEqual(getTargets(db, day), second);
  assert.deepEqual(getTargets(db, '2026-12-26'), first, 'older days keep theirs');

  setTargets(db, '2027-01-05', null);
  assert.equal(getTargets(db, '2027-01-05'), null);
  assert.deepEqual(getTargets(db, '2027-01-04'), second);
  assert.equal(
    db.getFirstSync<{ n: number }>('SELECT count(*) AS n FROM nutrient_target WHERE deleted_at IS NULL')!.n,
    12,
  );
});

test('macros convert between grams and percent, and have a sensible start', () => {
  const percent = { protein: 25, carbs: 45, fat: 30 };
  const grams = toGrams(percent, 2987.3);
  near(grams.protein, 186.71);
  near(grams.carbs, 336.07);
  near(grams.fat, 99.58);
  near(macroKcal(grams), 2987.3);
  assert.deepEqual(Object.values(toPercent(grams, 2987.3)).map(Math.round), [25, 45, 30]);
  assert.deepEqual(suggestMacros(3000, 80), { protein: 128, fat: 100, carbs: 397 });
  assert.equal(suggestMacros(2000, null).protein, 125);
  assert.ok(suggestMacros(1500, 150).protein <= 132, 'never most of the energy');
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

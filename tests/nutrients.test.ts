import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { addEntry } from '../src/db/diary.ts';
import {
  allNutrients,
  dayNeeds,
  daysToAverage,
  foodNutrients,
  foodsRichIn,
  nutrientByDay,
  nutrientSources,
  nutrientsOn,
  setNeed,
} from '../src/db/nutrients.ts';
import { insertFood } from '../src/db/own-foods.ts';
import { saveBody } from '../src/db/profile.ts';
import { migrations } from '../src/db/schema.ts';
import { getTargets, setTargets, targetHistory } from '../src/db/targets.ts';
import type { Db } from '../src/db/types.ts';
import { addDays, today } from '../src/lib/dates.ts';
import { labelLines, moreLabelLines } from '../src/lib/label.ts';
import { nutrientParts } from '../src/lib/nutrient-names.ts';
import { needsFor, usualNeed } from '../src/lib/nutrient-needs.ts';
import { emptyDatabase, freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));
const grams = (amount: number) => ({ portionId: null, quantity: amount, amount });
const makeFood = (db: Db, name: string, per100: [number, number][]) =>
  insertFood(db, {
    kind: 'custom',
    name,
    brand: null,
    barcode: null,
    unit: 'g',
    source: 'user',
    serving: null,
    per100: new Map([[208, 100], ...per100]),
  });

test('what someone needs goes by sex and age', () => {
  const him = needsFor('male', 28);
  assert.deepEqual(him.get(291), { min: 38, max: null }, 'fiber');
  assert.deepEqual(him.get(303), { min: 8, max: 45 }, 'iron');
  assert.deepEqual(him.get(307), { min: null, max: 2300 }, 'sodium only has a limit');
  assert.deepEqual(him.get(304), { min: 400, max: null }, 'the limit for magnesium is for pills');
  assert.equal(needsFor('male', 31).get(304)!.min, 420);

  const her = needsFor('female', 50);
  assert.deepEqual([her.get(303)!.min, needsFor('female', 51).get(303)!.min], [18, 8]);
  assert.deepEqual([her.get(301)!.max, needsFor('female', 51).get(301)!.max], [2500, 2000]);
  assert.deepEqual([needsFor('female', 70).get(328)!.min, needsFor('female', 71).get(328)!.min], [15, 20]);

  assert.deepEqual([needsFor(null, 28).get(303)!.min, needsFor(null, 28).get(306)!.min], [18, 3400], 'the higher one');
  assert.equal(needsFor('male', 18).size, 0);
  assert.equal(needsFor('male', null).size, 0);
});

test('a day of food adds up, and says when there’s more', () => {
  const { db, ref } = phone();
  const day = '2026-12-20';
  const beans = makeFood(db, 'Beans', [[291, 8], [303, 2]]); // prettier-ignore
  const bread = makeFood(db, 'Bread', [[291, 6], [303, 0]]); // prettier-ignore
  const soup = makeFood(db, 'Soup', []);
  addEntry(db, ref, day, 'lunch', beans, grams(200));
  addEntry(db, ref, day, 'lunch', bread, grams(50));
  assert.deepEqual(nutrientsOn(db, [day]).get(291), { amount: 19, atLeast: false });
  assert.equal(nutrientsOn(db, [day]).get(401), undefined, 'unknown, which isn’t zero');

  addEntry(db, ref, day, 'dinner', soup, grams(300));
  assert.deepEqual(nutrientsOn(db, [day]).get(291), { amount: 19, atLeast: true });
  assert.deepEqual(
    nutrientSources(db, day, 303).map(({ name, amount }) => [name, amount]),
    [['Beans', 4], ['Bread', 0], ['Soup', null]],
  ); // prettier-ignore

  addEntry(db, ref, addDays(day, 1), 'lunch', beans, grams(100));
  assert.equal(nutrientsOn(db, [day, addDays(day, 1)]).get(291)!.amount, (19 + 8) / 2, 'a day on average');
  assert.deepEqual(nutrientByDay(db, 291, addDays(day, -7), addDays(day, 7)), [
    { day, amount: 19 },
    { day: addDays(day, 1), amount: 8 },
  ]);
  assert.equal(nutrientsOn(db, []).size, 0);
});

test('averages go by whole days', () => {
  const { db, ref } = phone();
  const meal = makeFood(db, 'Meal', []);
  const now = today();
  for (let i = 0; i <= 9; i++) addEntry(db, ref, addDays(now, -i), 'lunch', meal, grams(2000));
  const days = daysToAverage(db, now, 7);
  assert.deepEqual([days.length, days[0], days.at(-1)], [7, addDays(now, -7), addDays(now, -1)], 'not today');
  const earlier = daysToAverage(db, addDays(now, -2), 7);
  assert.deepEqual([earlier.length, earlier[0], earlier.at(-1)], [7, addDays(now, -8), addDays(now, -2)]);
});

test('targets are the usual ones, until you set your own', () => {
  const { db } = phone();
  const [before, day, later] = ['2026-12-19', '2026-12-20', '2026-12-25'];
  assert.equal(dayNeeds(db, day).size, 0, 'nothing is known about you yet');
  saveBody(db, { sex: 'male', age: 28, heightCm: 185 });
  setTargets(db, before, { kcal: 2700, protein: 150, carbs: 300, fat: 100 });
  assert.deepEqual(dayNeeds(db, day).get(203), { min: 150, max: null, isOwn: true });
  assert.deepEqual(dayNeeds(db, day).get(606), { min: null, max: 30, isOwn: false }, 'a tenth of the calories');
  assert.deepEqual(dayNeeds(db, day).get(401), { min: 90, max: 2000, isOwn: false });

  setNeed(db, day, 401, { min: 200, max: null });
  assert.deepEqual(dayNeeds(db, before).get(401), { min: 90, max: 2000, isOwn: false }, 'days gone by keep theirs');
  assert.deepEqual(dayNeeds(db, later).get(401), { min: 200, max: null, isOwn: true });
  setNeed(db, day, 401, { min: null, max: 500 });
  assert.deepEqual(dayNeeds(db, later).get(401), { min: null, max: 500, isOwn: true });
  setNeed(db, day, 401, { min: null, max: null });
  assert.deepEqual(dayNeeds(db, later).get(401), { min: null, max: null, isOwn: true }, 'none at all');
  setNeed(db, later, 401, null);
  assert.deepEqual(dayNeeds(db, day).get(401), { min: 90, max: 2000, isOwn: false });

  // The calories and macros don't notice.
  setNeed(db, later, 291, { min: 50, max: null });
  assert.equal(targetHistory(db).length, 1);
  assert.equal(getTargets(db, later)!.kcal, 2700);
  setTargets(db, later, { kcal: 3000, protein: 150, carbs: 300, fat: 100 });
  assert.equal(dayNeeds(db, later).get(291)!.min, 50);
});

test('every nutrient on the pages is one the app keeps', () => {
  const { db } = phone();
  const known = new Map(allNutrients(db).map((one) => [one.code, one]));
  const listed = nutrientParts.flatMap(({ codes }) => codes);
  assert.equal(new Set(listed).size, listed.length);
  for (const code of listed) assert.ok(known.has(code), String(code));
  for (const { code, unit } of [...labelLines, ...moreLabelLines]) {
    assert.equal(known.get(code)?.unit.replace('ug', 'mcg'), unit, String(code));
  }
  assert.match(usualNeed(301), /National Academies/);
  assert.match(usualNeed(269), /no usual target/);
});

test('foods with a lot of something, and what’s in one', () => {
  const { db, ref } = phone();
  const rich = foodsRichIn(ref, 291, 2);
  assert.ok(rich.length > 0);
  for (const { amount, kcal } of rich) assert.ok(amount >= 2 && kcal <= 500);
  const banana = foodNutrients(db, ref, 'fdc:2700017');
  assert.deepEqual(banana.get(291), { amount: 1.7, atLeast: false });
  addEntry(db, ref, today(), 'lunch', 'fdc:2700017', grams(100));
  assert.deepEqual(foodNutrients(db, ref, 'fdc:2700017').get(291), { amount: 1.7, atLeast: false }, 'its own copy');
  assert.equal(foodNutrients(db, ref, 'nothing').size, 0);
});

test('an update takes over nutrients that a food brought along', () => {
  const db = emptyDatabase();
  migrations.slice(0, 7).forEach((step) => db.execSync(step));
  db.runSync(
    "INSERT INTO nutrient (id, name, unit, category, position) VALUES (605, 'Fatty acids, total trans', 'g', 'other', 1605)",
  );
  db.runSync("INSERT INTO food (id, kind, name, source) VALUES ('a', 'custom', 'Donut', 'user')");
  db.runSync("INSERT INTO food_nutrient (food_id, nutrient_id, per_100) VALUES ('a', 605, 0.4)");
  db.execSync(migrations[7]!);
  assert.deepEqual(db.getFirstSync('SELECT name, category FROM nutrient WHERE id = 605'), {
    name: 'Trans fat',
    category: 'fat',
  });
  assert.equal(db.getAllSync('SELECT * FROM nutrient WHERE id IN (315, 410, 539, 605)').length, 4);
  assert.deepEqual(db.getFirstSync('SELECT per_100 FROM food_nutrient'), { per_100: 0.4 });
});

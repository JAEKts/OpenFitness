import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { getEntries } from '../src/db/diary.ts';
import { importFood, planFood } from '../src/db/import-food.ts';
import { getSettings } from '../src/db/settings.ts';
import type { Db } from '../src/db/types.ts';
import { addWater, waterOn } from '../src/db/water.ts';
import { foodsOf, isServings, readServings, sizeOf, waterIn } from '../src/lib/cronometer.ts';
import { fixture, freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));

const file = fixture('cronometer.csv').trimEnd();
const [header] = file.split('\r\n') as [string];

const totals = (db: Db, day: string) =>
  db.getFirstSync<{ kcal: number; protein: number }>(
    `SELECT sum(CASE n.nutrient_id WHEN 208 THEN n.per_100 * d.amount / 100 END) AS kcal,
            sum(CASE n.nutrient_id WHEN 203 THEN n.per_100 * d.amount / 100 END) AS protein
     FROM diary_entry d JOIN food_nutrient n ON n.food_id = d.food_id WHERE d.log_date = ? AND d.deleted_at IS NULL`,
    day,
  )!;

test('Cronometer’s foods, with what was in them', () => {
  assert.ok(isServings(`\uFEFF${file}`));
  assert.ok(!isServings('title,start_time'));
  const read = readServings(file);
  assert.equal(read.length, 8);
  const [oats, chicken] = read;
  assert.deepEqual(
    [oats!.day, oats!.time, oats!.meal, oats!.count, oats!.measure],
    ['2026-03-02', '08:15', 'Breakfast', 80, 'g'],
  );
  assert.equal(chicken!.measure, 'cup, chopped');
  assert.equal(chicken!.nutrients.get(328), 1, '40 IU of vitamin D is a microgram');
  assert.equal(chicken!.nutrients.get(418), 0.7);
  assert.ok(!chicken!.nutrients.has(320), 'and nobody can tell for vitamin A');
  assert.equal(read[3]!.nutrients.has(418), false, 'an empty field is unknown, not zero');
  assert.throws(() => readServings('a,b\n1,2'), /isn’t the file/);
});

test('how much a measure is', () => {
  assert.deepEqual(sizeOf('oz'), { amount: 28.349523125, unit: 'g', isPlain: true });
  assert.deepEqual(sizeOf('bar - 60 g'), { amount: 60, unit: 'g', isPlain: false });
  assert.deepEqual(sizeOf('bottle, 355ml'), { amount: 355, unit: 'ml', isPlain: false });
  assert.equal(sizeOf('cup, chopped'), null);
});

test('a cup gets its weight from the calories, and what has no weight goes by the serving', () => {
  const foods = foodsOf(readServings(file));
  const chicken = foods.find(({ name }) => name.startsWith('Chicken'))!;
  assert.equal(chicken.unit, 'g');
  assert.deepEqual(chicken.portions, [{ name: '1 cup, chopped', amount: 140 }]);
  assert.deepEqual(
    chicken.entries.map(({ quantity, amount }) => [quantity, Math.round(amount)]).sort(),
    [
      [1.5, 210],
      [100, 100],
    ].sort(),
  );
  const hotDog = foods.find(({ name }) => name.startsWith('Costco'))!;
  assert.deepEqual(
    [hotDog.unit, hotDog.portions, hotDog.per100.get(208)],
    ['serving', [{ name: '1 full serving', amount: 1 }], 58000],
  );
  const bar = foods.find(({ name }) => name === 'Protein Bar')!;
  assert.deepEqual([bar.unit, bar.portions, bar.per100.get(208)], ['g', [{ name: '1 bar', amount: 60 }], 350]);
});

test('importing keeps every day’s total, and twice adds nothing', () => {
  const { db } = phone();
  const read = readServings(file);
  const plan = planFood(db, read);
  assert.deepEqual([plan.fresh.length, plan.firstDay, plan.lastDay, plan.taken], [8, '2026-03-02', '2026-03-03', []]);
  assert.equal(importFood(db, read), 8);
  assert.equal(Math.round(totals(db, '2026-03-02').kcal * 10), 13945);
  assert.equal(Math.round(totals(db, '2026-03-03').kcal), 513);
  assert.equal(importFood(db, read), 0);
  assert.equal(planFood(db, read).known, 8);

  const day = getEntries(db, '2026-03-03');
  assert.equal(day.filter(({ mealId }) => mealId === 'breakfast').length, 2, 'the same food twice is two of them');
  assert.equal(day.filter(({ mealId }) => mealId === 'later').length, 1, 'without a meal, it waits for one');
  assert.equal(db.getFirstSync<{ n: number }>('SELECT count(*) AS n FROM food')!.n, 4);
});

test('water goes with the water, and shows on Today from then on', () => {
  const { db } = phone();
  const row = (name: string, amount: string, water: string, sodium: string, c = '0.00') =>
    `2026-03-04,9:30 AM,Uncategorized,"${name}",${amount},0.00,${water},${sodium},${c}`;
  const read = readServings(
    [
      'Day,Time,Group,Food Name,Amount,Energy (kcal),Water (g),Sodium (mg),Vitamin C (mg)',
      row('Tap Water', '8.00 fl oz', '236.59', '9.46'),
      row('Water, Bottled', '2.00 cup', '473.18', '0.00'),
      row('Vitamin Water, Zero', '500.00 ml', '500.00', '0.00', '60.00'),
      row('Watermelon Gum', '1.00 piece', '0.00', '0.00'),
    ].join('\n'),
  );
  assert.deepEqual(
    read.map((entry) => waterIn(entry)?.toFixed(1)),
    ['236.6', '473.2', undefined, undefined],
  );
  assert.equal(importFood(db, read), 4);
  assert.equal(Math.round(waterOn(db, '2026-03-04')), 710);
  assert.equal(getEntries(db, '2026-03-04').length, 2);
  assert.equal(getSettings(db).todayParts, 'nutrients,water,meals,workout,weight,note');
  assert.equal(planFood(db, read).known, 4);
  assert.equal(importFood(db, read), 0);

  // On a day with water of its own, it would count twice.
  const other = phone().db;
  addWater(other, '2026-03-04', 250);
  assert.equal(importFood(other, read), 2);
  assert.equal(waterOn(other, '2026-03-04'), 250);
});

test('a day that was logged here already stays the way it is', () => {
  const { db } = phone();
  importFood(db, readServings([header, ...file.split('\r\n').slice(1, 2)].join('\n')));
  db.runSync(
    `INSERT INTO diary_entry (id, log_date, meal_id, food_id, quantity, amount, logged_at)
     SELECT 'own', '2026-03-03', 'lunch', id, 100, 100, '2026-03-03T12:00:00.000Z' FROM food`,
  );
  const plan = planFood(db, readServings(file));
  assert.deepEqual([plan.fresh.length, plan.known, plan.taken], [3, 1, ['2026-03-03']]);
});

test('a food that changed keeps its old numbers on the days before', () => {
  const { db } = phone();
  const row = (day: string, kcal: number) =>
    `${day},,Lunch,My Shake,300.00 ml,${kcal}.00,,,,30.00,2.00,5.00,30.00,28.00,`;
  importFood(db, readServings([header, row('2026-03-02', 285), row('2026-03-05', 330)].join('\n')));
  assert.equal(Math.round(totals(db, '2026-03-02').kcal), 285);
  assert.equal(Math.round(totals(db, '2026-03-05').kcal), 330);
  const shakes = db.getAllSync<{ kcal: number; old: number }>(
    `SELECT n.per_100 AS kcal, f.replaced_by IS NOT NULL AS old FROM food f
     JOIN food_nutrient n ON n.food_id = f.id AND n.nutrient_id = 208 ORDER BY kcal`,
  );
  assert.deepEqual(
    shakes.map(({ kcal, old }) => [Math.round(kcal), old]),
    [
      [95, 1],
      [110, 0],
    ],
  );
  // The next file has a newer one again
  importFood(db, readServings([header, row('2026-03-05', 330), row('2026-03-09', 390)].join('\n')));
  const now = db.getAllSync<{ id: string }>("SELECT id FROM food WHERE replaced_by IS NULL AND name = 'My Shake'");
  assert.equal(now.length, 1);
  assert.equal(Math.round(totals(db, '2026-03-05').kcal), 330);
});

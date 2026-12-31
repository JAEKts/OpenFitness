/**
 * Fills a phone's database with weeks of made-up food, weigh-ins and workouts, for trying the charts and
 * the four-week check. Restore the file in the app, under Settings.
 *
 *   node tests/demo-data.ts openfitness-demo.db [days]
 */
import { rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { saveWeighIn } from '../src/db/body.ts';
import { setKeyLift } from '../src/db/exercises.ts';
import { setGoal } from '../src/db/goals.ts';
import { endSetup, saveActivity, saveBody } from '../src/db/profile.ts';
import { setUp } from '../src/db/setup.ts';
import { setTargets } from '../src/db/targets.ts';
import { newId } from '../src/db/types.ts';
import { addDays, today } from '../src/lib/dates.ts';
import { suggestMacros } from '../src/lib/macros.ts';
import { wrap } from './helpers.ts';

const [, , path = 'openfitness-demo.db', length = '30'] = process.argv;
const days = Number(length);

/** Random numbers that come out the same every time. */
let seed = 11;
function random(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

// For each food, in 100 g: kcal, protein, carbs and fat, then fiber, saturated fat, sugar, cholesterol, sodium,
// potassium, calcium, iron and vitamin D. Not every label says all of it.
const foods = [
  ['Chicken and rice', 162, 12.5, 18, 4.2, 0.6, 1.1, 0.4, 38, 290, 170, 14, 0.9, 0.1],
  ['Greek yogurt with berries', 98, 8.6, 11, 2.4, 0.9, 1.4, 8.5, 9, 32, 140, 98, 0.1, 0],
  ['Protein shake', 88, 14, 5, 1.4, 0.8, 0.4, 3.2, 16, 120, 190, 210, 1.1, 1.2],
  ['Beef burrito', 214, 10.5, 23, 8.9, 2.4, 3.6, 1.2, 25, 490],
  ['Oatmeal with peanut butter', 176, 6.4, 21, 7.6, 3.1, 1.3, 4, 0, 60, 160, 25, 1.4],
  ['Pasta with meat sauce', 148, 7.8, 18.5, 4.9, 1.5, 1.8, 2.8, 16, 280, 210, 28, 1.4, 0],
  ['Trail mix', 484, 13.5, 45, 30, 5.2, 5.5, 26, 2, 130, 600, 90, 2.6, 0],
] as const;
const nutrients = [208, 203, 205, 204, 291, 606, 269, 601, 307, 306, 301, 303, 328];
const meals = ['breakfast', 'lunch', 'snacks', 'dinner', 'snacks'] as const;

// For each workout: the exercises, and what they start at in pounds.
const plans = {
  'Squat day': { 'Squat (Barbell)': 245, 'Bench Press (Barbell)': 185, 'Bent Over Row (Barbell)': 155 },
  'Deadlift day': { 'Deadlift (Barbell)': 295, 'Overhead Press (Barbell)': 115, 'Lat Pulldown (Cable)': 140 },
};
const keyLifts = ['Squat (Barbell)', 'Bench Press (Barbell)', 'Deadlift (Barbell)', 'Overhead Press (Barbell)'];

rmSync(path, { force: true });
const file = new DatabaseSync(path);
const db = wrap(file);
setUp(db, wrap(new DatabaseSync(new URL('../assets/reference.db', import.meta.url), { readOnly: true })), 'lb');

const exercise = (name: string) => db.getFirstSync<{ id: string }>('SELECT id FROM exercise WHERE name = ?', name)!.id;
const start = addDays(today(), -days);

db.withTransactionSync(() => {
  saveBody(db, { sex: 'male', age: 28, heightCm: 185 });
  saveActivity(db, 45, 4);
  endSetup(db);
  setGoal(db, start, 0.25);
  // Too high on purpose, so the four-week check has something to say.
  const target = 3400;
  setTargets(db, start, { kcal: target, ...suggestMacros(target, 90) }, 'auto');
  keyLifts.forEach((name) => setKeyLift(db, exercise(name), true));

  const menu = foods.map(([name, kcal, ...others]) => {
    const id = newId(db);
    db.runSync("INSERT INTO food (id, kind, name, source) VALUES (?, 'custom', ?, 'user')", id, name);
    [kcal, ...others].forEach((amount, i) =>
      db.runSync(
        'INSERT INTO food_nutrient (food_id, nutrient_id, per_100) VALUES (?, ?, ?)',
        id,
        nutrients[i]!,
        amount,
      ),
    );
    return { id, kcal };
  });

  let weight = 90;
  let swing = 0;
  let workouts = 0;
  for (let i = 0; i <= days; i++) {
    const day = addDays(start, i);
    const at = (time: string) => `${day}T${time}:00.000Z`;
    if (random() < 0.9) saveWeighIn(db, day, Math.round((weight + swing) * 22.0462) / 10, 'lb');

    const eaten = Math.max(1800, target * (1 + 0.15 * normal()));
    meals.forEach((meal, k) => {
      const food = menu[(i * 3 + k * 2) % menu.length]!;
      const grams = Math.round((eaten / meals.length / food.kcal) * 100);
      db.runSync(
        'INSERT INTO diary_entry (id, log_date, meal_id, food_id, quantity, amount, logged_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        newId(db),
        day,
        meal,
        food.id,
        grams,
        grams,
        at('12:00'),
      );
    });
    // On some days, only breakfast and lunch were logged. The app has to notice.
    if (i < days && random() >= 0.9) {
      db.runSync("DELETE FROM diary_entry WHERE log_date = ? AND meal_id IN ('dinner', 'snacks')", day);
    }

    if ([1, 2, 4, 6].includes(i % 7)) {
      const [name, lifts] = Object.entries(plans)[workouts++ % 2]!;
      const workout = newId(db);
      db.runSync(
        'INSERT INTO workout (id, name, log_date, started_at, finished_at) VALUES (?, ?, ?, ?, ?)',
        workout,
        name,
        day,
        at('17:00'),
        at('18:05'),
      );
      Object.entries(lifts).forEach(([lift, from], position) => {
        const row = newId(db);
        db.runSync(
          'INSERT INTO workout_exercise (id, workout_id, exercise_id, position) VALUES (?, ?, ?, ?)',
          row,
          workout,
          exercise(lift),
          position,
        );
        const load = Math.round((from * (1 + i / 900) * (1 + 0.012 * normal())) / 5) * 5;
        for (let set = 0; set < 3; set++) {
          db.runSync(
            `INSERT INTO workout_set (id, workout_exercise_id, position, weight, weight_unit, reps, completed_at)
             VALUES (?, ?, ?, ?, 'lb', ?, ?)`,
            newId(db),
            row,
            set,
            load,
            5 + Math.floor(random() * 3),
            at(`17:${10 + position * 15 + set * 3}`),
          );
        }
      });
    }
    weight += (eaten - 2870) / 7700;
    swing = 0.5 * swing + 0.5 * normal();
  }
});
file.close();
console.log(`${path} has ${days} days in it, up to today`);

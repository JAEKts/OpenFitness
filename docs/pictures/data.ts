/**
 * Makes up the twelve weeks that the README's pictures show: someone who gains a little weight on purpose,
 * lifts four times a week, and is halfway through today's food and workout.
 *
 *   node docs/pictures/data.ts openfitness-demo.db [reference.db]
 */
import { rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { saveWeighIn } from '../../src/db/body.ts';
import { finishCheck, getFinding } from '../../src/db/burn.ts';
import { addEntry } from '../../src/db/diary.ts';
import { setKeyLift } from '../../src/db/exercises.ts';
import { type Amount, getFood, keepFood, setFavorite } from '../../src/db/foods.ts';
import { setGoal } from '../../src/db/goals.ts';
import { insertFood } from '../../src/db/own-foods.ts';
import { endSetup, saveActivity, saveBody } from '../../src/db/profile.ts';
import { addIngredient, createRecipe, getRecipe, setCookedWeight, setServings } from '../../src/db/recipes.ts';
import { getExercises, tickSet } from '../../src/db/sets.ts';
import { setUp } from '../../src/db/setup.ts';
import { setTargets } from '../../src/db/targets.ts';
import { getTemplates, templateFromWorkout } from '../../src/db/templates.ts';
import { newId } from '../../src/db/types.ts';
import { startWorkout } from '../../src/db/workouts.ts';
import { addDays, today } from '../../src/lib/dates.ts';
import { suggestMacros } from '../../src/lib/macros.ts';
import { wrap } from '../../tests/helpers.ts';

const [, , path = 'openfitness-demo.db', list = new URL('../../assets/reference.db', import.meta.url).pathname] =
  process.argv;
const days = 84;
const now = today();
const start = addDays(now, -days);
const burn = 2650;
const target = { before: 2750, since: 2850 };

/** Random numbers that come out the same every time. */
let seed = 7;
function random(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

rmSync(path, { force: true });
const file = new DatabaseSync(path);
const db = wrap(file);
const ref = wrap(new DatabaseSync(list, { readOnly: true }));
setUp(db, ref, 'lb');

function usda(name: string): string {
  const row = ref.getFirstSync<{ id: number }>('SELECT id FROM food WHERE name = ?', name);
  if (!row) throw new Error(`USDA has no food called ${name}`);
  keepFood(db, ref, `fdc:${row.id}`);
  return `fdc:${row.id}`;
}
const grams = (amount: number): Amount => ({
  portionId: null,
  quantity: Math.round(amount),
  amount: Math.round(amount),
});
/** So many of the first portion that's called something like this, or grams if there's none. */
function some(food: string, name: RegExp, quantity: number, otherwise: number): Amount {
  const portion = getFood(db, ref, food)!.portions.find((one) => name.test(one.name));
  return portion ? { portionId: portion.id, quantity, amount: quantity * portion.amount } : grams(otherwise);
}
const kcal = (food: string, { amount }: Amount) => (getFood(db, ref, food)!.per100.kcal! * amount) / 100;

db.withTransactionSync(() => {
  saveBody(db, { sex: 'male', age: 34, heightCm: 178 });
  saveActivity(db, 45, 4);
  endSetup(db);
  setGoal(db, start, 0.25);
  setTargets(db, start, { kcal: target.before, ...suggestMacros(target.before, 78) }, 'auto');
  setTargets(db, addDays(now, -21), { kcal: target.since, ...suggestMacros(target.since, 79) }, 'auto');

  const oats = usda('Oats, raw');
  const milk = usda('Milk, whole');
  const banana = usda('Banana, raw');
  const egg = usda('Egg, whole, boiled or poached');
  const bread = usda('Bread, whole wheat');
  const avocado = usda('Avocado, raw');
  const apple = usda('Apple, raw');
  const yogurt = usda('Yogurt, Greek, low fat milk, plain');
  const berries = usda('Blueberries, raw');
  const almonds = usda('Almonds, unsalted');
  const salmon = usda('Fish, salmon, baked or broiled');
  const potato = usda('Potato, baked, peel eaten');
  const pasta = usda('Pasta, cooked');
  const beef = usda('Beef, ground');
  const shake = insertFood(db, {
    kind: 'custom',
    name: 'Protein shake',
    brand: null,
    barcode: null,
    unit: 'ml',
    source: 'user',
    serving: { name: '1 shaker', amount: 350 },
    per100: new Map([
      [208, 46],
      [203, 8.6],
      [205, 1.7],
      [204, 0.6],
    ]),
  });
  const chicken = createRecipe(db, 'Chicken and rice');
  const parts = [
    ['Chicken breast, grilled without sauce, skin not eaten', 600],
    ['Rice, white, cooked, no added fat', 900],
    ['Peppers, sweet, red, raw', 240],
    ['Olive oil', 40],
  ] as const;
  for (const [name, amount] of parts) addIngredient(db, ref, chicken, usda(name), grams(amount), start);
  setServings(db, chicken, 4, start);
  setCookedWeight(db, chicken, 1680, start);
  const dish = getRecipe(db, chicken)!.id;

  const lifts = {
    Push: [
      ['Bench Press (Barbell)', 165, 6],
      ['Overhead Press (Barbell)', 100, 6],
      ['Incline Bench Press (Dumbbell)', 50, 10],
      ['Triceps Pushdown (Cable)', 45, 12],
    ],
    Pull: [
      ['Deadlift (Barbell)', 255, 5],
      ['Lat Pulldown (Cable)', 120, 10],
      ['Seated Row (Cable)', 115, 10],
      ['Hammer Curl (Dumbbell)', 30, 12],
    ],
    Legs: [
      ['Squat (Barbell)', 215, 6],
      ['Romanian Deadlift (Barbell)', 165, 8],
      ['Leg Press', 290, 10],
      ['Standing Calf Raise (Machine)', 140, 12],
    ],
  } as const;
  const names = Object.keys(lifts) as (keyof typeof lifts)[];
  const exercise = (name: string) =>
    db.getFirstSync<{ id: string }>('SELECT id FROM exercise WHERE name = ?', name)!.id;
  for (const name of ['Squat (Barbell)', 'Bench Press (Barbell)', 'Deadlift (Barbell)', 'Overhead Press (Barbell)']) {
    setKeyLift(db, exercise(name), true);
  }

  let weight = 77.4;
  let swing = 0;
  let workouts = 0;
  const latest = new Map<string, string>();
  for (let i = 0; i <= days; i++) {
    const day = addDays(start, i);
    const isToday = i === days;
    if (random() < 0.88 || isToday) saveWeighIn(db, day, Math.round((weight + swing) * 22.0462) / 10, 'lb');

    const log = (meal: string, food: string, amount: Amount) => {
      addEntry(db, ref, day, meal, food, amount);
      return kcal(food, amount);
    };
    const breakfast = i % 3 === 0 && !isToday;
    let eaten = breakfast
      ? log('breakfast', egg, some(egg, /^1 (egg|large)/, 3, 150)) +
        log('breakfast', bread, some(bread, /slice/, 2, 60)) +
        log('breakfast', avocado, grams(70))
      : log('breakfast', oats, grams(80)) +
        log('breakfast', milk, some(milk, /^1 cup/, 1, 244)) +
        log('breakfast', banana, some(banana, /medium|^1 banana/, 1, 118));
    eaten += log('lunch', dish, some(dish, /serving/, 1, 420)) + log('lunch', apple, some(apple, /medium/, 1, 182));
    if (!isToday) {
      eaten += log('snacks', shake, some(shake, /shaker/, 1, 350)) + log('snacks', almonds, grams(30));
      if (i % 2 === 0) eaten += log('snacks', yogurt, grams(200)) + log('snacks', berries, grams(100));
      // Dinner makes up the difference, so the day comes out near the target.
      const goal = (i < days - 21 ? target.before : target.since) * (1 + 0.05 * normal());
      const rest = Math.max(500, goal - eaten);
      if (i % 2 === 0) {
        eaten += log('dinner', beef, grams(150));
        eaten += log('dinner', pasta, grams((Math.max(250, goal - eaten) / kcal(pasta, grams(100))) * 100));
      } else {
        eaten += log('dinner', salmon, grams(170));
        eaten += log(
          'dinner',
          potato,
          grams((Math.max(200, rest - kcal(salmon, grams(170))) / kcal(potato, grams(100))) * 100),
        );
      }
      // On a few days dinner was forgotten, so there's something to leave out.
      if (random() > 0.96) db.runSync("DELETE FROM diary_entry WHERE log_date = ? AND meal_id = 'dinner'", day);
    }
    weight += (eaten - burn) / 7700;
    swing = 0.5 * swing + 0.4 * normal();

    if (isToday || ![0, 1, 3, 5].includes(i % 7)) continue;
    const name = names[workouts++ % 3]!;
    const at = (minute: number) => new Date(Date.parse(`${day}T17:30:00`) + minute * 60_000).toISOString();
    const workout = newId(db);
    db.runSync(
      'INSERT INTO workout (id, name, log_date, started_at, finished_at) VALUES (?, ?, ?, ?, ?)',
      workout,
      name,
      day,
      at(0),
      at(54 + Math.round(random() * 14)),
    );
    latest.set(name, workout);
    lifts[name].forEach(([lift, from, reps], position) => {
      const row = newId(db);
      db.runSync(
        'INSERT INTO workout_exercise (id, workout_id, exercise_id, position) VALUES (?, ?, ?, ?)',
        row,
        workout,
        exercise(lift),
        position,
      );
      const load = Math.round((from * (1 + (0.13 * i) / days + 0.006 * normal())) / 5) * 5;
      for (let set = 0; set < 3; set++) {
        db.runSync(
          `INSERT INTO workout_set (id, workout_exercise_id, position, weight, weight_unit, reps, completed_at)
           VALUES (?, ?, ?, ?, 'lb', ?, ?)`,
          newId(db),
          row,
          set,
          load,
          Math.max(1, reps + (random() < 0.3 ? 1 : 0) - (set === 2 && random() < 0.4 ? 1 : 0)),
          at(4 + position * 13 + set * 4),
        );
      }
    });
  }

  for (const name of [...names].reverse()) templateFromWorkout(db, latest.get(name)!, name);
  setFavorite(db, ref, dish, true);
  // The last check was three weeks ago, so Today doesn't ask for one yet.
  const checked = addDays(now, -21);
  finishCheck(db, checked, getFinding(db, checked)!, false);

  const push = getTemplates(db).find(({ name }) => name === 'Push')!;
  const running = startWorkout(db, now, 'Push', { holder: 'template', id: push.id });
  db.runSync(
    'UPDATE workout SET started_at = ? WHERE id = ?',
    new Date(Date.now() - 11 * 60_000).toISOString(),
    running,
  );
  const [bench] = getExercises(db, 'workout', running);
  tickSet(db, bench!.sets[0]!.id, true, { weight: 185, weightUnit: 'lb', reps: 7, distance_m: null, duration_s: null });
});
const finding = getFinding(db)!;
console.log(
  `Burn ${Math.round(finding.estimate.burn)}, target ${finding.target}, needs ${Math.round(finding.aim.kcal)}`,
);
file.exec('PRAGMA journal_mode = DELETE');
file.close();

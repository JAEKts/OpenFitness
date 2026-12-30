import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { saveWeighIn } from '../src/db/body.ts';
import { checkIsReady, finishCheck, getBurn, getFinding } from '../src/db/burn.ts';
import { getExercise, possibleKeyLifts, setKeyLift } from '../src/db/exercises.ts';
import { getGoalWithStart, setGoal } from '../src/db/goals.ts';
import { keepDay, loggedDays } from '../src/db/logged-days.ts';
import { saveActivity, saveBody } from '../src/db/profile.ts';
import {
  exerciseDays,
  firstDay,
  foodDays,
  keyLiftBests,
  setsByMuscle,
  trainingDays,
  weighIns,
} from '../src/db/progress.ts';
import { getTargets, hasOwnTargets, setTargets, targetHistory } from '../src/db/targets.ts';
import { type Db, newId } from '../src/db/types.ts';
import { addDays } from '../src/lib/dates.ts';
import { macroKcal, shiftMacros } from '../src/lib/macros.ts';
import { dateMarks } from '../src/lib/paths.ts';
import { type Facts, standsOut } from '../src/lib/stands-out.ts';
import { freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));

const start = '2026-03-02';
const on = (days: number) => addDays(start, days);

/** A food with 100 kcal, 10 g protein, 12 g carbs with 2 g fibre in them, and 1.5 g fat in every 100 g. */
function plainFood(db: Db): string {
  const id = newId(db);
  db.runSync("INSERT INTO food (id, kind, name, source) VALUES (?, 'custom', 'Plain', 'user')", id);
  for (const [nutrient, amount] of [
    [208, 100],
    [203, 10],
    [205, 12],
    [291, 2],
    [204, 1.5],
  ]) {
    db.runSync('INSERT INTO food_nutrient (food_id, nutrient_id, per_100) VALUES (?, ?, ?)', id, nutrient!, amount!);
  }
  return id;
}

function eat(db: Db, food: string, day: string, kcal: number) {
  db.runSync(
    `INSERT INTO diary_entry (id, log_date, meal_id, food_id, quantity, amount, logged_at)
     VALUES (?, ?, 'lunch', ?, ?, ?, ?)`,
    newId(db),
    day,
    food,
    kcal,
    kcal,
    `${day}T12:00:00.000Z`,
  );
}

/** Someone who eats 3,000 a day and gains what comes from burning 2,700. */
function logger(days: number) {
  const { db } = phone();
  saveBody(db, { sex: 'male', age: 28, heightCm: 185 });
  saveActivity(db, 45, 4);
  setGoal(db, start, 0.25);
  const food = plainFood(db);
  for (let i = 0; i < days; i++) {
    saveWeighIn(db, on(i), 90 + (i * 300) / 7700, 'kg');
    eat(db, food, on(i), 3000);
  }
  return { db, food };
}

test('the first check comes after four weeks, and then every four weeks', () => {
  const { db } = logger(70);
  setTargets(db, start, { kcal: 3400, protein: 144, carbs: 451, fat: 113 }, 'auto');
  assert.deepEqual(getBurn(db, on(20)).check, { on: on(28), foodDays: 20, weighIns: 21, ready: false });
  assert.equal(checkIsReady(db, on(27)), false);
  assert.equal(checkIsReady(db, on(28)), true);

  const finding = getFinding(db, on(28))!;
  assert.ok(finding.estimate.burn < finding.equation, 'it comes down from the equation towards the real 2,700');
  assert.equal(Math.round(finding.eaten), 3000);
  assert.ok(Math.abs(finding.weeklyKg! - (300 * 7) / 7700) < 0.001);
  assert.equal(finding.isOff, true);
  assert.equal(finding.target, 3400);

  finishCheck(db, on(28), finding, true);
  assert.equal(getTargets(db, on(28))!.kcal, finding.aim.kcal);
  assert.equal(getTargets(db, on(27))!.kcal, 3400, 'days gone by keep the target they had');
  assert.equal(hasOwnTargets(db, on(28)), false);
  assert.equal(checkIsReady(db, on(29)), false);
  assert.equal(getBurn(db, on(29)).check.on, on(56));
  assert.equal(checkIsReady(db, on(56)), true);

  const later = getFinding(db, on(69))!;
  assert.ok(Math.abs(later.estimate.burn - 2700) < 30, `${later.estimate.burn} should be about 2,700 by now`);
  assert.equal(later.aim.kcal, Math.round(later.estimate.burn / 10) * 10 + later.aim.change);
});

test('a check waits for enough days of food and weigh-ins, and leaves a target that fits alone', () => {
  const { db, food } = logger(70);
  for (let i = 32; i < 61; i++) if (i % 4 !== 0) db.runSync('DELETE FROM diary_entry WHERE log_date = ?', on(i));
  assert.deepEqual([getBurn(db, on(60)).check.foodDays, getBurn(db, on(60)).check.ready], [6, false]);
  for (let i = 33; i < 61; i += 4) eat(db, food, on(i), 3000);
  assert.equal(getBurn(db, on(60)).check.ready, true);

  const { aim } = getFinding(db, on(60))!;
  setTargets(db, on(60), { kcal: aim.kcal + 90, protein: 150, carbs: 300, fat: 100 });
  const close = getFinding(db, on(60))!;
  assert.equal(close.isOff, false);
  finishCheck(db, on(60), close, false);
  assert.equal(getTargets(db, on(61))!.kcal, aim.kcal + 90);
  assert.equal(checkIsReady(db, on(61)), false);
});

test('targets you typed in keep their protein when a check moves them', () => {
  const { db } = logger(40);
  setTargets(db, start, { kcal: 3600, protein: 200, carbs: 400, fat: 133 });
  const finding = getFinding(db, on(30))!;
  finishCheck(db, on(30), finding, true);
  const moved = getTargets(db, on(30))!;
  assert.equal(moved.protein, 200);
  assert.equal(moved.fat, 133);
  assert.ok(moved.carbs < 400 && Math.abs(macroKcal(moved) - finding.aim.kcal) < 10);
  assert.equal(hasOwnTargets(db, on(30)), true);
  assert.deepEqual(
    targetHistory(db).map(({ from, kcal }) => [from, kcal]),
    [
      [start, 3600],
      [on(30), finding.aim.kcal],
    ],
  );
  const low = shiftMacros({ kcal: 2000, protein: 200, carbs: 40, fat: 116 }, 1700);
  assert.deepEqual([low.protein, low.carbs, low.fat], [200, 0, 100], 'fat gives way once the carbs are gone');
});

test('every day of food counts by itself, except today and the odd ones', () => {
  const { db, food } = logger(30);
  const out = () => loggedDays(db, on(30)).flatMap(({ day, counts }) => (counts ? [] : day));
  assert.deepEqual(out(), []);
  assert.equal(loggedDays(db, on(29)).length, 29, 'the day itself isn’t over');

  // A forgotten dinner, and rice with a zero too many
  db.runSync('UPDATE diary_entry SET quantity = 1800, amount = 1800 WHERE log_date = ?', on(12));
  eat(db, food, on(20), 9000);
  // Still a normal day: a bit more or a bit less
  db.runSync('UPDATE diary_entry SET quantity = 2200, amount = 2200 WHERE log_date = ?', on(14));
  eat(db, food, on(15), 800);
  assert.deepEqual(out(), [on(12), on(20)]);
  const [low] = loggedDays(db, on(30)).filter(({ isOdd }) => isOdd);
  assert.deepEqual([Math.round(low!.kcal), Math.round(low!.usual!), low!.isKept], [1800, 3000, false]);
  assert.equal(
    getBurn(db, on(30)).check.foodDays,
    25,
    'the last four weeks have 27 days before today, without these 2',
  );

  keepDay(db, on(12), true);
  assert.deepEqual(out(), [on(20)], 'it was right after all');
  assert.equal(getBurn(db, on(30)).check.foodDays, 26);
  keepDay(db, on(12), false);
  assert.deepEqual(out(), [on(12), on(20)]);

  // It goes by the target, so eating more from the day that goes up isn't odd.
  setTargets(db, start, { kcal: 3000, protein: 150, carbs: 375, fat: 100 });
  setTargets(db, on(25), { kcal: 4300, protein: 150, carbs: 700, fat: 100 });
  for (let i = 25; i < 30; i++) eat(db, food, on(i), 1300);
  assert.deepEqual(out(), [on(12), on(20)]);
});

test('in the first week, there’s no telling what’s odd', () => {
  const { db, food } = logger(5);
  eat(db, food, on(6), 300);
  assert.ok(loggedDays(db, on(7)).every(({ counts, usual }) => counts && usual === null));
  eat(db, food, on(7), 3000);
  assert.deepEqual(
    loggedDays(db, on(8)).map(({ isOdd }) => isOdd),
    [false, false, false, false, false, true, false],
  );
});

test('without the setup, a weigh-in or a day of food, there’s nothing to check', () => {
  const { db } = phone();
  assert.deepEqual(getBurn(db, on(40)), {
    estimates: [],
    equation: null,
    check: { on: null, foodDays: 0, weighIns: 0, ready: false },
  });
  saveWeighIn(db, start, 200, 'lb');
  assert.equal(getBurn(db, on(40)).equation, null);
  assert.equal(getFinding(db, on(40)), null);
  assert.equal(checkIsReady(db, on(40)), false);
  saveBody(db, { sex: null, age: 40, heightCm: 170 });
  saveActivity(db, 20, 0);
  const { estimates, equation, check } = getBurn(db, on(40));
  assert.equal(estimates.length, 41);
  assert.ok(equation! > 1800);
  assert.equal(check.on, null, 'it needs a day of food to start counting');
  assert.equal(firstDay(db), start);
  assert.equal(getGoalWithStart(db), null);
});

test('the charts get each day’s food, with or without fiber in the carbs', () => {
  const { db, food } = logger(3);
  eat(db, food, on(2), 500);
  const counting = new Set(loggedDays(db, on(2)).map(({ day }) => day));
  const days = foodDays(db, on(1), on(9), false, counting).map((day) => ({ ...day, kcal: Math.round(day.kcal) }));
  assert.deepEqual(
    days.map(({ day, kcal, counts }) => [day, kcal, counts]),
    [
      [on(1), 3000, true],
      [on(2), 3500, false],
    ],
  );
  assert.equal(Math.round(days[0]!.protein), 300);
  assert.equal(Math.round(days[0]!.carbs), 360);
  assert.equal(Math.round(foodDays(db, on(1), on(1), true, counting)[0]!.carbs), 300);
  assert.equal(weighIns(db).length, 3);
});

test('workouts are counted by day, by muscle and by lift', () => {
  const { db } = phone();
  const exercise = (name: string) =>
    db.getFirstSync<{ id: string }>('SELECT id FROM exercise WHERE name = ?', name)!.id;
  const [squat, plank] = [exercise('Squat (Barbell)'), exercise('Plank')];
  const workout = (
    day: string,
    id: string,
    sets: [type: string, kg: number | null, reps: number | null][],
    done = true,
  ) => {
    const [w, row] = [newId(db), newId(db)];
    db.runSync(
      "INSERT INTO workout (id, name, log_date, started_at, finished_at) VALUES (?, 'Workout', ?, ?, ?)",
      w,
      day,
      `${day}T10:00:00.000Z`,
      done ? `${day}T11:00:00.000Z` : null,
    );
    db.runSync('INSERT INTO workout_exercise (id, workout_id, exercise_id, position) VALUES (?, ?, ?, 0)', row, w, id);
    sets.forEach(([type, kg, reps], i) =>
      db.runSync(
        `INSERT INTO workout_set (id, workout_exercise_id, position, set_type, weight, weight_unit, reps, duration_s, completed_at)
         VALUES (?, ?, ?, ?, ?, 'kg', ?, ?, '2026-03-02T10:00:00.000Z')`,
        newId(db),
        row,
        i,
        type,
        kg,
        reps,
        reps === null ? 60 : null,
      ),
    );
  };
  workout(on(0), squat, [
    ['warmup', 60, 5],
    ['normal', 100, 5],
    ['normal', 100, 6],
  ]);
  workout(on(0), plank, [['normal', null, null]]);
  workout(on(7), squat, [
    ['normal', 110, 3],
    ['normal', 80, 20],
  ]);

  assert.deepEqual(trainingDays(db, on(0), on(9)), [
    { day: on(0), workouts: 2, volumeKg: 1100 },
    { day: on(7), workouts: 1, volumeKg: 1930 },
  ]);
  const muscles = setsByMuscle(db, on(0), on(9));
  assert.deepEqual(muscles[0], { muscle: 'quadriceps', sets: 4 }, 'warm-ups don’t count');
  assert.ok(
    muscles.some(({ muscle, sets }) => muscle === 'glutes' && sets === 2),
    'and helping muscles count half',
  );

  assert.deepEqual(
    possibleKeyLifts(db).map(({ name, times, isKeyLift }) => [name, times, isKeyLift]),
    [['Squat (Barbell)', 2, 0]],
  );
  assert.deepEqual(keyLiftBests(db), []);
  setKeyLift(db, squat, true);
  assert.equal(getExercise(db, squat)!.isKeyLift, 1);
  assert.deepEqual(
    keyLiftBests(db).map(({ day, kg }) => [day, Math.round(kg)]),
    [
      [on(0), 120],
      [on(7), 121],
    ],
  );
  assert.deepEqual(
    exerciseDays(db, squat).map(({ day, heaviest, volume, mostReps }) => [day, heaviest, volume, mostReps]),
    [
      [on(0), 100, 1100, 6],
      [on(7), 110, 1930, 20],
    ],
  );
  assert.equal(exerciseDays(db, plank)[0]!.longest, 60);
});

test('one line says what stands out, and only what the numbers did', () => {
  const none: Facts = { pace: null, goal: null, lowProtein: null, strength: null };
  const say = (facts: Partial<Facts>) => standsOut({ ...none, ...facts });
  assert.equal(say({}), null);
  assert.equal(say({ pace: 0.6, goal: 0.25 }), 'Your weight is rising faster than your goal.');
  assert.equal(say({ pace: 0.1, goal: 0.5 }), 'Your weight is rising more slowly than your goal.');
  assert.equal(say({ pace: 0, goal: 0.25 }), 'Your weight is holding steady, and your goal is to gain.');
  assert.equal(say({ pace: -0.9, goal: -0.5 }), 'Your weight is falling faster than your goal.');
  assert.equal(say({ pace: 0.3, goal: -0.5 }), 'Your weight is rising, and your goal is to lose.');
  assert.equal(say({ pace: 0.3, goal: 0 }), 'Your weight is rising, and your goal is to keep it the same.');
  assert.equal(say({ pace: 0.3, goal: 0.25 }), 'Your weight is moving at your goal’s pace.');
  const short = { days: 5, of: 7 };
  assert.match(say({ pace: 0.3, goal: 0.25, lowProtein: short, strength: 4 })!, /protein target on 5 of your last 7/);
  assert.equal(say({ lowProtein: { days: 2, of: 3 }, strength: -2.6 }), 'Your key lifts are down 3% in four weeks.');
});

test('the dates under a chart fit its length', () => {
  const labels = (from: string, to: string) => dateMarks(from, to).map(({ day }) => day);
  assert.deepEqual(labels('2026-12-02', '2026-12-29'), ['2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29']);
  assert.deepEqual(labels('2026-09-30', '2026-12-29'), ['2026-10-01', '2026-11-01', '2026-12-01']);
  assert.equal(labels('2025-12-30', '2026-12-29').length, 4);
  assert.deepEqual(labels('2023-05-01', '2026-12-29'), ['2024-01-01', '2025-01-01', '2026-01-01']);
});

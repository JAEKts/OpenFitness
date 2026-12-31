import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { getGoal, setGoal } from '../src/db/goals.ts';
import { endSetup, getAbout, needsSetup, saveActivity, saveBody } from '../src/db/profile.ts';
import type { Db } from '../src/db/types.ts';
import { finishWorkout, startWorkout, usualWorkouts } from '../src/db/workouts.ts';
import { addDays, today } from '../src/lib/dates.ts';
import { type Answers, burnAtLevels, isAdult, isUnderweight, rates, walkKinds, workOut } from '../src/lib/needs.ts';
import { fromFeet, showHeight, toFeet } from '../src/lib/units.ts';
import { freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));

const someone: Answers = {
  sex: 'male',
  age: 30,
  heightCm: 180,
  weightKg: 80,
  walkMinutes: 45,
  workoutsWeek: 3,
  rate: 0.25,
};

test('the equations give what the report itself prints', () => {
  // From its Appendix M, for the middle of each age group: height in cm, weight in kg, and calories
  // when inactive, low active, active and very active.
  const printed = [
    ['male', 25, 176.1, 68.5, [2593, 2796, 2972, 3269]],
    ['male', 40, 175.9, 71, [2464, 2669, 2848, 3152]],
    ['male', 25, 176.1, 83.3, [2802, 3017, 3208, 3552]],
    ['male', 40, 176.9, 106.9, [2977, 3214, 3426, 3853]],
    ['female', 25, 162.8, 57.6, [2015, 2174, 2310, 2536]],
    ['female', 40, 162.9, 59.5, [1933, 2093, 2230, 2457]],
    ['female', 25, 162.8, 71.1, [2173, 2338, 2477, 2706]],
    ['female', 40, 162.5, 94.6, [2342, 2516, 2660, 2893]],
  ] as const;
  for (const [sex, age, heightCm, weightKg, expected] of printed)
    burnAtLevels(sex, { age, heightCm, weightKg }).forEach((kcal, i) =>
      assert.ok(Math.abs(kcal - expected[i]!) < 1.5, `${sex}, ${age}: ${kcal} should be ${expected[i]}`),
    );
});

test('the calculation, line by line', () => {
  // Inactive: 753.07 − 10.83 × 30 + 6.5 × 180 + 14.1 × 80 = 2,726. Low active: 2,946. Walking 45
  // minutes is 15 more than usual, and three workouts are 26 a day, so 41 of the 70 minutes between
  // the two: + 128. Gaining 0.2 kg a week takes 0.2 × 7,700 ÷ 7 = 220.
  assert.deepEqual(workOut(someone), {
    quiet: 2730,
    active: 120,
    burn: 2850,
    low: 2510,
    high: 3190,
    change: 220,
    kcal: 3070,
    held: null,
  });
  const quiet = { ...someone, walkMinutes: 20, workoutsWeek: 0 };
  assert.deepEqual([workOut(quiet).active, workOut(quiet).burn], [0, 2730]);
  assert.equal(workOut({ ...quiet, sex: 'female' }).quiet, 2340);
  assert.equal(workOut({ ...quiet, sex: null }).quiet, 2530, 'halfway between the two');
  assert.equal(workOut({ ...someone, rate: 0 }).kcal, 2850);
  assert.equal(workOut({ ...someone, rate: -0.5 }).change, -440);
});

test('more walking and more workouts never mean less, and the lines always add up', () => {
  for (const sex of ['male', 'female', null] as const)
    for (let age = 19; age <= 91; age += 9)
      for (let heightCm = 145; heightCm <= 205; heightCm += 7)
        for (let weightKg = 42; weightKg <= 160; weightKg += 13)
          for (const rate of Object.values(rates).flat()) {
            let before = 0;
            for (const { minutes } of walkKinds)
              for (const workoutsWeek of [0, 4]) {
                const needs = workOut({ sex, age, heightCm, weightKg, walkMinutes: minutes, workoutsWeek, rate });
                assert.equal(needs.quiet + needs.active, needs.burn);
                assert.equal(needs.burn + needs.change, needs.kcal);
                assert.equal(needs.kcal % 10, 0);
                if (workoutsWeek === 0) {
                  assert.ok(needs.burn >= before, `${sex} ${age} ${heightCm} ${weightKg} ${minutes}`);
                  before = needs.burn;
                } else assert.ok(needs.burn >= before);
                // Losing never goes under what's advised without a doctor.
                if (rate < 0) assert.ok(needs.kcal >= Math.min(needs.burn, sex === 'male' ? 1500 : 1200));
                else assert.equal(needs.held, null);
              }
          }
});

test('a goal that goes too low is held back', () => {
  const small: Answers = {
    sex: 'female',
    age: 60,
    heightCm: 152,
    weightKg: 62,
    walkMinutes: 20,
    workoutsWeek: 0,
    rate: -1,
  };
  const result = (answers: Answers) => {
    const { burn, change, kcal, held } = workOut(answers);
    return [burn, change, kcal, held];
  };
  assert.deepEqual(result(small), [1760, -560, 1200, 'advice']);
  assert.deepEqual(result({ ...small, rate: -0.5 }), [1760, -340, 1420, null]);
  assert.equal(workOut({ ...someone, rate: -1 }).held, null);
  // A body this size needs 2,200 at rest: 10 × 140 + 6.25 × 175 − 5 × 60 + 5.
  const large: Answers = { ...small, sex: 'male', heightCm: 175, weightKg: 140 };
  assert.deepEqual(result(large), [3210, -1010, 2200, 'rest']);
  // Someone who burns less than that already isn't told to eat more than they burn.
  assert.deepEqual(result({ ...small, age: 95, heightCm: 140, weightKg: 37.5 }), [1160, 0, 1160, 'advice']);
});

test('who the calculation and the losing goal are for', () => {
  assert.deepEqual([isAdult(18), isAdult(19)], [false, true]);
  assert.deepEqual([isUnderweight(53, 170), isUnderweight(54, 170)], [true, false]);
});

test('heights in feet and inches', () => {
  assert.deepEqual(toFeet(180.34), { feet: 5, inches: 11 });
  assert.deepEqual(toFeet(182), { feet: 6, inches: 0 }, 'never 5 ft 12 in');
  assert.ok(Math.abs(fromFeet(5, 11) - 180.34) < 0.001);
  assert.equal(showHeight(180.34, 'ft'), '5 ft 11 in');
  assert.equal(showHeight(180.34, 'cm'), '180 cm');
});

test('answers are kept, and the age moves on by itself', () => {
  const { db } = phone();
  assert.deepEqual(getAbout(db), { sex: null, age: null, heightCm: null, walkMinutes: null, workoutsWeek: null });
  saveBody(db, { sex: 'male', age: 32, heightCm: 180.34 });
  saveActivity(db, 45, 3);
  const about = { sex: 'male', age: 32, heightCm: 180.34, walkMinutes: 45, workoutsWeek: 3 };
  assert.deepEqual(getAbout(db), about);
  const [year, rest] = [Number(today().slice(0, 4)), today().slice(4)];
  assert.equal(getAbout(db, addDays(`${year + 1}${rest}`, -1)).age, 32);
  assert.equal(getAbout(db, `${year + 1}${rest}`).age, 33);

  // Answering again with the same age leaves the birthday where it was.
  db.runSync('UPDATE profile SET birth_date = ? WHERE id = 1', addDays(`${year - 32}${rest}`, -100));
  saveBody(db, { sex: null, age: 32, heightCm: 180 });
  assert.equal(
    db.getFirstSync<{ d: string }>('SELECT birth_date AS d FROM profile')!.d,
    addDays(`${year - 32}${rest}`, -100),
  );
  assert.equal(getAbout(db).sex, null);
});

test('the setup comes up until it is finished or skipped', () => {
  const { db } = phone();
  assert.equal(needsSetup(db), true);
  endSetup(db);
  assert.equal(needsSetup(db), false);
});

test('one goal at a time, with the earlier ones kept', () => {
  const { db } = phone();
  const all = () =>
    db
      .getAllSync<{ kind: string; ends: string | null }>(
        'SELECT kind, ends_on AS ends FROM goal WHERE deleted_at IS NULL ORDER BY starts_on',
      )
      .map(({ kind, ends }) => [kind, ends]);
  assert.equal(getGoal(db), null);
  setGoal(db, '2026-12-01', 0.25);
  setGoal(db, '2026-12-28', 0.25);
  assert.deepEqual(all(), [['gain', null]], 'the same goal just carries on');
  setGoal(db, '2026-12-28', -0.5);
  setGoal(db, '2026-12-28', 0);
  assert.deepEqual(getGoal(db), { kind: 'maintain', rate: 0 });
  assert.deepEqual(all(), [
    ['gain', '2026-12-28'],
    ['maintain', null],
  ]);
});

test('knows how often you train once the log goes back four weeks', () => {
  const { db } = phone();
  const day = '2026-12-28';
  const train = (db: Db, on: string) => finishWorkout(db, startWorkout(db, on, 'Push'));
  assert.equal(usualWorkouts(db, day), null);
  for (const daysAgo of [6, 8, 9]) train(db, addDays(day, -daysAgo));
  assert.equal(usualWorkouts(db, day), null, 'nine days say little about a normal week');
  for (let daysAgo = 1; daysAgo <= 40; daysAgo += 3) train(db, addDays(day, -daysAgo));
  assert.equal(usualWorkouts(db, day), 3, '13 workouts in 28 days');
});

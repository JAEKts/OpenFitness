import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { getGoal, setGoal } from '../src/db/goals.ts';
import { endSetup, getAbout, needsSetup, saveActivity, saveBody } from '../src/db/profile.ts';
import type { Db } from '../src/db/types.ts';
import { finishWorkout, startWorkout, usualWorkouts } from '../src/db/workouts.ts';
import { addDays, today } from '../src/lib/dates.ts';
import { type Answers, dayKinds, isAdult, isUnderweight, rates, workOut } from '../src/lib/needs.ts';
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
  dayFactor: 1.4,
  workoutsWeek: 3,
  rate: 0.25,
};

test('the calculation follows the published formula, line by line', () => {
  // At rest: 10 × 80 + 6.25 × 180 − 5 × 30 + 5 = 1,780. The day adds 40% of that. Three workouts add
  // 3 × 3 × 80 ÷ 7 = 103. Gaining 0.2 kg a week takes 0.2 × 7,700 ÷ 7 = 220.
  assert.deepEqual(workOut(someone), {
    rest: 1780,
    day: 710,
    workouts: 100,
    burn: 2590,
    change: 220,
    kcal: 2810,
    held: null,
  });
  assert.equal(workOut({ ...someone, sex: 'female' }).rest, 1610);
  assert.equal(workOut({ ...someone, sex: null }).rest, 1700, 'halfway between the two');
  assert.equal(workOut({ ...someone, rate: 0 }).kcal, 2590);
  assert.equal(workOut({ ...someone, rate: -0.5 }).change, -440);
});

test('the lines on the screen always add up', () => {
  for (const sex of ['male', 'female', null] as const)
    for (let age = 18; age <= 90; age += 9)
      for (let heightCm = 145; heightCm <= 205; heightCm += 7)
        for (let weightKg = 42; weightKg <= 160; weightKg += 13)
          for (const { factor } of dayKinds)
            for (const rate of Object.values(rates).flat()) {
              const needs = workOut({ sex, age, heightCm, weightKg, dayFactor: factor, workoutsWeek: 4, rate });
              assert.equal(needs.rest + needs.day + needs.workouts, needs.burn);
              assert.equal(needs.burn + needs.change, needs.kcal);
              assert.equal(needs.kcal % 10, 0);
              // Losing never goes under what the body needs at rest, or what's advised without a doctor.
              if (rate < 0)
                assert.ok(needs.kcal >= Math.min(needs.burn, Math.max(needs.rest, sex === 'male' ? 1500 : 1200)));
              if (rate >= 0) assert.equal(needs.held, null);
            }
});

test('a goal that goes too low is held back', () => {
  const small: Answers = {
    sex: 'female',
    age: 60,
    heightCm: 152,
    weightKg: 62,
    dayFactor: 1.4,
    workoutsWeek: 0,
    rate: -1,
  };
  const needs = workOut(small);
  assert.deepEqual([needs.burn, needs.kcal, needs.held], [1550, 1200, 'advice']);
  assert.deepEqual([workOut({ ...small, rate: -0.5 }).kcal, workOut({ ...small, rate: -0.5 }).held], [1210, null]);
  assert.equal(workOut({ ...someone, rate: -0.5 }).held, null);
  // Someone who burns less than that already isn't told to eat more than they burn.
  const smaller = workOut({ ...small, age: 85, heightCm: 150, weightKg: 42, rate: -0.5 });
  assert.deepEqual([smaller.burn, smaller.change, smaller.kcal, smaller.held], [1080, 0, 1080, 'advice']);
  assert.deepEqual([workOut({ ...someone, rate: -1 }).kcal, workOut({ ...someone, rate: -1 }).held], [1780, 'rest']);
});

test('who the calculation and the losing goal are for', () => {
  assert.deepEqual([isAdult(17), isAdult(18)], [false, true]);
  assert.deepEqual([isUnderweight(53, 170), isUnderweight(54, 170)], [true, false]);
});

test('heights in feet and inches', () => {
  assert.deepEqual(toFeet(180.34), { feet: 5, inches: 11 });
  assert.deepEqual(toFeet(182), { feet: 6, inches: 0 }, 'never 5 ft 12 in');
  assert.ok(Math.abs(fromFeet(5, 11) - 180.34) < 0.001);
  assert.equal(showHeight(180.34, 'lb'), '5 ft 11 in');
  assert.equal(showHeight(180.34, 'kg'), '180 cm');
});

test('answers are kept, and the age moves on by itself', () => {
  const { db } = phone();
  assert.deepEqual(getAbout(db), { sex: null, age: null, heightCm: null, dayFactor: null, workoutsWeek: null });
  saveBody(db, { sex: 'male', age: 32, heightCm: 180.34 });
  saveActivity(db, 1.4, 3);
  const about = { sex: 'male', age: 32, heightCm: 180.34, dayFactor: 1.4, workoutsWeek: 3 };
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

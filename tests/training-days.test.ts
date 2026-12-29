import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { migrations } from '../src/db/schema.ts';
import { setUp } from '../src/db/setup.ts';
import { getTargets, setTargets, targetHistory } from '../src/db/targets.ts';
import {
  getDayTargets,
  getTrainingPlan,
  setTrainingPlan,
  setTrains,
  targetsByDay,
  usualTrainingDays,
} from '../src/db/training-plan.ts';
import { finishWorkout, removeWorkout, startWorkout } from '../src/db/workouts.ts';
import { addDays } from '../src/lib/dates.ts';
import { macroKcal } from '../src/lib/macros.ts';
import { changeFor, guessWeekdays, isTooMuch, targetsFor, weekdayOf } from '../src/lib/training-days.ts';
import { emptyDatabase, freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));

const monday = '2026-12-28';
const [tuesday, wednesday, friday] = [1, 2, 4].map((days) => addDays(monday, days)) as [string, string, string];
const targets = { kcal: 2600, protein: 150, carbs: 310, fat: 84 };
/** Monday, Wednesday and Friday. */
const plan = { weekdays: [1, 3, 5], extra: 200 };
const week = [0, 1, 2, 3, 4, 5, 6].map((days) => addDays(monday, days));

test('weekdays match the calendar', () => {
  assert.equal(weekdayOf(monday), 1);
  assert.equal(weekdayOf('2026-12-27'), 0);
  assert.equal(weekdayOf('2027-01-02'), 6);
});

test('training days get more carbs, and the week adds up to the same', () => {
  assert.equal(changeFor(plan, true), 200);
  assert.equal(changeFor(plan, false), -150);
  assert.deepEqual(targetsFor(targets, plan, true), { kcal: 2800, protein: 150, carbs: 360, fat: 84 });
  const rest = targetsFor(targets, plan, false);
  assert.deepEqual([rest.kcal, rest.protein, rest.fat], [2450, 150, 84]);
  assert.ok(Math.abs(macroKcal(rest) - macroKcal(targets) + 150) <= 2);

  for (let days = 1; days <= 6; days++) {
    const each = { weekdays: Array.from({ length: days }, (_, i) => i), extra: 200 };
    const total = days * changeFor(each, true) + (7 - days) * changeFor(each, false);
    assert.ok(Math.abs(total) <= 35, `${days} days leave ${total} kcal over`);
  }
  assert.equal(changeFor({ weekdays: [], extra: 200 }, false), 0);
  assert.equal(isTooMuch(2600, plan), false);
  assert.equal(isTooMuch(2600, { weekdays: [1, 2, 3, 4, 5, 6], extra: 200 }), true, '1,200 off the one rest day');
});

test('a day has the targets of the plan, unless you or a workout say otherwise', () => {
  const { db } = phone();
  assert.deepEqual(getDayTargets(db, monday), { targets: null, trains: null });
  setTargets(db, monday, targets);
  assert.deepEqual(getDayTargets(db, monday), { targets, trains: null }, 'without a plan, every day is the same');

  setTrainingPlan(db, monday, plan);
  assert.deepEqual(getTrainingPlan(db, monday), plan);
  const kcal = (day: string) => getDayTargets(db, day).targets!.kcal;
  assert.deepEqual(week.map(kcal), [2800, 2450, 2800, 2450, 2800, 2450, 2450]);
  assert.equal(getTargets(db, tuesday)!.kcal, 2600, 'the average stays what you set');
  assert.equal(kcal(addDays(monday, -3)), 2600, 'days before the plan keep what they had');

  // A workout on a rest day makes it a training day, and deleting it makes it a rest day again.
  const workout = startWorkout(db, tuesday, 'Extra');
  assert.equal(getDayTargets(db, tuesday).trains, true);
  removeWorkout(db, workout);
  assert.equal(getDayTargets(db, tuesday).trains, false);

  // What you choose counts most.
  setTrains(db, wednesday, false);
  assert.deepEqual([kcal(wednesday), kcal(friday)], [2450, 2800]);
  setTrains(db, wednesday, true);
  assert.equal(kcal(wednesday), 2800);
});

test('a new plan counts from the day you make it', () => {
  const { db } = phone();
  setTargets(db, addDays(monday, -7), targets);
  setTrainingPlan(db, addDays(monday, -7), plan);
  setTrainingPlan(db, tuesday, { weekdays: [2], extra: 300 });
  assert.deepEqual(getTrainingPlan(db, monday), plan);
  assert.deepEqual(getTrainingPlan(db, tuesday), { weekdays: [2], extra: 300 });
  setTrainingPlan(db, tuesday, null);
  assert.equal(getTrainingPlan(db, friday), null);
  assert.deepEqual(getTrainingPlan(db, monday), plan, 'and turning it off leaves the days before alone');

  const line = targetsByDay(db, addDays(monday, -2), wednesday).map(({ kcal }) => kcal);
  assert.deepEqual(line, [2450, 2450, 2800, 2600, 2600]);
});

test('without a plan, the charts get only the days a target changed', () => {
  const { db } = phone();
  setTargets(db, monday, targets);
  setTargets(db, friday, { ...targets, kcal: 2700 });
  assert.deepEqual(targetsByDay(db, monday, friday), targetHistory(db));
  setTrainingPlan(db, monday, null);
  assert.equal(db.getFirstSync<{ n: number }>('SELECT count(*) AS n FROM training_plan')!.n, 0);
});

test('the days to start from are the ones you train on', () => {
  const { db } = phone();
  assert.deepEqual(usualTrainingDays(db, monday), [1, 3, 5], 'three a week until there’s more to go by');
  for (const day of [-21, -14, -7, -18, -11, -5].map((days) => addDays(monday, days))) {
    finishWorkout(db, startWorkout(db, day, 'Push'));
  }
  // Mondays three times and Thursdays twice. The one Wednesday is a stray.
  assert.deepEqual(usualTrainingDays(db, monday), [1, 4]);
  assert.deepEqual(guessWeekdays([], 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(guessWeekdays([], 0), [3]);
  assert.deepEqual(guessWeekdays([], 9), [1, 2, 3, 4, 5, 6], 'one day to rest is needed');
});

test('a database from before training days updates without a change to anything else', () => {
  const { ref } = phone();
  const db = emptyDatabase();
  migrations.slice(0, 5).forEach((step) => db.execSync(step));
  db.execSync('PRAGMA user_version = 5');
  setUp(db, ref, 'lb');
  setTargets(db, monday, targets);
  setTrainingPlan(db, monday, plan);
  assert.equal(getDayTargets(db, monday).targets!.kcal, 2800);
  assert.throws(() => setTrainingPlan(db, 'tomorrow', plan), /CHECK/);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readExercises } from '../scripts/build-reference.ts';
import { addDays, dayLabel, mealForHour, toDay, workoutName } from '../src/lib/dates.ts';
import { everyday, searchExercises } from '../src/lib/exercise-search.ts';
import { editNumber, readClock, readNumber, showClock, showNumber } from '../src/lib/numbers.ts';
import { amountText, stepQuantity } from '../src/lib/portions.ts';
import { oneRepMax, showSet, summarise } from '../src/lib/set-summary.ts';
import { groups, isIn } from '../src/lib/muscles.ts';
import { plain, singular, stem } from '../src/lib/text.ts';
import { missingFrom, type Tracking } from '../src/lib/tracking.ts';
import { convertWeight, fromMetres, showWeight, toMetres, unitForRegion } from '../src/lib/units.ts';

test('days step over month ends, leap days and clock changes', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2026-03-08', 1), '2026-03-09'); // clocks change in the US
  assert.equal(addDays('2026-03-29', -1), '2026-03-28'); // clocks change in Europe
  assert.equal(toDay(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('days are named the way people say them', () => {
  assert.equal(dayLabel('2026-12-27', '2026-12-27'), 'Today');
  assert.equal(dayLabel('2026-12-26', '2026-12-27'), 'Yesterday');
  assert.match(dayLabel('2026-12-20', '2026-12-27'), /20/);
  assert.match(dayLabel('2025-12-20', '2026-12-27'), /2025/);
});

test('names and meals follow the clock', () => {
  assert.equal(workoutName(new Date(2026, 0, 1, 18)), 'Evening workout');
  assert.equal(workoutName(new Date(2026, 0, 1, 2)), 'Night workout');
  assert.equal(mealForHour(7), 'breakfast');
  assert.equal(mealForHour(16), 'snacks');
});

test('typed numbers work with either decimal mark, and half-typed ones wait', () => {
  assert.equal(readNumber('62.5'), 62.5);
  assert.equal(readNumber('62,5'), 62.5);
  assert.equal(readNumber('62.'), 62);
  assert.equal(readNumber('.5'), 0.5);
  assert.equal(readNumber('  '), null);
  assert.equal(readNumber('-'), undefined);
  assert.equal(readNumber('1.2.3'), undefined);
});

test('numbers show without noise', () => {
  assert.equal(showNumber(1842.4), '1,842');
  assert.equal(showNumber(82.4, 1), '82.4');
  assert.equal(showNumber(82, 1), '82');
  assert.equal(editNumber(1234.567), '1234.57');
  assert.equal(editNumber(null), '');
});

test('digits fill a clock from the right', () => {
  assert.equal(readClock('45'), 45);
  assert.equal(readClock('130'), 90);
  assert.equal(readClock('1:30'), 90);
  assert.equal(readClock('2000'), 1200);
  assert.equal(readClock(''), null);
  assert.equal(showClock(90), '1:30');
  assert.equal(showClock(3725), '1:02:05');
  assert.equal(readClock(showClock(3725)), 3725);
});

test('weights and distances convert, and stay put when the unit is the same', () => {
  assert.equal(convertWeight(45, 'lb', 'lb'), 45);
  assert.equal(showWeight(45, 'lb', 'kg'), '20.4 kg');
  assert.equal(showWeight(100, 'kg', 'lb'), '220.5 lb');
  assert.equal(toMetres(5, 'kg'), 5000);
  assert.ok(Math.abs(fromMetres(toMetres(3.1, 'lb'), 'lb') - 3.1) < 1e-9);
  assert.deepEqual(
    ['us', 'uk', 'metric', null].map((system) => unitForRegion(system)),
    ['lb', 'kg', 'kg', 'kg'],
  );
  assert.equal(unitForRegion(null, 'US'), 'lb');
  assert.equal(unitForRegion('metric', 'US'), 'kg', 'the phone’s own setting wins');
});

test('words match their plurals', () => {
  assert.equal(plain('Crème fraîche, 30%'), 'creme fraiche 30');
  assert.equal(plain('Captain’s Chair – [2×½]'), 'captain s chair 2');
  assert.equal(plain('Жим лёжа (штанга)'), 'жим лежа штанга', 'other alphabets keep their letters');
  assert.deepEqual(['eggs', 'tomatoes', 'berries', 'hummus', 'swiss', 'oats'].map(singular), [
    'egg',
    'tomato',
    'berry',
    'hummus',
    'swiss',
    'oat',
  ]);
  assert.equal(stem('berries'), 'berr');
});

test('a set says what is missing before it can be ticked', () => {
  const empty = { weight: null, reps: null, distance_m: null, duration_s: null };
  assert.match(missingFrom('weight_reps', empty)!, /weight and reps/);
  assert.match(missingFrom('weight_reps', { ...empty, reps: 8 })!, /weight first/);
  assert.equal(missingFrom('weight_reps', { ...empty, weight: 0, reps: 8 }), null);
  assert.equal(missingFrom('bodyweight_reps', { ...empty, reps: 8 }), null);
  assert.match(missingFrom('duration', empty)!, /time/);
  assert.equal(missingFrom('distance_duration', { ...empty, duration_s: 600 }), null);
});

test('exercises go by the names people use, each one different', () => {
  const all = readExercises();
  assert.ok(all.length > 940);
  assert.equal(new Set(all.map(({ name }) => name.toLowerCase())).size, all.length);
  assert.equal(new Set(all.map(({ id }) => id)).size, all.length);
  const now = new Map(all.map(({ id, name }) => [id, name]));
  assert.equal(now.get('fed:Barbell_Bench_Press_-_Medium_Grip'), 'Bench Press (Barbell)');
  assert.equal(now.get('fed:Smith_Machine_Squat'), 'Squat (Smith Machine)');
  assert.equal(now.get('fed:Leverage_Shoulder_Press'), 'Shoulder Press (Plate Loaded)');
  assert.equal(now.get('fed:Alternating_Renegade_Row'), 'Alternating Renegade Row (Kettlebell)');
  for (const name of everyday)
    assert.ok(
      all.some((e) => e.name === name),
      `${name} is not in the list`,
    );
  assert.deepEqual(
    all.filter(({ name }) => /\(\s|\s\)|\s{2}|\(\)|- \(/.test(name)),
    [],
  );
});

test('exercise search finds what people type', () => {
  const all = readExercises().map(({ name }) => ({ name, timesUsed: 0 }));
  const top = (query: string, n = 6) =>
    searchExercises(all, query)
      .slice(0, n)
      .map((e) => e.name);

  assert.equal(top('pull up')[0], 'Pull-Up');
  assert.equal(top('pullups')[0], 'Pull-Up');
  assert.equal(top('bench press')[0], 'Bench Press (Barbell)');
  assert.equal(top('squat')[0], 'Squat (Barbell)');
  assert.equal(top('ohp')[0], 'Overhead Press (Barbell)');
  assert.equal(top('military press')[0], 'Overhead Press (Barbell)');
  assert.equal(top('db curl')[0], 'Bicep Curl (Dumbbell)');
  assert.equal(top('dumbbell bench')[0], 'Bench Press (Dumbbell)');
  assert.equal(top('rdl')[0], 'Romanian Deadlift (Barbell)');
  assert.match(top('rear delt fly')[0]!, /^Reverse Fly \(/);
  assert.equal(top('treadmill')[0], 'Running (Treadmill)');
  assert.ok(top('smith squat', 3).includes('Squat (Smith Machine)'));
  assert.ok(!top('row', 60).some((name) => name.startsWith('Narrow')));
  assert.deepEqual(searchExercises(all, 'zzzz'), []);

  const used = all.map((e) => (e.name === 'Full Squat (Barbell)' ? { ...e, timesUsed: 3 } : e));
  assert.equal(searchExercises(used, 'squat')[0]!.name, 'Full Squat (Barbell)');
});

test('exercises filter by muscle group', () => {
  const all = readExercises().map(({ kind, primaryMuscles }) => ({ kind, muscles: primaryMuscles.join(', ') || null }));
  const count = Object.fromEntries(groups.map((group) => [group, all.filter((e) => isIn(group, e)).length]));
  for (const group of groups) assert.ok(count[group]! >= 15, `${group} has only ${count[group]}`);
  // Every exercise is in some group, so nothing can only be found by scrolling.
  assert.equal(all.filter((e) => !groups.some((group) => isIn(group, e))).length, 0);
});

test('amounts read naturally', () => {
  assert.equal(amountText('1 large', 2, 100), '2 large (100 g)');
  assert.equal(amountText('1 cup, sliced', 2, 220), '2 cups, sliced (220 g)');
  assert.equal(amountText('1 cup, sliced', 0.5, 55), '0.5 cup, sliced (55 g)');
  assert.equal(amountText('1 medium breast', 2, 348), '2 medium breasts (348 g)');
  assert.equal(amountText('1 sandwich (6" long)', 3, 600), '3 sandwiches (6" long) (600 g)');
  assert.equal(amountText('1 fl oz', 8, 244), '8 fl oz (244 g)');
  assert.equal(amountText('3 oz', 1, 85), '3 oz (85 g)');
  assert.equal(amountText('3 oz', 2, 170), '2 × 3 oz (170 g)');
  assert.equal(amountText('Typical amount', 1, 244), 'Typical amount (244 g)');
  assert.equal(amountText('Typical amount', 2, 488), '2 × typical amount (488 g)');
  assert.equal(amountText(null, 150, 150), '150 g');
  assert.equal(amountText(null, 2.5, 2.5), '2.5 g');
});

test('plus and minus step sensibly', () => {
  const up = (n: number, grams = false) => stepQuantity(n, true, grams);
  const down = (n: number, grams = false) => stepQuantity(n, false, grams);
  assert.deepEqual([up(1), up(1.5), up(0.25), up(0.75), up(0)], [2, 2, 0.5, 1, 0.25]);
  assert.deepEqual([down(3), down(1.5), down(1), down(0.5), down(0.25)], [2, 1, 0.75, 0.25, 0.25]);
  assert.deepEqual([up(100, true), up(114, true), down(114, true), down(10, true)], [110, 120, 110, 1]);
});

test('each kind of exercise sums up in one line', () => {
  const base = { weight: null, weightUnit: null, reps: null, distance_m: null, duration_s: null, done: true };
  const line = (tracking: Tracking, sets: object[], unit: 'kg' | 'lb' = 'kg') =>
    summarise({ tracking, sets: sets.map((s) => ({ ...base, ...s })) }, unit);
  const kg = (weight: number, reps: number) => ({ weight, weightUnit: 'kg', reps });
  assert.equal(line('weight_reps', [kg(100, 5), kg(100, 6), kg(90, 10)]), '3 sets, best 100 kg × 6');
  assert.equal(line('weight_reps', [kg(100, 5)], 'lb'), '1 set, best 220.5 lb × 5');
  assert.equal(
    line('weight_reps', [kg(80, 5), { weight: 225, weightUnit: 'lb', reps: 3 }]),
    '2 sets, best 102.1 kg × 3',
  );
  assert.equal(line('bodyweight_reps', [{ reps: 8 }, { reps: 10 }]), '2 sets, best 10 reps');
  assert.equal(line('bodyweight_reps', [{ reps: 12 }, kg(10, 5)]), '2 sets, best +10 kg × 5');
  assert.equal(line('duration', [{ duration_s: 60 }, { duration_s: 90 }]), '2 sets, longest 1:30');
  assert.equal(line('distance_duration', [{ distance_m: 5000, duration_s: 1500 }]), '5 km in 25:00');
  assert.equal(line('distance_duration', [{ duration_s: 1500 }]), '25:00');
  assert.equal(line('weight_reps', [{ ...kg(100, 5), done: false }]), 'No sets ticked yet');
});

test('a set shows with its unit, or without one where a heading gives it', () => {
  const none = { weight: null, weightUnit: null, reps: null, distance_m: null, duration_s: null };
  const pounds = { ...none, weight: 95, weightUnit: 'lb' as const, reps: 12 };
  assert.equal(showSet('weight_reps', pounds, 'lb'), '95 lb × 12');
  assert.equal(showSet('weight_reps', pounds, 'lb', true), '95 × 12');
  assert.equal(showSet('weight_reps', pounds, 'kg', true), '43.1 × 12');
  assert.equal(showSet('weight_reps', { ...pounds, weight: 0 }, 'lb'), '0 lb × 12');
  assert.equal(showSet('bodyweight_reps', { ...none, reps: 1 }, 'lb'), '1 rep');
  assert.equal(showSet('bodyweight_reps', { ...pounds, weight: 25 }, 'lb', true), '+25 × 12');
  assert.equal(showSet('bodyweight_reps', { ...pounds, weight: -40 }, 'lb', true), '-40 × 12', 'assisted');
  assert.equal(
    showSet('distance_duration', { ...none, distance_m: 5000, duration_s: 1500 }, 'kg', true),
    '5 km, 25:00',
  );
  assert.equal(showSet('weight_reps', none, 'lb'), '– reps');
  assert.equal(oneRepMax(100, 1), 100);
  assert.equal(oneRepMax(90, 10), 120);
  assert.equal(oneRepMax(50, 20), null);
});

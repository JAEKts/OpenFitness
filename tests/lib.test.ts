import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readExercises } from '../scripts/build-reference.ts';
import { addDays, dayLabel, mealForHour, shortDate, toDay, workoutName } from '../src/lib/dates.ts';
import { everyday, searchExercises } from '../src/lib/exercise-search.ts';
import { isRow } from '../src/lib/is-row.ts';
import { editNumber, placeDigits, readClock, readNumber, showClock, showNumber } from '../src/lib/numbers.ts';
import { fromClock, fromTime, toClock, toTime } from '../src/lib/clock.ts';
import { todayParts } from '../src/lib/parts.ts';
import { glassOf, goalOf, showWater, toMl } from '../src/lib/water.ts';
import { eaten, leftOf } from '../src/lib/left.ts';
import { amountText, oneOf, shortAmount, stepQuantity, usualPortion } from '../src/lib/portions.ts';
import { bestSet, oneRepMax, showSet } from '../src/lib/set-summary.ts';
import { groups, isIn } from '../src/lib/muscles.ts';
import { plain, singular, stem } from '../src/lib/text.ts';
import { missingFrom, type Tracking } from '../src/lib/tracking.ts';
import { convertWeight, fromMetres, showWeight, toMetres, unitForRegion, unitsFor } from '../src/lib/units.ts';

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

test('in January, a day in December doesn’t need its year', () => {
  assert.doesNotMatch(dayLabel('2026-12-29', '2027-01-01'), /2026/);
  assert.doesNotMatch(shortDate('2026-12-11', '2027-01-01'), /2026/);
  assert.doesNotMatch(shortDate('2027-03-02', '2026-12-31'), /2027/);
  assert.match(shortDate('2026-06-20', '2027-01-01'), /2026/);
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
  assert.equal(toMetres(5, 'km'), 5000);
  assert.ok(Math.abs(fromMetres(toMetres(3.1, 'mi'), 'mi') - 3.1) < 1e-9);
  assert.deepEqual(
    ['us', 'uk', 'metric', null].map((system) => unitForRegion(system)),
    ['lb', 'kg', 'kg', 'kg'],
  );
  assert.equal(unitForRegion(null, 'US'), 'lb');
  assert.equal(unitForRegion('metric', 'US'), 'kg', 'the phone’s own setting wins');
});

test('distances and heights go along with weights, unless someone says otherwise', () => {
  assert.deepEqual(unitsFor('lb'), { weight: 'lb', distance: 'mi', height: 'ft' });
  const british = unitsFor('kg', { distance: 'mi', height: null });
  assert.deepEqual(british, { weight: 'kg', distance: 'mi', height: 'cm' });
  const run = { weight: null, weightUnit: null, reps: null, distance_m: 1609.344, duration_s: 480 };
  assert.equal(showSet('distance_duration', run, british), '1 mi in 8:00');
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
  assert.deepEqual(['cookies', 'pies', 'patties'].map(singular), ['cookie', 'pie', 'patty']);
  assert.deepEqual(['peaches', 'radishes', 'boxes', 'quiches'].map(singular), ['peach', 'radish', 'box', 'quiche']);
  assert.equal(stem('cookies'), 'cookie', 'which leaves out “cooked”');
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
  assert.equal(amountText('1 large', 2, 100, 'g'), '2 large (100 g)');
  assert.equal(amountText('1 cup, sliced', 2, 220, 'g'), '2 cups, sliced (220 g)');
  assert.equal(amountText('1 cup, sliced', 0.5, 55, 'g'), '0.5 cup, sliced (55 g)');
  assert.equal(amountText('1 medium breast', 2, 348, 'g'), '2 medium breasts (348 g)');
  assert.equal(amountText('1 sandwich (6" long)', 3, 600, 'g'), '3 sandwiches (6" long) (600 g)');
  assert.equal(amountText('1 fl oz', 8, 244, 'g'), '8 fl oz (244 g)');
  assert.equal(amountText('3 oz', 1, 85, 'g'), '3 oz (85 g)');
  assert.equal(amountText('3 oz', 2, 170, 'g'), '2 × 3 oz (170 g)');
  assert.equal(amountText('Typical amount', 1, 244, 'g'), 'Typical amount (244 g)');
  assert.equal(amountText('Typical amount', 2, 488, 'g'), '2 × typical amount (488 g)');
  assert.equal(amountText(null, 150, 150, 'g'), '150 g');
  assert.equal(amountText(null, 2.5, 2.5, 'g'), '2.5 g');
  // The way packaged food names a serving
  assert.equal(amountText('1 can', 2, 710, 'ml'), '2 cans (710 ml)');
  assert.equal(amountText('1/2 cup', 2, 120, 'g'), '2 × 1/2 cup (120 g)');
  assert.equal(amountText('1 1/2 pieces', 1, 40, 'g'), '1 1/2 pieces (40 g)');
  assert.equal(amountText('1 1/2 pieces', 2, 80, 'g'), '2 × 1 1/2 pieces (80 g)');
  assert.equal(amountText('1 burger', 1, 1, 'serving'), '1 burger', 'no weight is made up');
  assert.equal(amountText('1 serving', 1.5, 1.5, 'serving'), '1.5 servings');
});

test('a serving of several things also comes as one of them', () => {
  const one = (name: string, amount: number) => {
    const found = oneOf(name, amount);
    return found && `${found.name}, ${Math.round(found.amount * 10) / 10}`;
  };
  assert.equal(one('3 cookies', 34), '1 cookie, 11.3');
  assert.equal(one('2 tbsp', 32), '1 tbsp, 16');
  assert.equal(one('2/3 cup', 55), '1 cup, 82.5');
  assert.equal(one('1 1/2 cups', 60), '1 cup, 40');
  assert.equal(one('8 fl oz', 240), '1 fl oz, 30');
  assert.equal(one('1/12 package', 40), '1 package, 480');
  assert.equal(one('5 mini pretzels', 10), '1 mini pretzel, 2');
  assert.equal(one('0.5 oz', 14), '1 oz, 28');
  assert.equal(one('2 waffle sandwiches', 90), '1 waffle sandwich, 45');
  for (const single of [
    '1 bar',
    '1 serving',
    '1/24 th',
    '40 z',
    '0.066 of loaf',
    '2 pretzels, about',
    '38 g, 57 g',
    'bar',
    '0 cookies',
  ]) {
    assert.equal(one(single, 30), null, single);
  }
});

test('plus and minus step sensibly', () => {
  const up = (n: number, grams = false) => stepQuantity(n, true, grams);
  const down = (n: number, grams = false) => stepQuantity(n, false, grams);
  assert.deepEqual([up(1), up(1.5), up(0.25), up(0.75), up(0)], [2, 2, 0.5, 1, 0.25]);
  assert.deepEqual([down(3), down(1.5), down(1), down(0.5), down(0.25)], [2, 1, 0.75, 0.25, 0.25]);
  assert.deepEqual([up(100, true), up(114, true), down(114, true), down(10, true)], [110, 120, 110, 1]);
});

test('the best set is the heaviest with the most reps, or the longest', () => {
  const base = { weight: null, weightUnit: null, reps: null, distance_m: null, duration_s: null };
  const best = (tracking: Tracking, sets: object[], unit: 'kg' | 'lb' = 'kg') =>
    showSet(
      tracking,
      bestSet(
        tracking,
        sets.map((set) => ({ ...base, ...set })),
      )!,
      unitsFor(unit),
    );
  const kg = (weight: number, reps: number) => ({ weight, weightUnit: 'kg', reps });
  assert.equal(best('weight_reps', [kg(100, 5), kg(100, 6), kg(90, 10)]), '100 kg × 6');
  assert.equal(best('weight_reps', [kg(100, 5)], 'lb'), '220.5 lb × 5');
  assert.equal(best('weight_reps', [kg(80, 5), { weight: 225, weightUnit: 'lb', reps: 3 }]), '102.1 kg × 3');
  assert.equal(best('bodyweight_reps', [{ reps: 8 }, { reps: 10 }]), '10 reps');
  assert.equal(best('bodyweight_reps', [{ reps: 12 }, kg(10, 5)]), '+10 kg × 5');
  assert.equal(best('duration', [{ duration_s: 60 }, { duration_s: 90 }]), '1:30');
  assert.equal(best('distance_duration', [{ distance_m: 5000, duration_s: 1500 }]), '5 km in 25:00');
});

test('what’s left of a target, or how far over it you are', () => {
  const words = (target: number, amount: number, atLeast = false) => {
    const { number, word } = leftOf(target, { amount, atLeast });
    return `${number} g ${word}`;
  };
  assert.equal(words(150, 40.4), '110 g left');
  assert.equal(words(150, 150.3), '0 g left');
  assert.equal(words(150, 188), '38 g over');
  assert.equal(words(150, 40, true), '<110 g left', 'a food that doesn’t say how much it has can only make it less');
  assert.equal(words(150, 188, true), '38+ g over');
  assert.equal(words(150, 150, true), '0 g left');
  assert.equal(leftOf(3400, { amount: 40, atLeast: true }).spoken, 'less than 3,360');
  assert.deepEqual(eaten({ amount: 1234.5, atLeast: true }), { number: '1,234+', word: '', spoken: 'at least 1,234' });
});

test('beside a food’s name, its amount is a word or two', () => {
  const amount = (
    food: string,
    portion: string | null,
    quantity: number,
    grams: number,
    unit: 'g' | 'ml' | 'serving' = 'g',
  ) => shortAmount(food, { portion, quantity, amount: grams, unit });
  assert.equal(amount('Oatmeal, dry', null, 80, 80), '80 g');
  assert.equal(amount('Whole milk', '1 cup', 1, 244), '1 cup');
  assert.equal(amount('Apple', '1 medium', 2, 400), '2 medium');
  assert.equal(amount('Banana', '1 banana', 1, 126), '1', 'its name is there already');
  assert.equal(amount('Eggs, scrambled', '1 egg', 3, 150), '3');
  assert.equal(amount('Grapes', 'Typical amount', 1, 126), '126 g');
  assert.equal(amount('Cola', '1 can', 1.5, 532, 'ml'), '1.5 cans');
  assert.equal(amount('Burger', null, 2, 2, 'serving'), '2 servings');
});

test('a set shows with its unit, or without one where a heading gives it', () => {
  const none = { weight: null, weightUnit: null, reps: null, distance_m: null, duration_s: null };
  const pounds = { ...none, weight: 95, weightUnit: 'lb' as const, reps: 12 };
  assert.equal(showSet('weight_reps', pounds, unitsFor('lb')), '95 lb × 12');
  assert.equal(showSet('weight_reps', pounds, unitsFor('lb'), true), '95 × 12');
  assert.equal(showSet('weight_reps', pounds, unitsFor('kg'), true), '43.1 × 12');
  assert.equal(showSet('weight_reps', { ...pounds, weight: 0 }, unitsFor('lb')), '0 lb × 12');
  assert.equal(showSet('bodyweight_reps', { ...none, reps: 1 }, unitsFor('lb')), '1 rep');
  assert.equal(showSet('bodyweight_reps', { ...pounds, weight: 25 }, unitsFor('lb'), true), '+25 × 12');
  assert.equal(showSet('bodyweight_reps', { ...pounds, weight: -40 }, unitsFor('lb'), true), '-40 × 12', 'assisted');
  assert.equal(
    showSet('distance_duration', { ...none, distance_m: 5000, duration_s: 1500 }, unitsFor('kg'), true),
    '5 km, 25:00',
  );
  assert.equal(showSet('weight_reps', none, unitsFor('lb')), '– reps');
  assert.equal(oneRepMax(100, 1), 100);
  assert.equal(oneRepMax(90, 10), 120);
  assert.equal(oneRepMax(50, 20), null);
});

test('a food starts with what people usually have, not with a single berry', () => {
  const start = (...portions: [string, number][]) =>
    usualPortion(portions.map(([name, amount]) => ({ name, amount })))?.name;
  assert.equal(start(['1 berry', 2], ['1 cup', 150], ['Typical amount', 75]), 'Typical amount');
  assert.equal(start(['1 cup', 224], ['1 tablespoon', 14], ['Typical amount', 14]), '1 tablespoon');
  assert.equal(start(['1 small', 165], ['1 medium', 200], ['1 large', 240], ['Typical amount', 200]), '1 medium');
  assert.equal(start(['Guideline amount on a sandwich', 16], ['Typical amount', 16]), 'Typical amount');
  assert.equal(start(['4 oz', 113], ['1 piece', 453]), '4 oz', 'the first one where nothing is typical');
  assert.equal(start(), undefined);
});

test('a long list can ask for a row with a whole section in it', () => {
  assert.ok(isRow({ id: '1', name: 'Plank' }));
  assert.ok(!isRow({ title: 'P', data: [] }));
  assert.ok(!isRow(null));
});

test('a time comes out as it’s typed, one digit after the other', () => {
  const typed = (digits: string) => [...digits].reduce((text, digit) => placeDigits(text + digit), '');
  for (const [digits, shown, seconds] of [
    ['6', '0:06', 6],
    ['61', '0:61', 61],
    ['615', '6:15', 375],
    ['900', '9:00', 540],
    ['2550', '25:50', 1550],
    ['12345', '1:23:45', 5025],
  ] as const) {
    assert.equal(typed(digits), shown);
    assert.equal(readClock(typed(digits)), seconds);
  }
  assert.equal(placeDigits('6:1'), '0:61', 'taking the last one away again');
  assert.equal(placeDigits('0:0'), '');
  assert.equal(showClock(readClock('0:90')!), '1:30', 'and it’s a real time once you leave the box');
});

test('a time as it’s typed, and as the diary keeps it', () => {
  const minutes = fromTime('17:30');
  assert.equal(minutes, 1050);
  assert.deepEqual(toClock(minutes, true), { typed: 330, half: 'pm' });
  assert.deepEqual(toClock(minutes, false), { typed: 1050, half: 'pm' });
  assert.deepEqual(toClock(5, true), { typed: 725, half: 'am' }, 'five past midnight is 12:05 AM');
  for (const time of ['00:00', '00:05', '09:07', '12:00', '12:30', '17:30', '23:59']) {
    for (const twelve of [true, false]) {
      assert.equal(toTime(fromClock(toClock(fromTime(time), twelve), twelve)!), time);
    }
  }
  assert.equal(fromClock({ typed: 13 * 60, half: 'am' }, true), null, 'there’s no 13:00 AM');
  assert.equal(fromClock({ typed: 24 * 60, half: 'am' }, false), null);
  assert.equal(fromClock({ typed: null, half: 'am' }), null);
});

test('Today shows the usual parts, until someone picks their own', () => {
  const { shown, listed, toSetting } = todayParts;
  assert.deepEqual(shown(null), ['nutrients', 'meals', 'workout', 'weight', 'note']);
  assert.deepEqual(shown('weight,meals,moon'), ['weight', 'meals'], 'without what this version doesn’t know');
  assert.deepEqual(shown(''), []);
  assert.deepEqual(listed('weight,meals'), ['weight', 'meals', 'nutrients', 'water', 'workout', 'note']);
  assert.equal(toSetting(shown(null)), null);
  assert.equal(toSetting(['meals']), 'meals');
});

test('water goes by fluid ounces or milliliters', () => {
  assert.deepEqual([showWater(3000, 'lb'), showWater(3000, 'kg')], ['101 fl oz', '3,000 ml']);
  assert.equal(Math.round(toMl(8, 'lb')), 237);
  const own = { waterGoal: '2500', waterGlass: null };
  assert.deepEqual([goalOf(own, 'female'), goalOf({ ...own, waterGoal: null }, 'female')], [2500, 2200]);
  assert.equal(glassOf(own, 'kg'), 250);
});

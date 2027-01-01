import assert from 'node:assert/strict';
import { test } from 'node:test';

import { nextUp } from '../src/lib/next-up.ts';
import { firstFew, roughWidth, shortName, unbrokenDate } from '../src/lib/text.ts';

const today = '2026-03-30';
const plan = (name: string, lastDay: string | null, folderId: string | null = null) => ({ name, lastDay, folderId });
const next = (...plans: ReturnType<typeof plan>[]) => nextUp(plans, today)?.name;

test('the next workout is the one you did longest ago', () => {
  assert.equal(next(plan('Push', '2026-03-28'), plan('Pull', '2026-03-24'), plan('Legs', '2026-03-26')), 'Pull');
  assert.equal(next(plan('Push', '2026-03-28')), 'Push');
  assert.equal(next(plan('Push', '2026-03-28'), plan('Old one', '2025-06-01'), plan('Never', null)), 'Push');
});

test('in a program, the day you haven’t done yet comes first', () => {
  const [a, b, c] = ['2026-03-28', '2026-03-26', null].map((day, i) => plan(`Day ${i + 1}`, day, 'plan'));
  assert.equal(next(a!, b!, c!, plan('Loose', '2026-03-10')), 'Day 3');
  assert.equal(next(a!, b!, plan('Day 3', '2026-01-02', 'plan')), 'Day 3', 'a round from long ago doesn’t count');
  assert.equal(next(a!, b!, plan('Loose', '2026-03-10')), 'Day 2', 'it stays in the program');
  const loose = plan('Loose', '2026-03-29');
  assert.equal(next(a!, b!, loose, plan('Other', '2026-03-10')), 'Other', 'unless the last one wasn’t part of it');
});

test('without a workout in the last four weeks, there’s nothing to go by', () => {
  assert.equal(next(), undefined);
  assert.equal(next(plan('Push', null), plan('Pull', '2026-02-20')), undefined);
});

test('a list says the first few', () => {
  assert.equal(firstFew([]), '');
  assert.equal(firstFew(['Egg', 'Rice']), 'Egg, Rice');
  assert.equal(firstFew(['Egg', 'Rice', 'Oats', 'Milk']), 'Egg, Rice and\u00a02\u00a0more');
  assert.equal(shortName('Bench Press (Barbell)'), 'Bench Press');
  assert.equal(shortName('Push-Up'), 'Push-Up');
});

test('a date keeps its month and its day together', () => {
  assert.equal(unbrokenDate('Sat, Dec 26'), 'Sat, Dec\u00a026');
  assert.equal(unbrokenDate('yesterday'), 'yesterday');
});

test('a narrow word is known to be narrower than a wide one', () => {
  assert.ok(roughWidth('illicit') < roughWidth('Omega'));
  assert.ok(Math.abs(roughWidth('Potassium') - 5.1) < 0.6, String(roughWidth('Potassium')));
});

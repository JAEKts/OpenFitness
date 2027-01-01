import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { getUsualRest, setUsualRest } from '../src/db/profile.ts';
import { addExercise, addSet, getExercises, saveSetValue, setRest, tickSet } from '../src/db/sets.ts';
import { createTemplate, goesBeyondTemplate, updateTemplate } from '../src/db/templates.ts';
import { finishWorkout, startWorkout } from '../src/db/workouts.ts';
import { fillIn, hintsFor } from '../src/lib/hints.ts';
import { nextSet, restAfter, showRest, stepRest, upNow } from '../src/lib/rest.ts';
import { unbroken } from '../src/lib/text.ts';
import type { SetType } from '../src/lib/tracking.ts';
import { unitsFor } from '../src/lib/units.ts';
import { freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));
const units = unitsFor('lb');

const set = (id: string, weight: number | null, reps: number | null, type: SetType = 'normal', done = false) => ({
  id,
  type,
  weight,
  weightUnit: weight === null ? null : ('lb' as const),
  reps,
  distance_m: null,
  duration_s: null,
  done,
});
const bench = { name: 'Bench Press (Barbell)', tracking: 'weight_reps' as const, rest: null, group: null };
const squat = { name: 'Squat (Barbell)', tracking: 'weight_reps' as const, rest: 180, group: null };

test('a rest says what comes after it', () => {
  const plan = [
    { ...bench, sets: [set('w', 45, 10, 'warmup'), set('b1', 95, 12), set('b2', 95, 10)] },
    { ...squat, sets: [set('s1', 225, 5), set('s2', null, null)] },
  ];
  const after = (id: string) => restAfter(plan, id, 120, units);
  assert.deepEqual(after('w'), {
    seconds: 120,
    title: `Set 1, ${unbroken('95 lb × 12')}`,
    text: 'Bench Press (Barbell)',
  });
  assert.deepEqual(after('b2'), { seconds: 120, title: `Set 1, ${unbroken('225 lb × 5')}`, text: 'Squat (Barbell)' });
  assert.deepEqual(
    after('s1'),
    { seconds: 180, title: `Set 2, ${unbroken('225 lb × 5')}`, text: 'Squat (Barbell)' },
    'its own',
  );
  assert.equal(after('gone'), null);
});

test('a rest says last time’s numbers when the next set is still empty', () => {
  const lastTime = [set('x', 100, 6), set('y', 90, 8)];
  const sets = [set('b1', 95, 12), set('b2', null, null), set('b3', null, null)];
  const plan = [{ ...bench, sets: fillIn(sets, lastTime, 'lb') }];
  assert.equal(restAfter(plan, 'b1', 120, units)?.title, `Set 2, ${unbroken('90 lb × 8')}`);
  assert.equal(
    restAfter(plan, 'b2', 120, units)?.title,
    `Set 3, ${unbroken('90 lb × 8')}`,
    'last time had only two sets',
  );
  assert.deepEqual(
    hintsFor(sets, [], 'lb').map((hint) => hint && [hint.weight, hint.reps]),
    [null, [95, 12], [95, 12]],
    'without a last time, the one above',
  );
  const heavier = [set('k', 200, 5)];
  assert.equal(hintsFor([set('b1', null, null)], heavier, 'kg')[0]?.weight, 90.7, 'in the unit you use now');
});

test('no rest when the timer is off, before a drop set, and after the last set', () => {
  const plan = (rest: number | null, b1Done = false) => [
    { ...bench, rest, sets: [set('b1', 95, 12, 'normal', b1Done), set('d', 65, 10, 'drop'), set('b2', 95, 8)] },
  ];
  assert.equal(restAfter(plan(null), 'b1', 120, units), null, 'a drop set follows straight away');
  assert.equal(restAfter(plan(null), 'd', 120, units)?.title, `Set 3, ${unbroken('95 lb × 8')}`);
  assert.equal(restAfter(plan(null), 'd', 0, units), null, 'off everywhere');
  assert.equal(restAfter(plan(0), 'd', 120, units), null, 'off for this exercise');
  assert.equal(restAfter(plan(90), 'd', 0, units)?.seconds, 90, 'on for this exercise');
  assert.equal(
    restAfter(plan(null), 'b2', 120, units)?.title,
    `Set 1, ${unbroken('95 lb × 12')}`,
    'something was skipped',
  );
  const last = [{ ...bench, sets: [set('b1', 95, 12, 'normal', true), set('b2', 95, 8)] }];
  assert.equal(restAfter(last, 'b2', 120, units), null, 'the workout is over');
});

test('in a superset, the rest comes after a set of each', () => {
  const plan = (done: string[], extra = 0) => {
    const sets = (name: string, count: number) =>
      Array.from({ length: count }, (_, i) => set(name + (i + 1), 50, 10, 'normal', done.includes(name + (i + 1))));
    return [
      { ...bench, group: 1, sets: sets('a', 2 + extra) },
      { ...squat, group: 1, rest: 90, sets: sets('b', 2) },
      { ...squat, name: 'Plank', sets: sets('c', 1) },
    ];
  };
  const after = (id: string, done: string[], extra?: number) => restAfter(plan(done, extra), id, 120, units);
  assert.equal(after('a1', []), null, 'straight on to the other exercise');
  assert.deepEqual(after('b1', ['a1']), {
    seconds: 90,
    title: `Set 2, ${unbroken('50 lb × 10')}`,
    text: 'Bench Press (Barbell)',
  });
  assert.equal(after('b1', []), null, 'the other way round works too');
  assert.equal(after('a1', ['b1'])?.seconds, 90);
  assert.equal(after('a2', ['a1', 'b1']), null);
  assert.equal(after('b2', ['a1', 'b1', 'a2'])?.text, 'Plank', 'and then on to what comes after it');
  assert.deepEqual(
    after('b2', ['a1', 'b1', 'a2'], 1),
    { seconds: 90, title: `Set 3, ${unbroken('50 lb × 10')}`, text: 'Bench Press (Barbell)' },
    'with a set more in one of them',
  );
  assert.equal(after('a3', ['a1', 'b1', 'a2', 'b2'], 1)?.text, 'Plank', 'nothing left to wait for');

  const next = (id: string, done: string[], extra?: number) => nextSet(plan(done, extra), id);
  assert.equal(next('a1', []), 'b1', 'the page goes to the other exercise');
  assert.equal(next('b1', ['a1']), 'a2', 'and back to the first one');
  assert.equal(next('a2', ['a1', 'b1', 'b2'], 1), 'a3', 'past one that’s done');
  assert.equal(next('b2', ['a1', 'b1', 'a2']), null, 'nothing left in it');
  assert.equal(next('c1', []), null, 'it isn’t in one');
});

test('the next set is the one after the last that’s done', () => {
  const sets = (...done: string[]) =>
    ['w1', 'w2', 's1', 's2', 's3'].map((id) => set(id, 50, 10, id < 't' ? 'normal' : 'warmup', done.includes(id)));
  const page = (id: string, ...done: string[]) => nextSet([{ ...bench, sets: sets(...done) }], id);
  assert.equal(page('w1', 'w1'), 'w2');
  assert.equal(page('s1', 's1'), 's2', 'past the warm-ups that were skipped');
  assert.equal(page('s1', 's1', 's2'), 's3');
  assert.equal(page('s3', 's1', 's2', 's3'), null, 'the page stays at the end of an exercise');

  const up = (...done: string[]) => upNow(sets(...done))?.id;
  assert.equal(up(), 'w1');
  assert.equal(up('w1'), 'w2');
  assert.equal(up('s1'), 's2');
  assert.equal(up('s1', 's2', 's3'), 'w1', 'nothing after it, so one that was skipped');
  assert.equal(up('w1', 'w2', 's1', 's2', 's3'), undefined);
});

test('the rest goes up and down in steps', () => {
  assert.deepEqual([stepRest(120, 1), stepRest(120, -1), stepRest(15, -1), stepRest(0, -1)], [135, 105, 0, 0]);
  assert.deepEqual([stepRest(100, 1), stepRest(100, -1), stepRest(600, 1)], [105, 90, 600], 'a rest from Strong snaps');
  assert.deepEqual([showRest(0), showRest(15), showRest(120)], ['Off', '0:15', '2:00']);
});

test('two minutes to start with, and every exercise remembers its own', () => {
  const { db, ref } = phone();
  assert.equal(getUsualRest(db), 120);
  setUsualRest(db, 90);
  assert.equal(getUsualRest(db), 90);

  const [exercise] = ref.getAllSync<{ id: string }>('SELECT id FROM exercise ORDER BY id LIMIT 1');
  const first = startWorkout(db, '2026-12-01', 'One');
  const row = addExercise(db, 'workout', first, exercise!.id);
  const rests = (id: string) => getExercises(db, 'workout', id).map(({ rest }) => rest);
  assert.deepEqual(rests(first), [null], 'your usual');
  setRest(db, 'workout', row, 180);
  const [only] = getExercises(db, 'workout', first)[0]!.sets;
  tickSet(db, only!.id, true);
  finishWorkout(db, first);

  const second = startWorkout(db, '2026-12-03', 'Two');
  addExercise(db, 'workout', second, exercise!.id);
  assert.deepEqual(rests(second), [180], 'the same as last time');
});

test('a template keeps its rests, and takes over a new one', () => {
  const { db, ref } = phone();
  const [exercise] = ref.getAllSync<{ id: string }>('SELECT id FROM exercise ORDER BY id LIMIT 1');
  const template = createTemplate(db, 'Push');
  const row = addExercise(db, 'template', template, exercise!.id, []);
  const planned = addSet(db, 'template', row);
  saveSetValue(db, 'template', planned, 'weight', 95, 'lb');
  saveSetValue(db, 'template', planned, 'reps', 12, 'lb');
  setRest(db, 'template', row, 150);

  const workout = startWorkout(db, '2026-12-01', 'Push', { holder: 'template', id: template });
  const [mine] = getExercises(db, 'workout', workout);
  assert.equal(mine!.rest, 150);
  tickSet(db, mine!.sets[0]!.id, true);
  assert.equal(goesBeyondTemplate(db, template, workout), false);
  setRest(db, 'workout', mine!.id, 60);
  assert.equal(goesBeyondTemplate(db, template, workout), true);
  updateTemplate(db, template, workout);
  assert.equal(getExercises(db, 'template', template)[0]!.rest, 60);
});

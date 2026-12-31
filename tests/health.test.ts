import assert from 'node:assert/strict';
import { test } from 'node:test';

import { getWeighIn, removeWeighIn, saveWeighIn } from '../src/db/body.ts';
import { addEntry } from '../src/db/diary.ts';
import { healthChanges, healthRecords, takeReadings } from '../src/db/health.ts';
import { getMeasurements, saveMeasurement } from '../src/db/measurements.ts';
import type { Db } from '../src/db/types.ts';
import { addWater } from '../src/db/water.ts';
import { sharesOf } from '../src/lib/health-shares.ts';
import { last, month, now, on } from './made-up-month.ts';

const evening = now.getTime();
/** Puts the last change of everything at the same moment, so that a test can change something after it. */
function settle(db: Db, at = '2026-03-31T18:00:00.000Z') {
  for (const table of [
    'workout',
    'workout_exercise',
    'workout_set',
    'diary_entry',
    'body_entry',
    'measurement',
    'water',
  ])
    db.runSync(`UPDATE ${table} SET updated_at = ?`, at);
}

test('the first time, Health Connect gets everything', () => {
  const { db, cleanUp } = month();
  try {
    const { save, remove } = healthChanges(db, 'weight', null, evening);
    assert.deepEqual([save.length, remove.length], [30, 0]);
    const [first] = healthRecords(db, 'weight', save, evening);
    assert.equal(first!.value!.toFixed(4), (200 * 0.45359237).toFixed(4));
    assert.equal(first!.start, new Date(2026, 2, 2, 7).getTime(), 'in the morning, since nobody knows when');

    const food = healthRecords(db, 'food', healthChanges(db, 'food', null, evening).save, evening);
    assert.equal(food.length, 59);
    const onMonday = food.filter(({ start }) => new Date(start).getDate() === 2);
    const [lunch, dinner] = ['lunch', 'dinner'].map((name) => onMonday.find(({ meal }) => meal === name));
    assert.deepEqual(
      [lunch!.title, lunch!.meal, lunch!.start],
      ['Chicken & rice <spicy>', 'lunch', new Date(2026, 2, 2, 12, 30).getTime()],
    );
    assert.deepEqual(lunch!.nutrients, {
      ...{ energy: 2000, protein: 120, totalCarbohydrate: 220, totalFat: 70, dietaryFiber: 20 },
    });
    assert.ok(!('dietaryFiber' in dinner!.nutrients!), 'what isn’t known stays out');
  } finally {
    cleanUp();
  }
});

test('a workout brings its sets along as a note, without the warm-ups', () => {
  const { db, cleanUp } = month();
  try {
    const { save } = healthChanges(db, 'workout', null, evening);
    const [workout] = healthRecords(db, 'workout', save, evening);
    assert.equal(workout!.title, 'Push, "heavy"');
    assert.ok(workout!.end > workout!.start);
    const bench = workout!.notes!.split('\n').find((line) => line.startsWith('Bench Press (Barbell): '))!;
    assert.match(bench, /^Bench Press \(Barbell\): \d+ lb × \d+(, \d+ lb × \d+)*$/);
    const sets = db.getFirstSync<{ n: number }>(
      `SELECT count(*) AS n FROM workout_set s JOIN workout_exercise x ON x.id = s.workout_exercise_id
       JOIN exercise e ON e.id = x.exercise_id WHERE e.name = 'Bench Press (Barbell)'`,
    )!.n;
    assert.equal(bench.split(', ').length, sets - 1);
  } finally {
    cleanUp();
  }
});

test('after that it gets what changed, and loses what was removed', () => {
  const { db, cleanUp } = month();
  try {
    settle(db);
    const since = Date.parse('2026-03-31T18:00:00.001Z');
    for (const kind of ['workout', 'food', 'weight', 'fat', 'water'] as const)
      assert.deepEqual(healthChanges(db, kind, since, evening), { save: [], remove: [] }, kind);

    saveWeighIn(db, on(3), 90, 'kg');
    removeWeighIn(db, on(4));
    const weight = healthChanges(db, 'weight', since, evening);
    assert.deepEqual([weight.save.length, weight.remove.length], [1, 1]);
    const [changed] = healthRecords(db, 'weight', weight.save, evening);
    assert.equal(changed!.value, 90);
    assert.ok(changed!.version > since, 'a newer version, so it takes the other one’s place');

    // A set that's corrected afterwards counts as a change to the workout.
    db.runSync('UPDATE workout_set SET reps = 9 WHERE id = (SELECT id FROM workout_set LIMIT 1)');
    assert.equal(healthChanges(db, 'workout', since, evening).save.length, 1);
  } finally {
    cleanUp();
  }
});

test('food for tomorrow waits until tomorrow', () => {
  const { db, ref, cleanUp } = month();
  try {
    settle(db);
    const { id } = db.getFirstSync<{ id: string }>("SELECT id FROM food WHERE name = '=Shake'")!;
    addEntry(db, ref, on(30), 'breakfast', id, { portionId: null, quantity: 100, amount: 100 });
    db.runSync("UPDATE diary_entry SET updated_at = '2026-03-31T18:30:00.000Z' WHERE log_date = ?", on(30));
    const since = Date.parse('2026-03-31T18:00:00.001Z');
    assert.deepEqual(healthChanges(db, 'food', since, evening).save, []);
    const morning = new Date(2026, 3, 1, 9, 0).getTime();
    const { save } = healthChanges(db, 'food', evening, morning);
    assert.equal(save.length, 1);
    assert.equal(healthRecords(db, 'food', save, morning)[0]!.start, new Date(2026, 3, 1, 8).getTime());
    assert.deepEqual(healthChanges(db, 'food', morning, morning + 1000).save, [], 'and only once');
  } finally {
    cleanUp();
  }
});

test('a workout that isn’t over yet waits until it is', () => {
  const { db, cleanUp } = month();
  try {
    settle(db);
    const hour = 3_600_000;
    const { id } = db.getFirstSync<{ id: string }>('SELECT id FROM workout ORDER BY started_at DESC LIMIT 1')!;
    // Logged afterwards, with a start and a length that end an hour from now
    db.runSync(
      'UPDATE workout SET finished_at = ?, updated_at = ? WHERE id = ?',
      ...[new Date(evening + hour).toISOString(), new Date(evening - 1000).toISOString(), id],
    );
    assert.deepEqual(healthChanges(db, 'workout', evening - 2000, evening), { save: [], remove: [id] });
    assert.deepEqual(healthChanges(db, 'workout', evening, evening + 2000), { save: [], remove: [] });
    assert.deepEqual(healthChanges(db, 'workout', evening + 2000, evening + 2 * hour), { save: [id], remove: [] });
    assert.deepEqual(healthChanges(db, 'workout', evening + 2 * hour, evening + 3 * hour), { save: [], remove: [] });
  } finally {
    cleanUp();
  }
});

test('nothing in it is in the future', () => {
  const { db, ref, cleanUp } = month();
  try {
    const { id } = db.getFirstSync<{ id: string }>("SELECT id FROM food WHERE name = '=Shake'")!;
    const noon = new Date(2026, 2, 31, 12, 0).getTime();
    addEntry(db, ref, last, 'dinner', id, { portionId: null, quantity: 100, amount: 100 });
    addWater(db, last, 250);
    const eaten = healthRecords(db, 'food', healthChanges(db, 'food', null, noon).save, noon);
    const drunk = healthRecords(db, 'water', healthChanges(db, 'water', null, noon).save, noon);
    assert.equal(drunk[0]!.value, 0.25);
    assert.ok([...eaten, ...drunk].every(({ start, end }) => start < end && end <= noon));
  } finally {
    cleanUp();
  }
});

test('a weigh-in from another app fills a day without one, once', () => {
  const { db, cleanUp } = month();
  try {
    const at = (day: number, hour: number) => new Date(2026, 3, day, hour).getTime();
    const found = [
      { id: 'b', at: at(1, 21), value: 92 },
      { id: 'a', at: at(1, 7), value: 91.2 },
      { id: 'c', at: new Date(2026, 2, 31, 7).getTime(), value: 80 },
    ];
    assert.equal(takeReadings(db, 'weight', found), 1, 'March 31 has one already');
    assert.deepEqual([getWeighIn(db, on(30))!.value, getWeighIn(db, on(30))!.unit], [201.1, 'lb']);
    assert.equal(getWeighIn(db, last)!.value, 202.9);
    assert.equal(takeReadings(db, 'weight', found), 0);
    const { save } = healthChanges(db, 'weight', null, at(2, 7));
    assert.equal(save.length, 30, 'and what came from there doesn’t go back');

    removeWeighIn(db, on(30));
    assert.equal(takeReadings(db, 'weight', found), 0, 'removed is removed');
    saveWeighIn(db, on(30), 201, 'lb');
    assert.equal(getWeighIn(db, on(30))!.value, 201);
  } finally {
    cleanUp();
  }
});

test('body fat goes both ways too', () => {
  const { db, cleanUp } = month();
  try {
    saveMeasurement(db, last, { kind: 'body_fat', value: 18.5, second: null, unit: '%' });
    saveMeasurement(db, last, { kind: 'waist', value: 85, second: null, unit: 'cm' });
    const { save } = healthChanges(db, 'fat', null, evening);
    assert.deepEqual(
      healthRecords(db, 'fat', save, evening).map(({ kind, value }) => [kind, value]),
      [['fat', 18.5]],
    );
    const at = new Date(2026, 3, 1, 7).getTime();
    assert.equal(takeReadings(db, 'fat', [{ id: 'f', at, value: 18.24 }]), 1);
    assert.deepEqual(
      getMeasurements(db, 'body_fat').map(({ value, unit }) => [value, unit]),
      [[18.5, '%'], [18.2, '%']], // prettier-ignore
    );
  } finally {
    cleanUp();
  }
});

test('what’s shared is saved as a short list', () => {
  assert.deepEqual(sharesOf('water,food,horoscope'), ['food', 'water']);
  assert.deepEqual(sharesOf(null), []);
});

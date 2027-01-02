import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { saveWeighIn } from '../src/db/body.ts';
import { allExercises, createExercise, getExercise, pastSets } from '../src/db/exercises.ts';
import { pastWorkouts, records, recordSets } from '../src/db/history.ts';
import { migrations } from '../src/db/schema.ts';
import {
  addExercise,
  addSet,
  addWarmUps,
  changeSetType,
  getExercises,
  type Holder,
  moveExercise,
  noteExercise,
  pinNote,
  removeExercise,
  removeSet,
  saveNumbers,
  saveSetValue,
  setBar,
  setEffort,
  swapExercise,
  tickSet,
} from '../src/db/sets.ts';
import { changeSettings } from '../src/db/settings.ts';
import { setUp } from '../src/db/setup.ts';
import {
  createTemplate,
  getTemplate,
  getTemplates,
  goesBeyondTemplate,
  removeTemplate,
  renameTemplate,
  templateFromWorkout,
  updateTemplate,
} from '../src/db/templates.ts';
import type { Db } from '../src/db/types.ts';
import {
  currentWorkout,
  daysWithWorkouts,
  finishWorkout,
  getWorkout,
  lastTime,
  logWorkout,
  moveWorkout,
  noteWorkout,
  removeWorkout,
  renameWorkout,
  startWorkout,
  workoutsOn,
} from '../src/db/workouts.ts';
import { showSet } from '../src/lib/set-summary.ts';
import { unitsFor, type WeightUnit } from '../src/lib/units.ts';
import { emptyDatabase, freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));

const near = (actual: number | null | undefined, expected: number) =>
  assert.ok(Math.abs((actual ?? NaN) - expected) < 0.01, `${actual} should be about ${expected}`);
const day = '2026-12-27';
const find = (db: Db, name: string) => allExercises(db).find((e) => e.name === name)!;

/** What's in a workout or template, as text: "Squat (Barbell): 100 × 5, 100 × 5". */
const outline = (db: Db, holder: Holder, id: string, unit: WeightUnit = 'kg') =>
  getExercises(db, holder, id).map(
    ({ name, tracking, sets }) => `${name}: ${sets.map((s) => showSet(tracking, s, unitsFor(unit), true)).join(', ')}`,
  );

/** Logs a finished workout. The start is set by hand, since a test's workouts all begin at once. */
function log(db: Db, startedAt: string, name: string, exercises: Record<string, [weight: number, reps: number][]>) {
  const id = startWorkout(db, startedAt.slice(0, 10), name);
  for (const [exercise, sets] of Object.entries(exercises)) {
    addExercise(
      db,
      'workout',
      id,
      find(db, exercise).id,
      sets.map(() => 'normal'),
    );
    getExercises(db, 'workout', id)
      .at(-1)!
      .sets.forEach((set, i) => {
        const [weight, reps] = sets[i]!;
        tickSet(db, set.id, true, { weight, weightUnit: 'kg', reps, distance_m: null, duration_s: null });
      });
  }
  finishWorkout(db, id);
  db.runSync('UPDATE workout SET started_at = ? WHERE id = ?', startedAt, id);
  return id;
}

test('a workout from start to finish', () => {
  const { db } = phone();
  const id = startWorkout(db, day, 'Evening workout');
  assert.equal(startWorkout(db, day, 'Another'), id, 'only one workout runs at a time');
  assert.equal(currentWorkout(db)!.id, id);

  const squat = addExercise(db, 'workout', id, find(db, 'Full Squat (Barbell)').id);
  const [first] = getExercises(db, 'workout', id)[0]!.sets;
  saveSetValue(db, 'workout', first!.id, 'weight', 100, 'kg');
  saveSetValue(db, 'workout', first!.id, 'reps', 5, 'kg');
  tickSet(db, first!.id, true);

  const second = addSet(db, 'workout', squat);
  assert.deepEqual(getExercises(db, 'workout', id)[0]!.sets[1], {
    id: second,
    type: 'normal',
    weight: 100,
    weightUnit: 'kg',
    reps: 5,
    distance_m: null,
    duration_s: null,
    rpe: null,
    done: false,
  });
  saveSetValue(db, 'workout', second, 'weight', 225, 'lb');
  tickSet(db, second, true);
  addSet(db, 'workout', squat); // never ticked
  const extra = addSet(db, 'workout', squat);
  removeSet(db, 'workout', extra);

  addExercise(db, 'workout', id, find(db, 'Plank').id); // never ticked
  const dropped = addExercise(db, 'workout', id, find(db, 'Deadlift (Barbell)').id);
  removeExercise(db, 'workout', dropped);
  assert.deepEqual(
    getExercises(db, 'workout', id).map((e) => e.name),
    ['Full Squat (Barbell)', 'Plank'],
  );

  finishWorkout(db, id);
  assert.equal(currentWorkout(db), null);
  const [done] = pastWorkouts(db);
  assert.equal(done!.sets, 2);
  near(done!.volumeKg, 100 * 5 + 225 * 0.45359237 * 5);
  assert.deepEqual(outline(db, 'workout', id), ['Full Squat (Barbell): 100 × 5, 102.1 × 5']);
  assert.equal(getExercises(db, 'workout', id)[0]!.sets[1]!.weight, 225, 'pounds stay pounds');
  assert.equal(workoutsOn(db, day).length, 1);
  assert.equal(find(db, 'Full Squat (Barbell)').timesUsed, 1);
  assert.equal(find(db, 'Plank').timesUsed, 0);

  // Food, training and body weight line up by date for the later stages.
  saveWeighIn(db, day, 82.4, 'kg');
  const row = db.getFirstSync<{ day_type: string; working_sets: number; weight_kg: number }>(
    'SELECT * FROM v_day WHERE log_date = ?',
    day,
  )!;
  assert.deepEqual([row.day_type, row.working_sets, row.weight_kg], ['training', 2, 82.4]);
});

test('exercises move up and down, past removed ones', () => {
  const { db } = phone();
  const id = createTemplate(db, 'Legs');
  const [a, b, c] = ['Squat (Barbell)', 'Leg Press', 'Plank'].map((name) =>
    addExercise(db, 'template', id, find(db, name).id),
  );
  const order = () => getExercises(db, 'template', id).map((e) => e.name);
  moveExercise(db, 'template', c!, 'up');
  assert.deepEqual(order(), ['Squat (Barbell)', 'Plank', 'Leg Press']);
  removeExercise(db, 'template', c!);
  moveExercise(db, 'template', b!, 'up');
  assert.deepEqual(order(), ['Leg Press', 'Squat (Barbell)']);
  moveExercise(db, 'template', b!, 'up'); // already first
  moveExercise(db, 'template', a!, 'down'); // already last
  assert.deepEqual(order(), ['Leg Press', 'Squat (Barbell)']);
});

test('warm-ups are kept but not counted', () => {
  const { db } = phone();
  const id = startWorkout(db, day, 'Push');
  addExercise(db, 'workout', id, find(db, 'Bench Press (Barbell)').id, ['warmup', 'normal', 'failure']);
  const sets = getExercises(db, 'workout', id)[0]!.sets;
  assert.deepEqual(
    sets.map((set) => set.type),
    ['warmup', 'normal', 'failure'],
  );
  const kg = (weight: number, reps: number) => ({
    weight,
    weightUnit: 'kg' as const,
    reps,
    distance_m: null,
    duration_s: null,
  });
  tickSet(db, sets[0]!.id, true, kg(20, 10));
  tickSet(db, sets[1]!.id, true, kg(60, 8));
  tickSet(db, sets[2]!.id, true, kg(60, 6));
  changeSetType(db, 'workout', sets[2]!.id, 'drop');
  finishWorkout(db, id);
  const [done] = pastWorkouts(db);
  assert.equal(done!.sets, 2);
  near(done!.volumeKg, 60 * 8 + 60 * 6);
  assert.deepEqual(
    getExercises(db, 'workout', id)[0]!.sets.map((set) => set.type),
    ['warmup', 'normal', 'drop'],
  );
});

test('a template fills in a workout, and learns from it when asked', () => {
  const { db } = phone();
  const push = createTemplate(db, 'Push');
  const bench = addExercise(db, 'template', push, find(db, 'Bench Press (Barbell)').id);
  const [set] = getExercises(db, 'template', push)[0]!.sets;
  saveSetValue(db, 'template', set!.id, 'weight', 95, 'lb');
  saveSetValue(db, 'template', set!.id, 'reps', 12, 'lb');
  addSet(db, 'template', bench);
  addExercise(db, 'template', push, find(db, 'Plank').id);
  assert.equal(getTemplate(db, push)!.lastDay, null);

  const id = startWorkout(db, day, 'Push', { holder: 'template', id: push });
  assert.equal(getWorkout(db, id)!.templateId, push);
  assert.deepEqual(outline(db, 'workout', id, 'lb'), ['Bench Press (Barbell): 95 × 12, 95 × 12', 'Plank: –']);
  const [benchSets, plank] = getExercises(db, 'workout', id).map((exercise) => exercise.sets);
  assert.ok(
    [...benchSets!, ...plank!].every((s) => !s.done),
    'nothing starts ticked',
  );

  // Editing the workout leaves the template alone.
  saveSetValue(db, 'workout', benchSets![1]!.id, 'weight', 100, 'lb');
  assert.deepEqual(outline(db, 'template', push, 'lb'), ['Bench Press (Barbell): 95 × 12, 95 × 12', 'Plank: –']);

  tickSet(db, benchSets![0]!.id, true);
  tickSet(db, benchSets![1]!.id, true);
  tickSet(db, plank![0]!.id, true, { weight: null, weightUnit: null, reps: null, distance_m: null, duration_s: 60 });
  assert.equal(goesBeyondTemplate(db, push, id), true);
  finishWorkout(db, id);
  updateTemplate(db, push, id);
  assert.deepEqual(outline(db, 'template', push, 'lb'), ['Bench Press (Barbell): 95 × 12, 100 × 12', 'Plank: 1:00']);
  assert.equal(goesBeyondTemplate(db, push, id), false);
  assert.equal(getTemplate(db, push)!.lastDay, day);
});

test('updating a template adds and changes, but never takes anything out', () => {
  const { db } = phone();
  const kg = (weight: number, reps: number) => ({
    weight,
    weightUnit: 'kg' as const,
    reps,
    distance_m: null,
    duration_s: null,
  });
  const push = createTemplate(db, 'Push');
  addExercise(db, 'template', push, find(db, 'Bench Press (Barbell)').id, ['warmup', 'normal', 'normal']);
  addExercise(db, 'template', push, find(db, 'Front Raise (Barbell)').id);
  for (const { sets } of getExercises(db, 'template', push))
    sets.forEach((set, i) => saveNumbers(db, 'template', set.id, kg(20 * i + 20, 8)));

  // Only the first working set, as planned, and nothing else: nothing to update.
  const id = startWorkout(db, day, 'Push', { holder: 'template', id: push });
  const [warmUp, first, second] = getExercises(db, 'workout', id)[0]!.sets;
  tickSet(db, first!.id, true);
  assert.equal(goesBeyondTemplate(db, push, id), false);

  tickSet(db, second!.id, true, kg(62.5, 6));
  const third = addSet(db, 'workout', getExercises(db, 'workout', id)[0]!.id);
  changeSetType(db, 'workout', third, 'drop');
  tickSet(db, third, true, kg(40, 12));
  addExercise(db, 'workout', id, find(db, 'Plank').id);
  tickSet(db, getExercises(db, 'workout', id)[2]!.sets[0]!.id, true, {
    ...kg(0, 0),
    weight: null,
    reps: null,
    duration_s: 60,
  });
  assert.equal(goesBeyondTemplate(db, push, id), true);
  finishWorkout(db, id);
  updateTemplate(db, push, id);
  assert.equal(warmUp!.type, 'warmup');
  assert.deepEqual(outline(db, 'template', push), [
    'Bench Press (Barbell): 20 × 8, 40 × 8, 62.5 × 6, 40 × 12',
    'Front Raise (Barbell): 20 × 8',
    'Plank: 1:00',
  ]);
  assert.deepEqual(
    getExercises(db, 'template', push)[0]!.sets.map((set) => set.type),
    ['warmup', 'normal', 'normal', 'drop'],
  );
  assert.equal(goesBeyondTemplate(db, push, id), false);
});

test('templates can be made from a workout, renamed, listed and deleted', () => {
  const { db } = phone();
  const id = log(db, '2026-12-20T18:00:00.000Z', 'Pull', {
    'Bent Over Row (Barbell)': [
      [65, 12],
      [65, 10],
    ],
  });
  const pull = templateFromWorkout(db, id, 'Pull');
  const legs = createTemplate(db, 'Legs');
  assert.deepEqual(outline(db, 'template', pull), ['Bent Over Row (Barbell): 65 × 12, 65 × 10']);
  assert.deepEqual(
    getTemplates(db).map(({ name, lastDay }) => [name, lastDay]),
    [
      ['Pull', '2026-12-20'],
      ['Legs', null],
    ],
  );
  renameTemplate(db, legs, 'Leg day');
  renameTemplate(db, pull, 'Back day');
  assert.equal(getTemplate(db, pull)!.lastDay, '2026-12-20', 'it keeps what was done with it');
  removeTemplate(db, pull);
  assert.deepEqual(
    getTemplates(db).map(({ name }) => name),
    ['Leg day'],
  );
  assert.equal(getTemplate(db, pull), null);
  assert.equal(pastWorkouts(db).length, 1, 'deleting a template keeps its workouts');
});

test('a template knows the workouts with its name, also after it gets another one', () => {
  const { db } = phone();
  const rows = { 'Bent Over Row (Barbell)': [[65, 12]] } satisfies Parameters<typeof log>[3];
  // As they come in from another app, without a template.
  log(db, '2026-12-14T18:00:00.000Z', 'PULL', rows);
  log(db, '2026-12-16T18:00:00.000Z', 'Push', rows);
  const gone = createTemplate(db, 'Pull');
  finishWorkout(db, startWorkout(db, '2026-12-18', 'Pull', { holder: 'template', id: gone }));
  removeTemplate(db, gone);

  const pull = createTemplate(db, 'Pull');
  assert.equal(getTemplate(db, pull)!.lastDay, '2026-12-18');
  renameTemplate(db, pull, 'Back day');
  assert.equal(getTemplate(db, pull)!.lastDay, '2026-12-18');
  assert.equal(pastWorkouts(db).filter(({ templateId }) => templateId === pull).length, 2);

  const evening = log(db, '2026-12-20T18:00:00.000Z', 'Evening workout', rows);
  assert.equal(getTemplate(db, templateFromWorkout(db, evening, 'Rows'))!.lastDay, '2026-12-20');
});

test('a past workout can be done again', () => {
  const { db } = phone();
  const first = log(db, '2026-12-20T18:00:00.000Z', 'Pull', { 'Bent Over Row (Barbell)': [[65, 12]] });
  const again = startWorkout(db, day, 'Pull', { holder: 'workout', id: first });
  assert.deepEqual(outline(db, 'workout', again), ['Bent Over Row (Barbell): 65 × 12']);
  assert.equal(getExercises(db, 'workout', again)[0]!.sets[0]!.done, false);
  assert.equal(getWorkout(db, again)!.templateId, null);
});

test('last time can be the latest workout from the same template', () => {
  const { db } = phone();
  const bench = find(db, 'Bench Press (Barbell)').id;
  const [heavy, light] = ['Heavy', 'Light'].map((name) => {
    const template = createTemplate(db, name);
    addExercise(db, 'template', template, bench);
    return template;
  });
  const train = (template: string, startedAt: string, weight: number | null) => {
    const id = startWorkout(db, day, 'Push', { holder: 'template', id: template });
    db.runSync('UPDATE workout SET started_at = ? WHERE id = ?', startedAt, id);
    if (weight === null) return id;
    const set = getExercises(db, 'workout', id)[0]!.sets[0]!.id;
    tickSet(db, set, true, { weight, reps: 5, distance_m: null, duration_s: null, weightUnit: 'kg' });
    finishWorkout(db, id);
    return id;
  };
  const last = (id: string) => lastTime(db, bench, getWorkout(db, id)!).map(({ weight }) => weight);
  train(heavy!, '2026-12-19T18:00:00.000Z', 100);
  const imported = log(db, '2026-12-20T18:00:00.000Z', 'heavy', { 'Bench Press (Barbell)': [[110, 5]] });
  train(light!, '2026-12-22T18:00:00.000Z', 60);
  const now = train(heavy!, '2026-12-23T18:00:00.000Z', null);
  assert.deepEqual(last(now), [60], 'the latest workout, whichever it is');
  changeSettings(db, { lastTime: 'template' });
  assert.deepEqual(last(now), [110], 'one from another app only has the name');
  removeWorkout(db, imported);
  assert.deepEqual(last(now), [100]);
  db.runSync('UPDATE workout SET template_id = NULL WHERE id = ?', now);
  assert.deepEqual(last(now), [60], 'without a template, it’s any workout');
});

test('last time is the latest finished workout before this one', () => {
  const { db } = phone();
  const bench = find(db, 'Bench Press (Barbell)').id;
  const sets = (id: string) =>
    lastTime(db, bench, getWorkout(db, id)!).map((set) => showSet('weight_reps', set, unitsFor('kg'), true));
  const first = log(db, '2026-12-19T18:00:00.000Z', 'Push', {
    'Bench Press (Barbell)': [
      [60, 8],
      [60, 6],
    ],
  });
  const second = log(db, '2026-12-22T18:00:00.000Z', 'Push', { 'Bench Press (Barbell)': [[60, 12]] });
  const running = startWorkout(db, day, 'Push');
  addExercise(db, 'workout', running, bench);
  assert.deepEqual(sets(running), ['60 × 12']);
  assert.deepEqual(sets(second), ['60 × 8', '60 × 6'], 'looking back, it shows the one before');
  assert.deepEqual(sets(first), []);
  removeWorkout(db, second);
  assert.deepEqual(sets(running), ['60 × 8', '60 × 6']);
});

test('records are beaten, never just set for the first time', () => {
  const { db } = phone();
  const bench = find(db, 'Bench Press (Barbell)').id;
  const row = find(db, 'Bent Over Row (Barbell)').id;
  const one = log(db, '2026-12-01T18:00:00.000Z', 'A', { 'Bench Press (Barbell)': [[60, 8]] });
  const same = log(db, '2026-12-03T18:00:00.000Z', 'B', {
    'Bench Press (Barbell)': [[60, 8]],
    'Bent Over Row (Barbell)': [[60, 8]],
  });
  const moreReps = log(db, '2026-12-05T18:00:00.000Z', 'C', { 'Bench Press (Barbell)': [[60, 10]] });
  const heavier = log(db, '2026-12-07T18:00:00.000Z', 'D', {
    'Bench Press (Barbell)': [[70, 2]],
    'Bent Over Row (Barbell)': [[50, 8]],
  });
  const found = records(db);
  assert.equal(found.get(one), undefined);
  assert.equal(found.get(same), undefined);
  assert.deepEqual(found.get(moreReps), new Set([bench]), 'a higher estimated one-rep max');
  assert.deepEqual(found.get(heavier), new Set([bench]), 'a heavier weight');
  assert.equal(
    [...found.values()].some((set) => set.has(row)),
    false,
  );
  assert.deepEqual(
    records(db, heavier).get(heavier),
    found.get(heavier),
    'looking at one workout gives the same answer',
  );
  assert.equal(records(db, same).get(same), undefined);
});

test('an exercise shows every time it was done', () => {
  const { db } = phone();
  log(db, '2026-12-19T18:00:00.000Z', 'Push', {
    'Bench Press (Barbell)': [
      [60, 8],
      [60, 6],
    ],
  });
  log(db, '2026-12-22T18:00:00.000Z', 'Push', { 'Bench Press (Barbell)': [[60, 12]] });
  const past = pastSets(db, find(db, 'Bench Press (Barbell)').id);
  assert.deepEqual(
    past.map(({ day: when, sets }) => [when, sets.length]),
    [
      ['2026-12-22', 1],
      ['2026-12-19', 2],
    ],
  );
  const detail = getExercise(db, find(db, 'Bench Press (Barbell)').id)!;
  assert.equal(detail.primary, 'chest');
  assert.match(detail.instructions!, /bench/);
});

test('deleted workouts leave no trace on the day', () => {
  const { db } = phone();
  const id = startWorkout(db, day, 'Morning workout');
  const own = createExercise(db, 'Zercher carry', 'weight_reps', 'back');
  addExercise(db, 'workout', id, own);
  renameWorkout(db, id, 'Carries');
  assert.equal(getWorkout(db, id)!.name, 'Carries');
  removeWorkout(db, id);
  assert.equal(currentWorkout(db), null);
  assert.deepEqual(workoutsOn(db, day), []);
  const made = allExercises(db).find((e) => e.id === own)!;
  assert.deepEqual([made.timesUsed, made.muscles, made.kind], [0, 'back', 'strength']);
});

test('updating from 0.1.3 renames exercises and keeps every workout', () => {
  const { ref } = phone();
  const db = emptyDatabase();
  db.execSync(migrations[0]!);
  db.execSync('PRAGMA user_version = 1');
  db.execSync(`
    INSERT INTO profile (id, weight_unit) VALUES (1, 'lb');
    INSERT INTO exercise (id, name, tracking, source) VALUES
      ('fed:Barbell_Squat', 'Barbell Squat', 'weight_reps', 'free_exercise_db'),
      ('mine', 'Barbell Squat', 'weight_reps', 'user');
    INSERT INTO workout (id, name, log_date, started_at, finished_at)
      VALUES ('w', 'Evening workout', '${day}', '${day}T18:00:00.000Z', '${day}T19:00:00.000Z');
    INSERT INTO workout_exercise (id, workout_id, exercise_id, position) VALUES ('we', 'w', 'fed:Barbell_Squat', 1);
    INSERT INTO workout_set (id, workout_exercise_id, position, weight, weight_unit, reps, completed_at)
      VALUES ('s', 'we', 1, 225, 'lb', 5, '${day}T18:10:00.000Z');`);
  setUp(db, ref, 'kg');
  assert.deepEqual(outline(db, 'workout', 'w', 'lb'), ['Squat (Barbell): 225 × 5']);
  assert.equal(allExercises(db).find((e) => e.id === 'mine')!.name, 'Barbell Squat', 'your own names are yours');
  assert.equal(find(db, 'Ankle Circles').kind, 'stretch');
  assert.equal(db.getFirstSync<{ unit: string }>('SELECT weight_unit AS unit FROM profile')!.unit, 'lb');
});

test('warm-up sets go in front, in place of the ones not done yet', () => {
  const { db } = phone();
  const id = startWorkout(db, day, 'Push');
  const bench = addExercise(db, 'workout', id, find(db, 'Bench Press (Barbell)').id, ['warmup', 'normal', 'normal']);
  const [first, second] = getExercises(db, 'workout', id)[0]!.sets;
  saveNumbers(db, 'workout', second!.id, {
    weight: 100,
    weightUnit: 'kg',
    reps: 5,
    distance_m: null,
    duration_s: null,
  });
  const shown = () => getExercises(db, 'workout', id)[0]!.sets.map((s) => `${s.type[0]}${s.weight ?? ''}`);
  const steps = [
    { weight: 20, reps: 10 },
    { weight: 50, reps: 5 },
  ];
  addWarmUps(db, 'workout', bench, steps, 'kg');
  assert.deepEqual(shown(), ['w20', 'w50', 'n100', 'n']);

  // One that's ticked stays, and the rest are worked out again.
  tickSet(db, getExercises(db, 'workout', id)[0]!.sets[0]!.id, true);
  addWarmUps(db, 'workout', bench, [{ weight: 60, reps: 5 }], 'kg');
  assert.deepEqual(shown(), ['w20', 'w60', 'n100', 'n']);
  assert.ok(!getExercises(db, 'workout', id)[0]!.sets.some((s) => s.id === first!.id));
});

test('another exercise takes over the sets that are left', () => {
  const { db } = phone();
  const id = startWorkout(db, day, 'Push');
  const bench = addExercise(db, 'workout', id, find(db, 'Bench Press (Barbell)').id, ['normal', 'normal', 'normal']);
  addExercise(db, 'workout', id, find(db, 'Plank').id);
  const numbers = { weight: 100, weightUnit: 'kg', reps: 5, distance_m: null, duration_s: null } as const;
  for (const set of getExercises(db, 'workout', id)[0]!.sets) saveNumbers(db, 'workout', set.id, numbers);
  const names = () => getExercises(db, 'workout', id).map((e) => `${e.name} ${e.sets.length}`);

  const same = swapExercise(db, 'workout', bench, find(db, 'Incline Bench Press (Barbell)').id);
  assert.equal(same, bench, 'nothing was done yet');
  assert.deepEqual(names(), ['Incline Bench Press (Barbell) 3', 'Plank 1']);
  assert.equal(outline(db, 'workout', id)[0], 'Incline Bench Press (Barbell): 5, 5, 5', 'the reps stay');

  tickSet(db, getExercises(db, 'workout', id)[0]!.sets[0]!.id, true, numbers);
  const next = swapExercise(db, 'workout', bench, find(db, 'Bench Press (Dumbbell)').id);
  assert.notEqual(next, bench);
  assert.deepEqual(names(), ['Incline Bench Press (Barbell) 1', 'Bench Press (Dumbbell) 2', 'Plank 1']);
  // With everything done, there's a set to start with.
  swapExercise(db, 'workout', bench, find(db, 'Plank').id);
  assert.deepEqual(names(), ['Incline Bench Press (Barbell) 1', 'Plank 1', 'Bench Press (Dumbbell) 2', 'Plank 1']);
});

test('notes, effort and the bar', () => {
  const { db, ref } = phone();
  const id = startWorkout(db, day, 'Push');
  const bench = find(db, 'Bench Press (Barbell)').id;
  const row = addExercise(db, 'workout', id, bench);
  noteWorkout(db, id, 'Felt strong');
  noteExercise(db, 'workout', row, 'Paused');
  pinNote(db, bench, 'Rack at 4');
  setBar(db, bench, 15);
  setEffort(db, getExercises(db, 'workout', id)[0]!.sets[0]!.id, 8.5);
  const [exercise] = getExercises(db, 'workout', id);
  assert.deepEqual(
    [getWorkout(db, id)!.notes, exercise!.notes, exercise!.pinnedNote, exercise!.barKg, exercise!.sets[0]!.rpe],
    ['Felt strong', 'Paused', 'Rack at 4', 15, 8.5],
  );
  tickSet(db, exercise!.sets[0]!.id, true, {
    weight: 80,
    weightUnit: 'kg',
    reps: 5,
    distance_m: null,
    duration_s: null,
  });
  finishWorkout(db, id);
  const template = templateFromWorkout(db, id, 'Push');
  const planned = getExercises(db, 'template', template)[0]!;
  assert.equal(planned.notes, null, 'a note for one time isn’t for every time');
  noteExercise(db, 'template', planned.id, 'Slow on the way down');
  const next = startWorkout(db, day, 'Push', { holder: 'template', id: template });
  assert.equal(getExercises(db, 'workout', next)[0]!.notes, 'Slow on the way down');
  setUp(db, ref, 'kg'); // the app starts again, and its own list doesn't touch them
  assert.equal(getExercises(db, 'workout', id)[0]!.pinnedNote, 'Rack at 4');
});

test('a workout from a day gone by', () => {
  const { db } = phone();
  const template = createTemplate(db, 'Legs');
  addExercise(db, 'template', template, find(db, 'Squat (Barbell)').id, ['normal', 'normal']);
  const [planned] = getExercises(db, 'template', template)[0]!.sets;
  saveNumbers(db, 'template', planned!.id, {
    weight: 100,
    weightUnit: 'kg',
    reps: 5,
    distance_m: null,
    duration_s: null,
  });

  const running = startWorkout(db, day, 'Today');
  const id = logWorkout(db, '2026-12-20', 'Legs', new Date(2026, 11, 20, 17), { holder: 'template', id: template });
  assert.equal(currentWorkout(db)!.id, running, 'the one that’s going on isn’t touched');
  assert.equal(pastWorkouts(db)[0]!.sets, 0, 'nothing counts until it’s ticked');
  tickSet(db, getExercises(db, 'workout', id)[0]!.sets[0]!.id, true);
  assert.equal(pastWorkouts(db)[0]!.sets, 1);

  moveWorkout(db, id, { day: '2026-12-19', start: new Date(2026, 11, 19, 7, 30), minutes: 45 });
  const moved = getWorkout(db, id)!;
  assert.equal(moved.day, '2026-12-19');
  assert.equal(Date.parse(moved.finishedAt!) - Date.parse(moved.startedAt), 45 * 60_000);
  assert.deepEqual(workoutsOn(db, '2026-12-20'), []);
  assert.deepEqual(daysWithWorkouts(db, '2026-12'), [moved.day], 'green in the calendar');
});

test('a set can be a record as soon as it’s ticked', () => {
  const { db } = phone();
  log(db, '2026-12-01T17:00:00.000Z', 'Push', { 'Bench Press (Barbell)': [[100, 5]] }); // prettier-ignore
  const id = startWorkout(db, day, 'Push');
  addExercise(db, 'workout', id, find(db, 'Bench Press (Barbell)').id, ['warmup', 'normal', 'normal', 'normal']);
  addExercise(db, 'workout', id, find(db, 'Overhead Press (Barbell)').id);
  const [bench, press] = getExercises(db, 'workout', id);
  const sets = bench!.sets.map((set) => set.id);
  const tick = (at: number, weight: number, reps: number) =>
    tickSet(db, sets[at]!, true, { weight, weightUnit: 'kg', reps, distance_m: null, duration_s: null });
  const beaten = () => {
    const [exercise] = getExercises(db, 'workout', id);
    const found = recordSets(db, id, exercise!);
    return sets.map((set) => found.has(set));
  };
  tick(0, 200, 1);
  tick(1, 100, 5);
  assert.deepEqual(beaten(), [false, false, false, false], 'the same as last time, and a warm-up never counts');
  tick(2, 100, 6);
  assert.deepEqual(beaten(), [false, false, true, false], 'one more rep is a better one-rep max');
  tick(3, 100, 6);
  assert.deepEqual(beaten(), [false, false, true, false], 'doing it again isn’t');

  tickSet(db, press!.sets[0]!.id, true, { weight: 60, weightUnit: 'kg', reps: 5, distance_m: null, duration_s: null });
  assert.equal(recordSets(db, id, getExercises(db, 'workout', id)[1]!).size, 0, 'the first time has nothing to beat');
  finishWorkout(db, id);
  assert.deepEqual([...records(db, id).get(id)!], [bench!.exerciseId], 'and the history says the same');
});

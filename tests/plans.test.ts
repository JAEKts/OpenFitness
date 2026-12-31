import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { allExercises } from '../src/db/exercises.ts';
import { addFolder, getFolders, moveFolder, openFolder, putInFolder, removeFolder } from '../src/db/folders.ts';
import { addProgram } from '../src/db/programs.ts';
import { addExercise, getExercises, raiseWeight, setRange, tickSet } from '../src/db/sets.ts';
import {
  besideTemplate,
  createTemplate,
  getTemplates,
  goesBeyondTemplate,
  moveTemplate,
  updateTemplate,
} from '../src/db/templates.ts';
import { startWorkout } from '../src/db/workouts.ts';
import { allEquipment, equipmentOf, equipmentText, readEquipment } from '../src/lib/equipment.ts';
import { hintsFor } from '../src/lib/hints.ts';
import { gymPlates } from '../src/lib/plates.ts';
import { plannedText, programs } from '../src/lib/programs.ts';
import { nextWeight, rangeText, smallestStep } from '../src/lib/progression.ts';
import { readWorkouts } from '../src/lib/read-workouts.ts';
import { repRecords } from '../src/lib/rep-records.ts';
import { templateText, workoutText } from '../src/lib/share-text.ts';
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

const set = (weight: number | null, reps: number | null, type: SetType = 'normal') => ({
  id: `${type} ${weight} ${reps}`,
  type,
  weight,
  weightUnit: 'lb' as const,
  reps,
  distance_m: null,
  duration_s: null,
  rpe: null,
  done: true,
});

test('folders keep templates together', () => {
  const { db } = phone();
  const [push, pull, legs] = ['Push', 'Pull', 'Legs'].map((name) => createTemplate(db, name)) as [
    string,
    string,
    string,
  ];
  const winter = addFolder(db, 'Winter');
  const summer = addFolder(db, 'Summer');
  for (const id of [push, legs]) putInFolder(db, id, winter);
  assert.deepEqual(
    getTemplates(db).map(({ folderId }) => folderId),
    [winter, null, winter],
  );
  // Moving steps over what isn't in the same folder.
  moveTemplate(db, legs, 'up');
  assert.deepEqual(
    besideTemplate(db, push).map(({ name }) => name),
    ['Legs', 'Push'],
  );
  moveTemplate(db, legs, 'up');
  assert.deepEqual(
    getTemplates(db).map(({ name }) => name),
    ['Legs', 'Pull', 'Push'],
    'it’s at the top already',
  );

  moveFolder(db, summer, 'up');
  openFolder(db, winter, false);
  assert.deepEqual(
    getFolders(db).map(({ name, isOpen }) => [name, isOpen]),
    [
      ['Summer', true],
      ['Winter', false],
    ],
  );
  putInFolder(db, pull, summer);
  removeFolder(db, winter);
  assert.deepEqual(
    getTemplates(db).map(({ folderId }) => folderId),
    [null, summer, null],
    'its templates stay',
  );
  removeFolder(db, summer, true);
  assert.deepEqual(
    getTemplates(db).map(({ name }) => name),
    ['Legs', 'Push'],
    'or go with it',
  );
});

test('every program can be made from the exercise list', () => {
  const { db } = phone();
  const names = new Map(allExercises(db).map(({ name, tracking }) => [name, tracking]));
  for (const { workouts } of programs) {
    for (const planned of workouts.flatMap(({ exercises }) => exercises)) {
      const tracking = names.get(planned.exercise);
      assert.ok(tracking, `${planned.exercise} is in the list`);
      assert.equal(tracking === 'duration', 'seconds' in planned, `${planned.exercise} goes by time or by reps`);
    }
  }
  assert.equal(new Set(programs.flatMap(({ workouts }) => workouts.map(({ name }) => name))).size, 15, 'no name twice');

  const [fullBody] = programs;
  const folder = addProgram(db, fullBody!);
  const templates = getTemplates(db);
  assert.deepEqual(
    templates.map(({ name, folderId }) => [name, folderId]),
    [
      ['Full body A', folder],
      ['Full body B', folder],
    ],
  );
  const [squat, , , , plank] = getExercises(db, 'template', templates[0]!.id);
  assert.deepEqual([squat!.name, squat!.range, squat!.sets.length], ['Squat (Barbell)', [5, 8], 3]);
  assert.deepEqual([plank!.range, plank!.sets[0]!.duration_s], [null, 30]);
  addProgram(db, fullBody!);
  assert.deepEqual([getFolders(db)[1]!.name, getTemplates(db)[2]!.name], ['Full body 2', 'Full body A 2']);
  assert.equal(plannedText(fullBody!.workouts[0]!.exercises[0]!), '3 × 5–8');
  assert.equal(plannedText(fullBody!.workouts[0]!.exercises[4]!), '3 × 30 s');
});

test('a range goes from the template to the workout, and back', () => {
  const { db } = phone();
  const bench = allExercises(db).find(({ name }) => name === 'Bench Press (Barbell)')!.id;
  const template = createTemplate(db, 'Push');
  const row = addExercise(db, 'template', template, bench, ['normal', 'normal']);
  setRange(db, 'template', row, [8, 6]);
  assert.deepEqual(getExercises(db, 'template', template)[0]!.range, [6, 8], 'the smaller one first');

  const workout = startWorkout(db, '2026-12-28', 'Push', { holder: 'template', id: template });
  const [exercise] = getExercises(db, 'workout', workout);
  assert.deepEqual(exercise!.range, [6, 8]);
  assert.deepEqual(hintsFor(exercise!.sets, [], 'lb', exercise!.range)[1], {
    weight: null,
    weightUnit: 'lb',
    reps: 6,
    distance_m: null,
    duration_s: null,
  });
  raiseWeight(db, exercise!.id, 190, 'lb', 6);
  const [first] = getExercises(db, 'workout', workout)[0]!.sets;
  assert.deepEqual([first!.weight, first!.weightUnit, first!.reps], [190, 'lb', 6]);
  tickSet(db, first!.id, true, first!);
  assert.equal(goesBeyondTemplate(db, template, workout), true, 'it has weights now');
  updateTemplate(db, template, workout);
  assert.equal(goesBeyondTemplate(db, template, workout), false);
  setRange(db, 'workout', exercise!.id, [8, 10]);
  assert.equal(goesBeyondTemplate(db, template, workout), true, 'and another range');
  updateTemplate(db, template, workout);
  assert.deepEqual(getExercises(db, 'template', template)[0]!.range, [8, 10]);
  setRange(db, 'template', row, null);
  assert.equal(getExercises(db, 'template', template)[0]!.range, null);
});

test('more weight once every set gets to the top of the range', () => {
  const step = 5;
  assert.equal(nextWeight([set(185, 8), set(185, 8), set(185, 9)], [6, 8], step, 'lb'), 190);
  assert.equal(nextWeight([set(185, 8), set(185, 7)], [6, 8], step, 'lb'), null, 'one set fell short');
  assert.equal(nextWeight([set(185, 8), set(175, 8)], [6, 8], step, 'lb'), null, 'not the same weight');
  assert.equal(nextWeight([set(95, 5, 'warmup'), set(185, 8), set(135, 5, 'drop')], [6, 8], step, 'lb'), 190);
  assert.equal(nextWeight([set(185, 8)], null, step, 'lb'), null, 'no range to go by');
  assert.equal(nextWeight([], [6, 8], step, 'lb'), null);
  assert.equal(nextWeight([set(null, 12)], [8, 12], step, 'lb'), null, 'nothing on the bar');
  assert.equal(nextWeight([set(100, 5)], [5, 5], 2.5, 'kg'), 47.5, 'one you can load, in the unit you use now');

  assert.equal(smallestStep('barbell', gymPlates.lb, 'lb'), 5, 'one small plate on each side');
  assert.equal(smallestStep('barbell', [45, 25, 10, 5, 2.5, 1.25], 'lb'), 2.5);
  assert.equal(smallestStep('dumbbell', gymPlates.lb, 'lb'), 5);
  assert.equal(smallestStep('machine', gymPlates.kg, 'kg'), 2.5);
  assert.deepEqual([rangeText([6, 8]), rangeText([5, 5])], ['6–8', '5']);
});

test('the best weight for every number of reps', () => {
  const past = [
    { day: '2026-12-20', sets: [set(185, 5), set(135, 12), set(225, 1, 'warmup')] },
    { day: '2026-12-13', sets: [set(185, 5), set(205, 2)] },
  ];
  assert.deepEqual(repRecords(past, 'lb'), [
    { from: 1, reps: 2, weight: 205, day: '2026-12-13' },
    { from: 3, reps: 5, weight: 185, day: '2026-12-13' },
    { from: 6, reps: 12, weight: 135, day: '2026-12-20' },
  ]);
  assert.deepEqual(repRecords([], 'lb'), []);
});

test('a shared workout reads back the same', () => {
  const units = unitsFor('lb');
  const exercises = [
    {
      name: 'Leg Press',
      tracking: 'weight_reps' as const,
      range: null,
      notes: 'Feet high',
      sets: [set(90, 10, 'warmup'), set(1000, 8), set(62.5, 6), { ...set(50, 5), done: false }, set(80, 12, 'drop')],
    },
    {
      name: 'Pull-Up',
      tracking: 'bodyweight_reps' as const,
      range: null,
      notes: null,
      sets: [set(null, 8), set(-20, 10)],
    },
    {
      name: 'Plank',
      tracking: 'duration' as const,
      range: null,
      notes: null,
      sets: [{ ...set(null, null), duration_s: 75 }],
    },
  ];
  const startedAt = new Date(2026, 11, 28, 18, 5).toISOString();
  const text = workoutText({ name: 'Legs', day: '2026-12-28', startedAt, notes: 'Slept well' }, exercises, units);
  assert.match(text, /^Legs\nDecember 28, 2026 at 6:05/);
  const [workout] = readWorkouts(text, 'kg').workouts;
  assert.deepEqual([workout!.name, workout!.startedAt, workout!.notes], ['Legs', startedAt, 'Slept well']);
  assert.deepEqual(
    workout!.exercises.map(({ name, notes, sets }) => [
      name,
      notes,
      sets.map(({ type, weight, weightUnit, reps, duration_s }) => [type, weight, weightUnit, reps, duration_s]),
    ]),
    [
      [
        'Leg Press',
        'Feet high',
        [
          ['warmup', 90, 'lb', 10, null],
          ['normal', 1000, 'lb', 8, null],
          ['normal', 62.5, 'lb', 6, null],
          ['drop', 80, 'lb', 12, null],
        ],
      ],
      [
        'Pull-Up',
        null,
        [
          ['normal', null, null, 8, null],
          ['normal', -20, 'lb', 10, null],
        ],
      ],
      ['Plank', null, [['normal', null, null, null, 75]]],
    ],
  );
  assert.equal(
    templateText({ name: 'Legs' }, [{ ...exercises[0]!, range: [6, 8] }, exercises[2]!], units),
    'Legs\n\n4 × Leg Press, 6–8 reps\n1 × Plank, 1:15',
  );
});

test('exercises go by what you have', () => {
  const { db } = phone();
  const all = allExercises(db);
  assert.ok(all.filter((exercise) => equipmentOf(exercise) === 'Dumbbells').length > 100);
  for (const kind of allEquipment)
    assert.ok(
      all.some((exercise) => equipmentOf(exercise) === kind),
      kind,
    );
  assert.equal(equipmentOf({ name: 'My curl (Dumbbell)', equipment: null }), 'Dumbbells', 'one of your own');
  assert.equal(equipmentOf({ name: 'Sled', equipment: null }), 'Other things');
  assert.deepEqual(readEquipment('Dumbbells,Jetpack,Bands'), ['Dumbbells', 'Bands']);
  assert.deepEqual(readEquipment(null), []);
  assert.equal(equipmentText(['Dumbbells', 'Bands']), 'Dumbbells and bands');
  assert.equal(equipmentText(['Dumbbells', 'Bands', 'Cables']), '3 kinds of equipment');
});

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { allExercises, createExercise } from '../src/db/exercises.ts';
import { pastWorkouts } from '../src/db/history.ts';
import { importWorkouts, planImport } from '../src/db/import.ts';
import { getExercises } from '../src/db/sets.ts';
import { getTemplates } from '../src/db/templates.ts';
import type { Db } from '../src/db/types.ts';
import { removeWorkout } from '../src/db/workouts.ts';
import { readCsv } from '../src/lib/csv.ts';
import { showSet } from '../src/lib/set-summary.ts';
import { unitsFor } from '../src/lib/units.ts';
import { readStrong } from '../src/lib/strong.ts';
import { fixture, freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));

/** Made-up workouts in each of the layouts Strong has used over the years. */
const files = {
  // December 2026
  latest: fixture('strong.csv'),
  // Comma, no units in the headings
  older: `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2021-02-01 18:07:32,"Push",1h 5m,"Bench Press (Barbell)",1,60.0,8.0,0,0.0,"","",
2021-02-01 18:07:32,"Push",1h 5m,"Bench Press (Barbell)",2,62.5,6.0,0,0.0,"","",8.5
2021-02-01 18:07:32,"Push",1h 5m,"Pull Up",1,0.0,10.0,0,0.0,"","",
2021-02-01 18:07:32,"Push",1h 5m,"Bench Press (Barbell)",1,40.0,15.0,0,0.0,"","",
`,
  // Semicolons and unit columns
  android: `Date;Workout Name;Exercise Name;Set Order;Weight;Weight Unit;Reps;RPE;Distance;Distance Unit;Seconds;Notes;Workout Notes;Workout Duration
2020-06-01 07:00:00;"Pull";"Bent Over Row (Barbell)";1;62,5;kg;8;;;;0;"";"";45m
2020-06-01 07:00:00;"Pull";"Bent Over Row (Barbell)";Rest Timer;;;;;;;120;"";"";45m
2020-06-01 07:00:00;"Pull";"Running";1;;;;;5;km;1500;"";"";45m
`,
  // Units in the headings, but only the set's time in seconds
  numbered: `Workout #;Date;Workout Name;Duration (sec);Exercise Name;Set Order;Weight (kg);Reps;RPE;Distance (meters);Seconds;Notes;Workout Notes
1;2023-05-06 10:11:12;"Legs";3600;"Squat (Barbell)";"1";100.0;5;;;;"";""
1;2023-05-06 10:11:12;"Legs";3600;"Rowing (Machine)";"1";;;;2000.0;480;"";""
`,
};

const outline = (db: Db, id: string) =>
  getExercises(db, 'workout', id).map(
    ({ name, tracking, sets }) =>
      `${name}: ${sets.map((s) => showSet(tracking, s, unitsFor(s.weightUnit ?? 'kg')) + (s.type === 'normal' ? '' : ` ${s.type}`)).join(', ')}`,
  );
const load = (db: Db, text: string, templates: string[] = []) =>
  importWorkouts(db, readStrong(text, 'lb').workouts, templates);

test('reads CSV with quotes, line breaks and other separators', () => {
  assert.deepEqual(readCsv('a,b\r\n"1,5","say ""hi""\nthere"\r\n,2\n\n'), [
    ['a', 'b'],
    ['1,5', 'say "hi"\nthere'],
    ['', '2'],
  ]);
  assert.deepEqual(readCsv('a;b\n1,5;x'), [
    ['a', 'b'],
    ['1,5', 'x'],
  ]);
  assert.deepEqual(readCsv('a,b\n5" pipe,"x"'), [
    ['a', 'b'],
    ['5" pipe', 'x'],
  ]);
});

test('the newest Strong file comes in whole', () => {
  const { db } = phone();
  const { workouts, saysUnit } = readStrong(files.latest, 'kg');
  assert.equal(saysUnit, true);
  const [legs, run] = workouts;
  assert.equal(legs!.startedAt, '2026-11-03T01:30:15.000Z', 'the time zone counts');
  assert.deepEqual([legs!.day, legs!.seconds, legs!.notes], ['2026-11-02', 2705, 'Slept badly, felt fine']);
  assert.deepEqual(
    legs!.exercises.map(({ restSeconds, group, notes }) => [restSeconds, group, notes]),
    [
      [90, null, null],
      [null, 'A', 'Seat on "4"'],
      [null, 'A', null],
    ],
  );
  assert.equal(legs!.exercises[0]!.sets[1]!.rpe, 8);
  assert.ok(Math.abs(run!.exercises[0]!.sets[0]!.distance_m! - 5000) < 0.1);

  load(db, files.latest);
  const past = pastWorkouts(db);
  assert.deepEqual(
    past.map(({ name, sets }) => [name, sets]),
    [
      ['Leg Day', 3],
      ['Morning Workout', 1],
      ['Leg Day', 4],
    ],
  );
  const first = past[2]!;
  assert.equal(Date.parse(first.finishedAt!) - Date.parse(first.startedAt), 2_705_000);
  assert.deepEqual(outline(db, first.id), [
    'Squat (Barbell): 45 lb × 10 warmup, 185 lb × 5, 185 lb × 4 failure',
    'Leg Press: 270 lb × 12',
    'Plank: 1:15',
  ]);
  const groups = db.getAllSync<{ g: number }>(
    'SELECT superset_group AS g FROM workout_exercise WHERE workout_id = ? ORDER BY position',
    first.id,
  );
  assert.deepEqual(
    groups.map(({ g }) => g),
    [null, 1, 1],
  );
});

test('older Strong files work too', () => {
  const { db } = phone();
  const older = readStrong(files.older, 'kg');
  assert.equal(older.saysUnit, false, 'this layout never says kg or lb');
  assert.equal(readStrong(files.older, 'lb').workouts[0]!.exercises[0]!.sets[0]!.weightUnit, 'lb');
  assert.equal(older.workouts[0]!.seconds, 3900);

  importWorkouts(db, older.workouts, []);
  load(db, files.android);
  load(db, files.numbered);
  const [legs, push, pull] = pastWorkouts(db);
  assert.deepEqual(outline(db, legs!.id), ['Squat (Barbell): 100 kg × 5', 'Rowing (Machine): 2 km in 8:00']);
  assert.deepEqual(outline(db, push!.id), [
    'Bench Press (Barbell): 60 kg × 8, 62.5 kg × 6',
    'Pull-Up: 10 reps',
    'Bench Press (Barbell): 40 kg × 15',
  ]);
  assert.deepEqual(outline(db, pull!.id), ['Bent Over Row (Barbell): 62.5 kg × 8', 'Running: 5 km in 25:00']);
  assert.equal(readStrong(files.android, 'kg').workouts[0]!.exercises[0]!.restSeconds, 120);
  assert.equal(readStrong(files.android, 'kg').workouts[0]!.seconds, 2700);
});

const shared = `Leg Day
Monday, November 2, 2026 at 6:30 PM

Squat (Barbell)
W: 45 lb × 10 reps
Set 1: 185 lb × 5 reps
F: 185 lb × 4 reps


Pull Up
Keep the elbows in
Set 1: 8 reps
Set 2: +25 lb × 5 reps


Plank
Set 1: 1:15

https://link.strong.app/example

Morning Run
4 November 2026 at 07:05

Running
Set 1: 3.1 mi | 25:00
`;

test('shared text reads like the file', () => {
  const { workouts } = readStrong(shared, 'kg');
  assert.deepEqual(
    workouts.map(({ name, minute, seconds }) => [name, minute, seconds]),
    [
      ['Leg Day', '2026-11-02T18:30', null],
      ['Morning Run', '2026-11-04T07:05', null],
    ],
  );
  const [squat, pullUp, plank] = workouts[0]!.exercises;
  assert.deepEqual(
    squat!.sets.map((s) => [s.type, s.weight, s.weightUnit, s.reps]),
    [
      ['warmup', 45, 'lb', 10],
      ['normal', 185, 'lb', 5],
      ['failure', 185, 'lb', 4],
    ],
  );
  assert.deepEqual([pullUp!.name, pullUp!.notes], ['Pull Up', 'Keep the elbows in']);
  assert.deepEqual(
    pullUp!.sets.map((s) => [s.weight, s.reps]),
    [
      [null, 8],
      [25, 5],
    ],
  );
  assert.equal(plank!.sets[0]!.duration_s, 75);
  const run = workouts[1]!.exercises[0]!.sets[0]!;
  assert.deepEqual([Math.round(run.distance_m!), run.duration_s, run.reps, run.weight], [4989, 1500, null, null]);

  // The clocks phones use, with the odd spaces some of them print, and midnight done right.
  const start = (date: string) => readStrong(`A\n${date}\n\nPlank\nSet 1: 1:00`, 'kg').workouts[0]?.minute;
  assert.equal(start('Tuesday, March 4, 2025 at 6:30\u202fPM'), '2025-03-04T18:30');
  assert.equal(start('Tue, 1 Dec 2026, 00:05'), '2026-12-01T00:05');
  assert.equal(start('December 1, 2026 at 12:05 a.m.'), '2026-12-01T00:05');
  assert.equal(start('sometime last week'), undefined);
});

test('the same workout never comes in twice, whichever way it comes', () => {
  const { db } = phone();
  load(db, shared.split('\nhttps:')[0]!);
  assert.equal(pastWorkouts(db)[0]!.finishedAt, pastWorkouts(db)[0]!.startedAt, 'shared text has no duration');

  const file = readStrong(files.latest, 'lb').workouts;
  const plan = planImport(db, file);
  assert.deepEqual([plan.fresh, plan.known, plan.firstDay, plan.lastDay], [2, 1, '2026-11-02', '2026-11-09']);
  importWorkouts(db, file, []);
  importWorkouts(db, file, []);
  assert.equal(pastWorkouts(db).length, 3);
  const pasted = pastWorkouts(db)[2]!;
  assert.equal(pasted.startedAt, '2026-11-03T01:30:15.000Z', 'the file fills in the time it took');
  assert.equal(Date.parse(pasted.finishedAt!) - Date.parse(pasted.startedAt), 2_705_000);
  assert.equal(planImport(db, file).fresh, 0);

  removeWorkout(db, pasted.id);
  assert.equal(planImport(db, file).fresh, 1);
  importWorkouts(db, file, []);
  assert.equal(pastWorkouts(db).length, 3, 'importing again brings back a deleted one');
});

test('exercises are matched by name, and never merged', () => {
  const { db } = phone();
  const before = allExercises(db).length;
  createExercise(db, 'Sled Push', 'weight_reps');
  const line = (exercise: string, weight: string, reps: string, seconds = '') =>
    `2026-11-02 18:30:15,,Mixed,60,,${exercise},1,${weight},${reps},,,${seconds},,,`;
  const text = [
    files.latest.split('\n')[0],
    line('Overhead Press (Dumbbell)', '40', '8'), // another name for one of ours
    line('Hack Squat', '100', '8'), // so is this, but the file also has ours by its own name
    line('Hack Squat (Machine)', '120', '8'),
    line('Sled push', '90', '20'), // one the user made
    line('Mountain Climber', '', '', '45'), // ours counts reps
    line('Zottman Machine Thing', '30', '12'),
    line('Copenhagen Plank', '', '', '30'),
    line('Cossack Squat', '', '10'),
  ].join('\n');
  const { matches } = planImport(db, readStrong(text, 'lb').workouts);
  assert.deepEqual(
    matches.map(({ from, exerciseId, name, tracking }) => [
      from,
      exerciseId === null ? 'new' : 'known',
      name,
      tracking,
    ]),
    [
      ['Overhead Press (Dumbbell)', 'known', 'Standing Shoulder Press (Dumbbell)', 'weight_reps'],
      ['Hack Squat', 'new', 'Hack Squat', 'weight_reps'],
      ['Hack Squat (Machine)', 'known', 'Hack Squat (Machine)', 'weight_reps'],
      ['Sled push', 'known', 'Sled Push', 'weight_reps'],
      ['Mountain Climber', 'new', 'Mountain Climber (time)', 'duration'],
      ['Zottman Machine Thing', 'new', 'Zottman Machine Thing', 'weight_reps'],
      ['Copenhagen Plank', 'new', 'Copenhagen Plank', 'duration'],
      ['Cossack Squat', 'new', 'Cossack Squat', 'bodyweight_reps'],
    ],
  );
  load(db, text);
  load(db, text);
  assert.equal(allExercises(db).length, before + 1 + 5, 'importing again adds no exercise twice');
  assert.deepEqual(outline(db, pastWorkouts(db)[0]!.id).slice(4, 6), [
    'Mountain Climber (time): 0:45',
    'Zottman Machine Thing: 30 lb × 12',
  ]);
});

test('names in other alphabets stay apart', () => {
  const { db } = phone();
  const heading = files.latest.split('\n')[0];
  const row = (day: string, exercise: string) => `${day} 18:30:15,,Тренировка,60,,${exercise},1,60,8,,,,,,`;
  load(db, [heading, row('2026-11-02', 'Жим лёжа'), row('2026-11-02', 'Приседания')].join('\n'));
  load(db, [heading, row('2026-11-04', 'Приседания'), row('2026-11-04', 'Жим лёжа')].join('\n'));
  const [later, earlier] = pastWorkouts(db);
  assert.deepEqual(outline(db, later!.id), ['Приседания: 60 lb × 8', 'Жим лёжа: 60 lb × 8']);
  assert.deepEqual(outline(db, earlier!.id), ['Жим лёжа: 60 lb × 8', 'Приседания: 60 lb × 8']);
});

test('templates come from the latest workout of each name', () => {
  const { db } = phone();
  const text = [
    files.latest.split('\n')[0],
    '2026-11-02 18:30:15,,Push,60,,Bench Press (Barbell),1,90,12,,,,,,',
    '2026-11-09 18:30:15,,push,60,,Bench Press (Barbell),1,95,12,,,,,,',
    '2026-11-04 18:30:15,,Pull,60,,Bent Over Row (Barbell),1,65,12,,,,,,',
    '2026-11-05 18:30:15,,Evening Workout,60,,Plank,1,,,,,60,,,',
  ].join('\n');
  const { workouts } = readStrong(text, 'lb');
  assert.deepEqual(planImport(db, workouts).templates, [
    { name: 'push', lastDay: '2026-11-09', exists: false },
    { name: 'Pull', lastDay: '2026-11-04', exists: false },
  ]);
  importWorkouts(db, workouts, ['push', 'Pull']);
  const [push, pull] = getTemplates(db);
  assert.deepEqual([push!.name, pull!.name], ['push', 'Pull']);
  assert.equal(getExercises(db, 'template', push!.id)[0]!.sets[0]!.weight, 95);
  assert.deepEqual(
    planImport(db, workouts).templates.map((t) => t.exists),
    [true, true],
  );
});

test('anything else is turned away with a reason', () => {
  assert.throws(() => readStrong('Date,Food Name,Amount\n2026-01-01,Egg,1', 'kg'), /isn’t an export of workouts/);
  assert.deepEqual(readStrong('hello there', 'kg').workouts, []);
  assert.deepEqual(readStrong('', 'kg').workouts, []);
});

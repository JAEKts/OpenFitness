import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { pastWorkouts } from '../src/db/history.ts';
import { importWorkouts, planImport } from '../src/db/import.ts';
import { getExercises } from '../src/db/sets.ts';
import type { Db } from '../src/db/types.ts';
import { readWorkouts } from '../src/lib/read-workouts.ts';
import { showSet } from '../src/lib/set-summary.ts';
import { unitsFor } from '../src/lib/units.ts';
import { fixture, freshPhone } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));

/** Made-up workouts in the layout that Hevy's app writes with kilograms. */
const file = fixture('hevy.csv');
const outline = (db: Db, id: string) =>
  getExercises(db, 'workout', id).map(
    ({ name, tracking, group, sets }) =>
      `${group ?? '-'} ${name}: ${sets.map((s) => showSet(tracking, s, unitsFor(s.weightUnit ?? 'kg')) + (s.type === 'normal' ? '' : ` ${s.type}`)).join(', ')}`,
  );

test('a file from Hevy comes in whole', () => {
  const { db } = phone();
  const { workouts, saysUnit } = readWorkouts(`\uFEFF${file}`, 'lb');
  assert.equal(saysUnit, true);
  assert.deepEqual(
    workouts.map(({ name, minute, seconds, notes }) => [name, minute, seconds, notes]),
    [
      ['Push', '2026-11-09T18:30', 3720, null],
      ['Pull', '2026-11-04T07:05', 3300, 'Slept badly,\nfelt fine'],
      ['Evening workout 🏋️', '2026-11-02T20:10', 2100, null],
    ],
  );
  const [bench] = workouts[0]!.exercises;
  assert.equal(bench!.notes, 'Pause at the bottom');
  assert.deepEqual(
    bench!.sets.map(({ rpe }) => rpe),
    [null, 8, 10],
  );

  const plan = planImport(db, workouts);
  assert.deepEqual([plan.fresh, plan.sets, plan.firstDay, plan.lastDay], [3, 12, '2026-11-02', '2026-11-09']);
  assert.deepEqual(
    plan.templates.map(({ name }) => name),
    ['Push', 'Pull'],
    'a workout named after the time of day isn’t worth a template',
  );
  importWorkouts(db, workouts, []);
  importWorkouts(db, workouts, []);
  const past = pastWorkouts(db);
  assert.equal(past.length, 3, 'importing again adds nothing twice');
  assert.deepEqual(outline(db, past[0]!.id), [
    '- Bench Press (Barbell): 40 kg × 10 warmup, 82.5 kg × 6, 82.5 kg × 5 failure',
    '1 Pec Deck (Machine): 55 kg × 12',
    '1 Triceps Rope Pushdown (Cable): 25 kg × 12, 15 kg × 10 drop',
  ]);
  assert.deepEqual(outline(db, past[1]!.id), [
    '- Pull-Up (Assisted): -20 kg × 8',
    '- Close-Grip Lat Pulldown (Cable): 60 kg × 10',
    '- Gorilla Row (Kettlebell): 24 kg × 10',
  ]);
  assert.deepEqual(outline(db, past[2]!.id), ['- Treadmill: 5 km in 25:00', '- Plank: 1:15', '- Chin-Up: 9 reps']);
});

test('pounds, miles and the website’s dates work too', () => {
  const heading = (weight: string, distance: string) =>
    `title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,${weight},reps,${distance},duration_seconds,rpe`;
  const read = (when: string, end: string) =>
    readWorkouts(
      [
        heading('weight_lbs', 'distance_miles'),
        `Legs,"${when}","${end}",,Squat (Barbell),,,0,normal,225,5,,0,`,
        `Legs,"${when}","${end}",,Squat (Barbell),,,0,normal,135,12,,0,`,
        `Legs,"${when}","${end}",,Running,,,0,normal,,,1.5,720,`,
      ].join('\r\n'),
      'kg',
    ).workouts[0]!;
  const legs = read('Jan 26, 2026, 6:03 PM', 'Jan 26, 2026, 7:00 PM');
  assert.deepEqual([legs.minute, legs.seconds], ['2026-01-26T18:03', 3420]);
  assert.deepEqual(
    legs.exercises.map(({ name, sets }) => [name, sets.length]),
    [
      ['Squat (Barbell)', 1],
      ['Squat (Barbell)', 1],
      ['Running', 1],
    ],
    'the same exercise again starts over at set 0',
  );
  const [squat, , run] = legs.exercises.map(({ sets }) => sets[0]!);
  assert.deepEqual([squat!.weight, squat!.weightUnit, squat!.duration_s], [225, 'lb', null]);
  assert.deepEqual([Math.round(run!.distance_m!), run!.duration_s, run!.reps, run!.weight], [2414, 720, null, null]);

  assert.equal(read('26.01.2026, 18:03', '26.01.2026, 19:00').minute, '2026-01-26T18:03');
  assert.equal(read('2026-01-26 18:03:00', '2026-01-26 19:00:00').minute, '2026-01-26T18:03');
  assert.throws(() => read('6 Eyl 2026, 18:00', '6 Eyl 2026, 19:00'), /Set Hevy to English/);
});

test('what Hevy took over from Strong isn’t added twice', () => {
  const { db } = phone();
  const strong = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2026-11-09 18:30:12,"Push",1h 2m,"Bench Press (Barbell)",1,82.5,6,0,0,"","",
`;
  importWorkouts(db, readWorkouts(strong, 'kg').workouts, []);
  const { fresh, known } = planImport(db, readWorkouts(file, 'kg').workouts);
  assert.deepEqual([fresh, known], [2, 1]);
});

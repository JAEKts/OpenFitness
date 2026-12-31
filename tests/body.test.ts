import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';

import { getWeighIn, saveWeighIn } from '../src/db/body.ts';
import { getGoalWithStart, setGoal, setGoalWeight } from '../src/db/goals.ts';
import { importMeasurements, newMeasurements } from '../src/db/import-measurements.ts';
import {
  addMeasure,
  changeMeasure,
  getMeasurements,
  latestMeasurements,
  ownMeasures,
  removeMeasure,
  removeMeasurement,
  restoreMeasurement,
  saveMeasurement,
} from '../src/db/measurements.ts';
import {
  addPhoto,
  changePhoto,
  comparable,
  countPhotos,
  deletePhoto,
  getPhoto,
  getPhotos,
  getPicture,
  nextPose,
  packPhotos,
  setUpPhotos,
  unpackPhotos,
} from '../src/db/photos.ts';
import { getReport, reportToShow, spanOf, stepPeriod, trainingIn } from '../src/db/report.ts';
import { addExercise, addSet, getExercises, tickSet } from '../src/db/sets.ts';
import { getSettings } from '../src/db/settings.ts';
import type { Db } from '../src/db/types.ts';
import { logWorkout } from '../src/db/workouts.ts';
import { pictureUri } from '../src/lib/bytes.ts';
import { apartText, timeBetween } from '../src/lib/compare.ts';
import { arrival, isOpposite } from '../src/lib/goal-weight.ts';
import { allMeasurables, chosenMeasures, isLikely, showMeasure } from '../src/lib/measures.ts';
import { orderedParts, progressCharts } from '../src/lib/parts.ts';
import { readMeasurements } from '../src/lib/read-measurements.ts';
import { changeText, comparedText, hoursText, periodName, reportText } from '../src/lib/report-text.ts';
import { unitsFor } from '../src/lib/units.ts';
import { freshPhone, wrap } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));

const picture = (first: number) => ({ image: new Uint8Array([first, 2, 3]), small: new Uint8Array([first]) });

test('a tape goes around you once a day, and blood pressure can be taken twice', () => {
  const { db } = phone();
  saveMeasurement(db, '2026-03-02', { kind: 'waist', value: 35, second: null, unit: 'in' });
  const waist = saveMeasurement(db, '2026-03-02', { kind: 'waist', value: 34.5, second: null, unit: 'in' });
  saveMeasurement(db, '2026-04-02', { kind: 'waist', value: 86, second: null, unit: 'cm' });
  for (const value of [121, 117])
    saveMeasurement(db, '2026-03-02', { kind: 'blood_pressure', value, second: 76, unit: 'mmHg' });
  assert.deepEqual(
    getMeasurements(db, 'waist').map(({ value, unit }) => `${value} ${unit}`),
    ['34.5 in', '86 cm'],
  );
  assert.equal(getMeasurements(db, 'blood_pressure').length, 2);
  assert.deepEqual(
    latestMeasurements(db).map((one) => `${one.kind} ${showMeasure(one, 'in')}`),
    ['waist 33.9 in', 'blood_pressure 117/76 mmHg'],
  );
  removeMeasurement(db, waist);
  assert.equal(getMeasurements(db, 'waist').length, 1);
  restoreMeasurement(db, waist);
  assert.equal(getMeasurements(db, 'waist').length, 2);
});

test('what nobody measures is a slip of the finger', () => {
  const length = (value: number) => isLikely({ kind: 'waist', value, second: null, unit: 'in' });
  assert.ok(length(34.5));
  assert.ok(!length(345));
  assert.ok(isLikely({ kind: 'blood_pressure', value: 118, second: 76, unit: 'mmHg' }));
  assert.ok(!isLikely({ kind: 'blood_pressure', value: 76, second: 118, unit: 'mmHg' }), 'the wrong way around');
  assert.ok(!isLikely({ kind: 'blood_pressure', value: 118, second: null, unit: 'mmHg' }));
  assert.ok(!isLikely({ kind: 'body_fat', value: 0.18, second: null, unit: '%' }));
});

test('what was measured stays in the list', () => {
  const all = allMeasurables([{ id: 'own1', name: 'Sleep', unit: 'hours' }], 'in');
  const chosen = (setting: string | null, measured: string[]) =>
    chosenMeasures(setting, measured, all).map(({ kind }) => kind);
  assert.deepEqual(chosen(null, []), ['body_fat', 'waist']);
  assert.deepEqual(chosen('neck', ['hips']), ['hips', 'neck']);
  assert.deepEqual(chosen('own1,neck', []), ['neck', 'own1']);
  assert.deepEqual(chosen('', []), []);
});

test('something of your own to measure, in any unit', () => {
  const { db } = phone();
  const sleep = addMeasure(db, 'Sleep', 'hour');
  const pain = addMeasure(db, 'Knee pain', '');
  assert.equal(getSettings(db).measures, `body_fat,waist,${sleep},${pain}`, 'it shows with the usual ones');
  saveMeasurement(db, '2026-03-02', { kind: sleep, value: 7.25, second: null, unit: 'hour' });
  saveMeasurement(db, '2026-03-02', { kind: sleep, value: 1.5, second: null, unit: 'hour' });
  saveMeasurement(db, '2026-03-03', { kind: pain, value: 0, second: null, unit: '' });
  saveMeasurement(db, '2026-03-03', { kind: 'waist', value: 34.5, second: null, unit: 'in' });
  assert.equal(getMeasurements(db, sleep).length, 2, 'a nap counts too');

  changeMeasure(db, sleep, 'Sleep', 'hours');
  assert.deepEqual(
    latestMeasurements(db).map((one) => `${one.name}: ${showMeasure(one, 'cm')}`),
    ['Waist: 87.6 cm', 'Sleep: 1.5 hours', 'Knee pain: 0'],
  );
  const undo = removeMeasure(db, sleep);
  assert.deepEqual([ownMeasures(db).length, getMeasurements(db, sleep).length], [1, 0]);
  undo();
  assert.deepEqual([ownMeasures(db).length, getMeasurements(db, sleep).length], [2, 2]);

  // In inches it stays in inches, also for someone who measures the rest in centimeters.
  const wrist = addMeasure(db, 'Wrist', 'in');
  assert.equal(showMeasure({ kind: wrist, value: 7, second: null, unit: 'in' }, 'cm'), '7 in');
});

/** A new phone's database for the photos. */
function photoDatabase(): Db {
  const db = wrap(new DatabaseSync(':memory:'));
  setUpPhotos(db);
  return db;
}

test('a photo has its day and its side, and is really gone once it’s deleted', () => {
  const db = photoDatabase();
  const front = addPhoto(db, { day: '2026-03-02', pose: 'front' }, picture(11));
  const back = addPhoto(db, { day: '2026-03-02', pose: 'back' }, picture(22));
  const later = addPhoto(db, { day: '2026-04-06', pose: 'side' }, picture(33));
  assert.deepEqual(
    getPhotos(db).map(({ id }) => id),
    [later, front, back],
  );
  assert.deepEqual([...getPicture(db, back, 'image')!], [22, 2, 3]);
  assert.deepEqual([...getPicture(db, back, 'small')!], [22]);
  assert.equal(comparable(getPhotos(db)).size, 0);

  changePhoto(db, { id: later, day: '2026-04-05', pose: 'front' });
  assert.deepEqual(getPhoto(db, later), { id: later, day: '2026-04-05', pose: 'front' });
  assert.deepEqual(
    [...comparable(getPhotos(db))].map(([pose, photos]) => [pose, photos.map(({ day }) => day)]),
    [['front', ['2026-03-02', '2026-04-05']]],
  );

  deletePhoto(db, back);
  assert.equal(getPicture(db, back, 'image'), null);
  assert.equal(countPhotos(db), 2);
  setUpPhotos(db); // the next time the app opens
  assert.equal(countPhotos(db), 2);
});

test('photos go along in a copy, and come out of it again', () => {
  const [{ db: copy }, phone1, phone2] = [phone(), photoDatabase(), photoDatabase()];
  const front = addPhoto(phone1, { day: '2026-03-02', pose: 'front' }, picture(11));
  assert.equal(countPhotos(copy), 0);
  packPhotos(phone1, copy);
  assert.equal(countPhotos(copy), 1);

  addPhoto(phone2, { day: '2026-01-02', pose: 'back' }, picture(22));
  unpackPhotos(copy, phone2);
  assert.deepEqual(getPhotos(phone2), [{ id: front, day: '2026-03-02', pose: 'front' }]);
  assert.deepEqual([...getPicture(phone2, front, 'image')!], [11, 2, 3]);
  assert.equal(copy.getFirstSync("SELECT 1 FROM sqlite_schema WHERE name = 'photo'"), null);
  unpackPhotos(copy, phone2);
  assert.equal(countPhotos(phone2), 1, 'without photos in the copy, the ones on the phone stay');
});

test('the camera starts on the side that’s still missing', () => {
  const photo = (day: string, pose: 'front' | 'side' | 'back') => ({ id: `${day} ${pose}`, day, pose });
  const today = '2026-04-06';
  assert.equal(nextPose([], today), 'front');
  const last = [photo('2026-03-02', 'front'), photo('2026-03-02', 'back')];
  assert.equal(nextPose(last, today), 'front');
  assert.equal(nextPose([photo(today, 'front'), ...last], today), 'back', 'there was none from the side last time');
  assert.equal(nextPose([photo(today, 'front'), photo(today, 'back'), ...last], today), 'front');
});

test('a picture as an address', () => {
  const bytes = Uint8Array.from({ length: 20000 }, (_, i) => (i * 7) % 256);
  assert.equal(pictureUri(bytes), `data:image/jpeg;base64,${Buffer.from(bytes).toString('base64')}`);
});

test('how far apart two photos are', () => {
  assert.equal(timeBetween('2026-03-02', '2026-03-03'), '1 day');
  assert.equal(timeBetween('2026-03-02', '2026-04-06'), '5 weeks');
  assert.equal(timeBetween('2026-03-02', '2026-12-31'), '10 months');
  assert.equal(timeBetween('2024-03-02', '2026-12-31'), '3 years');
  assert.equal(apartText('2026-03-02', '2026-04-06', 90, 91, 'lb'), '5 weeks later, 2.2 lb heavier');
  assert.equal(apartText('2026-03-02', '2026-04-06', 90, 89.5, 'kg'), '5 weeks later, 0.5 kg lighter');
  assert.equal(apartText('2026-03-02', '2026-04-06', 90, 90, 'kg'), '5 weeks later, at the same weight');
  assert.equal(apartText('2026-03-02', '2026-04-06', null, 90, 'kg'), '5 weeks later');
});

test('when you’d get to a weight', () => {
  const way = { from: 90, to: 94.5, today: '2026-03-02' };
  // ln(1.05) / ln(1.0025) is 19.5 weeks
  assert.deepEqual(arrival(way, 0.25, 0.5), { kind: 'on the way', planned: '2026-07-17', real: '2026-05-09' });
  assert.deepEqual(arrival(way, -0.25, null), { kind: 'on the way', planned: null, real: null });
  assert.deepEqual(arrival(way, 0.01, 0), { kind: 'on the way', planned: null, real: null }, 'too far off to say');
  assert.deepEqual(arrival({ ...way, to: 90.3 }, 0.25, 0.25), { kind: 'reached' });
  assert.ok(isOpposite({ from: 90, to: 80 }, 0.25));
  assert.ok(!isOpposite({ from: 90, to: 80 }, -0.5));
});

test('a goal weight stays when the pace changes', () => {
  const { db } = phone();
  saveWeighIn(db, '2026-03-01', 90, 'kg');
  setGoal(db, '2026-03-02', 0.25);
  setGoalWeight(db, '2026-03-02', 95);
  assert.equal(getGoalWithStart(db)?.targetKg, 95);
  setGoal(db, '2026-03-20', 0.5);
  assert.equal(getGoalWithStart(db)?.targetKg, 95);
  setGoalWeight(db, '2026-03-20', null);
  assert.equal(getGoalWithStart(db)?.targetKg, null);
});

test('parts of a page, in the order someone likes', () => {
  const parts = orderedParts(['a', 'b', 'c'], ['a', 'b']);
  assert.deepEqual(parts.shown(null), ['a', 'b']);
  assert.deepEqual(parts.shown('c,a,gone'), ['c', 'a']);
  assert.deepEqual(parts.listed('c,a'), ['c', 'a', 'b']);
  assert.equal(parts.toSetting(['a', 'b']), null, 'the usual order isn’t saved');
  assert.equal(parts.toSetting([]), '');
  assert.equal(progressCharts.shown(null)[0], 'strength');
});

/** A finished workout of an hour, with these sets of one exercise in pounds. */
function lift(db: Db, day: string, sets: [number, number][], name = 'Bench Press (Barbell)') {
  const workout = logWorkout(db, day, 'Push', new Date(`${day}T17:00:00`));
  const { id } = db.getFirstSync<{ id: string }>('SELECT id FROM exercise WHERE name = ?', name)!;
  const row = addExercise(db, 'workout', workout, id);
  const empty = getExercises(db, 'workout', workout)[0]!.sets.map((set) => set.id);
  for (const [i, [weight, reps]] of sets.entries()) {
    const set = empty[i] ?? addSet(db, 'workout', row);
    tickSet(db, set, true, { weight, weightUnit: 'lb', reps, distance_m: null, duration_s: null });
  }
}

test('periods of a report', () => {
  assert.deepEqual(spanOf('2026-02'), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(spanOf('2026'), { from: '2026-01-01', to: '2026-12-31' });
  assert.equal(stepPeriod('2026-01', -1), '2025-12');
  assert.equal(stepPeriod('2026', 1), '2027');
  assert.equal(periodName('2025'), '2025');
  assert.equal(hoursText(460), '7 h 40 min');
  assert.equal(hoursText(120), '2 h');
  assert.equal(hoursText(0), '0 min');
  assert.equal(changeText({ from: 90, to: 91 }, 'lb'), '+2.2 lb');
  assert.equal(changeText({ from: 90, to: 89.6 }, 'kg'), '−0.4 kg');
  assert.equal(comparedText(12, 9, 'November'), '3 more than in November');
  assert.equal(comparedText(9, 9, 'November'), 'The same as in November');
  assert.equal(comparedText(8, 9, 'November'), '1 fewer than in November');
});

test('a month in numbers, next to the same days of the month before', () => {
  const { db } = phone();
  lift(db, '2026-02-03', [[185, 5]]);
  lift(db, '2026-02-20', [[185, 6]]);
  lift(db, '2026-02-28', [[180, 5]]);
  lift(db, '2026-03-05', [
    [190, 5],
    [195, 5],
  ]);
  lift(db, '2026-03-12', [[185, 5]]);

  const march = getReport(db, '2026-03', '2026-03-20');
  assert.deepEqual([march.training.workouts, march.training.sets, Math.round(march.training.minutes)], [2, 3, 120]);
  assert.equal(Math.round(march.training.volumeKg / 0.45359237), 950 + 975 + 925);
  assert.equal(march.before?.workouts, 2, 'only up to February 20');
  assert.deepEqual(
    march.records.map(({ name, set, day }) => [name, set.weight, day]),
    [['Bench Press (Barbell)', 195, '2026-03-05']],
  );
  assert.deepEqual([march.food, march.weight, march.months], [null, null, []]);
  assert.equal(getReport(db, '2026-03', '2026-03-31').before?.workouts, 3, 'a whole month against a whole one');
  assert.equal(getReport(db, '2026-03', '2026-05-09').before?.workouts, 3);
  assert.equal(getReport(db, '2026-02', '2026-03-20').before, null, 'there’s nothing from January');

  const year = getReport(db, '2026', '2026-03-20');
  assert.deepEqual(
    year.months.flatMap(({ month, workouts }) => (workouts ? [`${month} ${workouts}`] : [])),
    ['2026-02 3', '2026-03 2'],
  );
  const units = unitsFor('lb');
  assert.equal(
    reportText('March', march, units),
    'March\n\n2 workouts on 2 days, 2 h\n2,850 lb lifted in 3 sets\n1 record:\nBench Press (Barbell), 195 lb × 5',
  );
});

test('the month or the year that just ended comes first', () => {
  const { db } = phone();
  assert.equal(reportToShow(db, '2027-01-03'), '2027-01', 'nothing to tell about the year before');
  lift(db, '2026-12-05', [[185, 5]]);
  assert.equal(reportToShow(db, '2026-12-05'), '2026-12');
  assert.equal(reportToShow(db, '2027-01-03'), '2026');
  assert.equal(reportToShow(db, '2027-01-15'), '2027-01');
  assert.equal(reportToShow(db, '2027-02-03'), '2027-02', 'there was nothing in January');
  lift(db, '2027-01-20', [[185, 5]]);
  assert.equal(reportToShow(db, '2027-02-03'), '2027-01');
  assert.equal(reportToShow(db, '2027-02-08'), '2027-02');
  assert.equal(trainingIn(db, spanOf('2027-01')).workouts, 1);
});

const fromHevy = [
  '"date","weight_kg","lean_mass_kg","fat_percent","neck_cm","shoulder_cm","chest_cm","left_bicep_cm","right_bicep_cm","left_forearm_cm","right_forearm_cm","abdomen","waist","hips","left_thigh","right_thigh","left_calf","right_calf"',
  '"28 Mar 2025, 00:00",90.5,74,18.5,,,,36,36.5,,,90,88,,,,,',
  '"4 Apr 2025, 00:00",91,,,,,,,,,,,,,,,,39',
].join('\n');

test('measurements from Hevy', () => {
  const { found, skipped } = readMeasurements(fromHevy);
  assert.deepEqual(
    found.map(({ day, kind, value, unit }) => `${day} ${kind} ${value} ${unit}`),
    [
      '2025-03-28 weight 90.5 kg',
      '2025-03-28 body_fat 18.5 %',
      '2025-03-28 arm_left 36 cm',
      '2025-03-28 arm_right 36.5 cm',
      '2025-03-28 waist 88 cm',
      '2025-04-04 weight 91 kg',
      '2025-04-04 calf_right 39 cm',
    ],
  );
  assert.deepEqual(skipped, ['lean_mass_kg', 'abdomen']);

  const { db } = phone();
  saveWeighIn(db, '2025-04-04', 200, 'lb');
  assert.equal(newMeasurements(db, found).length, 6);
  assert.equal(importMeasurements(db, found), 6);
  assert.equal(importMeasurements(db, found), 0, 'twice adds nothing');
  assert.equal(getWeighIn(db, '2025-04-04')?.value, 200, 'what was here stays');
  assert.equal(getMeasurements(db, 'arm_right')[0]?.value, 36.5);
});

test('measurements from Cronometer, which has a row for each', () => {
  const { found, skipped } = readMeasurements(
    [
      'Day,Time,Group,Metric,Unit,Amount',
      '2026-03-02,7:30 AM,Uncategorized,Weight,lbs,199.40',
      '2026-03-02,,Uncategorized,Body Fat,%,18.20',
      '2026-03-02,,Uncategorized,Waist Size,inches,34.50',
      '2026-03-03,,Uncategorized,Blood Pressure,mmHg,118/76',
      '2026-03-03,,Uncategorized,Mood,,4.00',
      '2026-03-03,,Uncategorized,Sleep,hours,7.50',
      '2026-03-04,,Uncategorized,Sleep,hours,6.00',
      '2026-03-04,,Uncategorized,Energy,,high',
    ].join('\r\n'),
  );
  assert.deepEqual(
    found.map((one) => `${one.day} ${one.kind} ${one.value} ${one.unit}`),
    [
      '2026-03-02 weight 199.4 lb',
      '2026-03-02 body_fat 18.2 %',
      '2026-03-02 waist 34.5 in',
      '2026-03-03 blood_pressure 118 mmHg',
      '2026-03-03 own 4 ',
      '2026-03-03 own 7.5 hours',
      '2026-03-04 own 6 hours',
    ],
  );
  assert.deepEqual(skipped, ['Energy']);
  const { db } = phone();
  assert.equal(importMeasurements(db, found), 7);
  assert.equal(importMeasurements(db, found), 0, 'twice adds nothing');
  assert.equal(getMeasurements(db, 'blood_pressure')[0]?.second, 76);
  const own = ownMeasures(db);
  assert.deepEqual(
    own.map(({ name, unit }) => [name, unit]),
    [
      ['Mood', ''],
      ['Sleep', 'hours'],
    ],
  );
  assert.equal(getMeasurements(db, own[1]!.id).length, 2);
});

test('measurements from any other list', () => {
  const read = (text: string) =>
    readMeasurements(text).found.map(({ day, kind, value, unit }) => `${day} ${kind} ${value} ${unit}`);
  assert.deepEqual(read('Date;Weight (lbs);Waist (in);Body fat %\r\n2025-03-28;199,5;34,5;18,2\r\n'), [
    '2025-03-28 weight 199.5 lb',
    '2025-03-28 waist 34.5 in',
    '2025-03-28 body_fat 18.2 %',
  ]);
  assert.throws(() => read('date,abdomen\nMar 28, 2025,90'), /can’t be read/, 'the comma ends the first column');
  assert.deepEqual(read('date,abdomen,goal weight\n28.03.2025,90,85'), ['2025-03-28 waist 90 cm']);
  assert.deepEqual(read('date,waist\n2025-03-28,900'), [], 'nobody has a waist of nine meters');
  assert.throws(() => read('title,start_time\nPush,x'), /no dates/);
  assert.throws(() => read('date,waist\n3/4/2025,90'), /can’t be read/);
});

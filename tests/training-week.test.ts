import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { addFolder, removeFolder } from '../src/db/folders.ts';
import { getPlannedDays, plannedWeekdays } from '../src/db/planned-days.ts';
import { addProgram } from '../src/db/programs.ts';
import { remindersForPhone } from '../src/db/reminders.ts';
import { addExercise } from '../src/db/sets.ts';
import { changeSettings, getSettings } from '../src/db/settings.ts';
import { setTargets } from '../src/db/targets.ts';
import { migrations } from '../src/db/schema.ts';
import { setUp } from '../src/db/setup.ts';
import { createTemplate, getTemplates, removeTemplate } from '../src/db/templates.ts';
import { getTrainingPlan, setTrainingPlan, usualTrainingDays } from '../src/db/training-plan.ts';
import { clearWeek, getWeeksInARow, planDay, planWeek, trainingWeek } from '../src/db/training-week.ts';
import type { Db } from '../src/db/types.ts';
import { finishWorkout, startWorkout } from '../src/db/workouts.ts';
import { addDays, type Day } from '../src/lib/dates.ts';
import { programs } from '../src/lib/programs.ts';
import { readReminders, withReminder } from '../src/lib/reminders.ts';
import type { DoneWorkout, Plan } from '../src/lib/next-up.ts';
import { type PlannedDay, weekOf, weeksInARow } from '../src/lib/training-week.ts';
import { emptyDatabase, freshPhone } from './helpers.ts';

const monday = '2026-03-02';
const [mon, tue, wed, thu, fri, sat, sun] = [0, 1, 2, 3, 4, 5, 6].map((days) => addDays(monday, days)) as Day[] &
  [Day, Day, Day, Day, Day, Day, Day];
const nextMon = addDays(monday, 7);

const plan = (name: string, lastDay: Day | null = null, folderId: string | null = null): Plan => ({
  id: name.toLowerCase(),
  name,
  folderId,
  madeAt: `${mon}T12:00:00.000Z`,
  lastDay,
});
const on = (weekday: number, templateId: string): PlannedDay => ({ weekday, templateId, folderId: null });
/** All of the templates in a folder, in turn. */
const turns = (weekday: number, folderId: string): PlannedDay => ({ weekday, templateId: null, folderId });
const did = (day: Day, name: string, templateId: string | null = name.toLowerCase()): DoneWorkout => ({
  day,
  name,
  templateId,
});

const lifts = [plan('Push'), plan('Pull'), plan('Legs'), plan('Abs')];
/** Push on Monday, Pull on Wednesday and Legs on Friday, in weeks that start on a Monday. */
const fixed = [on(1, 'push'), on(3, 'pull'), on(5, 'legs')];
const next = (today: Day, ...done: DoneWorkout[]) => {
  const { next } = weekOf(fixed, lifts, done, today, 1);
  return next && [next.plan.name, next.day];
};

test('the workout of the day comes first, and then the one after it', () => {
  assert.deepEqual(next(mon), ['Push', mon]);
  assert.deepEqual(next(mon, did(mon, 'Push')), ['Pull', wed]);
  assert.deepEqual(next(wed, did(mon, 'Push')), ['Pull', wed]);
  assert.deepEqual(next(fri, did(mon, 'Push'), did(wed, 'Pull'), did(fri, 'Legs')), ['Push', nextMon]);
  assert.deepEqual(next(sun, did(mon, 'Push'), did(wed, 'Pull'), did(fri, 'Legs')), ['Push', nextMon]);
});

test('one you didn’t get to comes up on the free days after it, but not forever', () => {
  assert.deepEqual(next(tue), ['Push', mon]);
  assert.deepEqual(next(wed), ['Pull', wed], 'a day has its own workout first');
  assert.deepEqual(next(thu, did(wed, 'Pull')), ['Push', mon]);
  assert.deepEqual(next(fri, did(wed, 'Pull')), ['Legs', fri]);
  assert.deepEqual(next(sat, did(wed, 'Pull'), did(fri, 'Legs')), ['Push', nextMon], 'by now, Monday is nearer');
  assert.deepEqual(next(thu, did(mon, 'Push'), did(thu, 'Pull')), ['Legs', fri], 'done a day late is done');
});

test('two workouts can change places', () => {
  const swapped = did(mon, 'Legs');
  assert.deepEqual(next(mon, swapped), ['Pull', wed]);
  assert.deepEqual(next(wed, swapped), ['Pull', wed]);
  assert.deepEqual(next(fri, swapped, did(wed, 'Pull')), ['Push', fri]);
});

test('one that’s done early leaves its own day free', () => {
  assert.deepEqual(next(thu, did(mon, 'Push'), did(wed, 'Pull'), did(thu, 'Legs')), ['Push', nextMon]);
  assert.deepEqual(next(fri, did(mon, 'Push'), did(wed, 'Pull'), did(thu, 'Legs')), ['Push', nextMon]);
});

test('a workout without a template counts for its day, and one that isn’t in the plan doesn’t', () => {
  assert.deepEqual(next(tue, did(mon, 'Morning workout', null)), ['Pull', wed]);
  assert.deepEqual(next(mon, did(mon, 'Abs')), ['Push', mon]);
  assert.deepEqual(next(tue, did(mon, 'Abs')), ['Push', mon]);
  assert.deepEqual(next(tue, did(mon, 'PUSH', null)), ['Pull', wed], 'from another app there’s only a name');
  assert.deepEqual(next(tue, did(mon, 'Push'), did(tue, 'Push')), ['Pull', wed], 'twice is fine too');
});

test('the same workout on several days just goes on to the next of them', () => {
  const whole = [plan('Whole body')];
  const days = [on(1, 'whole body'), on(3, 'whole body'), on(5, 'whole body')];
  const after = (today: Day, ...done: DoneWorkout[]) => weekOf(days, whole, done, today, 1).next!.day;
  assert.equal(after(tue), wed, 'Monday was missed, and tomorrow is another chance');
  assert.equal(after(tue, did(tue, 'Whole body')), wed);
  assert.equal(after(thu, did(mon, 'Whole body'), did(wed, 'Whole body')), fri);
});

test('workouts can go by turns', () => {
  const days = [1, 3, 5].map((weekday) => turns(weekday, 'plan'));
  const run = (today: Day, a: Day | null, b: Day | null, ...done: DoneWorkout[]) => {
    const { next } = weekOf(days, [plan('Loose'), plan('A', a, 'plan'), plan('B', b, 'plan')], done, today, 1);
    return [next!.plan.name, next!.day];
  };
  assert.deepEqual(run(mon, null, null), ['A', mon], 'a new program starts at its start');
  assert.deepEqual(run(mon, mon, null, did(mon, 'A')), ['B', wed]);
  assert.deepEqual(run(fri, mon, wed, did(mon, 'A'), did(wed, 'B')), ['A', fri]);
  const lastFriday = addDays(fri, -7);
  assert.deepEqual(run(mon, lastFriday, addDays(wed, -7)), ['B', mon], 'the next week starts with the other one');
  assert.deepEqual(run(tue, lastFriday, addDays(wed, -7)), ['B', wed], 'a missed day is still that one’s turn');
});

test('the marks say what’s done and what’s still to come, and nothing about the rest', () => {
  const marks = (today: Day, ...done: DoneWorkout[]) =>
    weekOf(fixed, lifts, done, today, 1)
      .days.map(({ isDone, isPlanned }) => (isDone ? 'x' : isPlanned ? 'o' : '.'))
      .join('');
  assert.equal(marks(mon), 'o.o.o..');
  assert.equal(marks(wed, did(mon, 'Push')), 'x.o.o..');
  assert.equal(marks(thu, did(mon, 'Push')), 'x...o..', 'Wednesday wasn’t to be');
  assert.equal(marks(tue, did(mon, 'Legs')), 'x.o.o..');
  assert.equal(marks(sun, did(mon, 'Push'), did(wed, 'Pull'), did(sat, 'Abs')), 'x.x..x.');
});

test('without a plan, or with one that has nothing in it, there’s nothing to say', () => {
  assert.equal(weekOf([], lifts, [did(mon, 'Push')], tue, 1).next, null);
  assert.equal(weekOf([on(1, 'gone'), turns(3, 'empty')], lifts, [], tue, 1).next, null);
});

test('weeks can start on a Sunday', () => {
  const sunday = addDays(mon, -1);
  const { days, next } = weekOf(fixed, lifts, [did(sunday, 'Push')], mon, 0);
  assert.equal(days[0]!.day, sunday);
  assert.deepEqual([next!.plan.name, next!.day], ['Pull', wed], 'a day early, in the same week');
});

test('weeks in a row', () => {
  const back = (...daysAgo: number[]) => weeksInARow(daysAgo.map((days) => addDays(thu, -days)), thu, 1); // prettier-ignore
  assert.equal(back(), 0);
  assert.equal(back(0), 1);
  assert.equal(back(1, 3, 8, 15), 3);
  assert.equal(back(7, 14, 21), 3, 'this week isn’t over yet');
  assert.equal(back(0, 14), 1);
  assert.equal(back(14, 21), 0);
  assert.equal(back(0, 7, 21, 28), 2);
  assert.equal(weeksInARow([mon, addDays(mon, -1)], mon, 1), 2);
  assert.equal(weeksInARow([mon, addDays(mon, -1)], mon, 0), 1, 'the same week when it starts on a Sunday');
});

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
after(() => phones.forEach((p) => p.cleanUp()));

/** A phone with three templates on it, and nothing planned. */
function withLifts() {
  const { db, ref } = phone();
  const [push, pull, legs] = ['Push', 'Pull', 'Legs'].map((name) => {
    const id = createTemplate(db, name);
    addExercise(db, 'template', id, 'fed:Barbell_Squat');
    return id;
  }) as [string, string, string];
  return { db, ref, push, pull, legs };
}
const train = (db: Db, day: Day, name: string, id: string) =>
  finishWorkout(db, startWorkout(db, day, name, { holder: 'template', id }));
const template = (templateId: string) => ({ templateId, folderId: null });
const all = (folderId: string) => ({ templateId: null, folderId });

test('until someone plans a day there’s no week, and after clearing it there isn’t one either', () => {
  const { db, push, pull } = withLifts();
  assert.equal(trainingWeek(db, mon, 1), null);
  planDay(db, mon, 1, template(push));
  planDay(db, mon, 3, template(pull));
  assert.deepEqual(plannedWeekdays(db), [1, 3]);
  assert.deepEqual(trainingWeek(db, mon, 1)!(mon).next!.plan.name, 'Push');
  train(db, mon, 'Push', push);
  assert.deepEqual(trainingWeek(db, mon, 1)!(mon).next!.plan.name, 'Pull');
  assert.equal(trainingWeek(db, mon, 1)!(wed).next!.day, wed, 'any day to come can be asked about');

  const week = getPlannedDays(db);
  clearWeek(db);
  assert.equal(trainingWeek(db, mon, 1), null);
  planWeek(db, week);
  assert.deepEqual(getPlannedDays(db), week, 'and it can come back');
  planDay(db, mon, 1, null);
  assert.deepEqual(plannedWeekdays(db), [3]);
});

test('what gets deleted leaves the week', () => {
  const { db, push } = withLifts();
  const folder = addFolder(db, 'Plan');
  planDay(db, mon, 1, template(push));
  planDay(db, mon, 2, all(folder));
  removeTemplate(db, push);
  assert.deepEqual(plannedWeekdays(db), [2]);
  assert.equal(trainingWeek(db, mon, 1), null, 'nothing in there can be done');
  removeFolder(db, folder, true);
  assert.deepEqual(plannedWeekdays(db), []);
});

test('templates only take turns in a folder, never the loose ones', () => {
  const { db, ref, push } = withLifts();
  const folder = addProgram(db, programs[0]!);
  const [a] = getTemplates(db).filter(({ folderId }) => folderId === folder);
  planDay(db, mon, 1, all(folder));
  planDay(db, mon, 3, template(a!.id));
  planDay(db, mon, 5, template(push));
  removeFolder(db, folder);
  assert.deepEqual(getPlannedDays(db), [on(3, a!.id), on(5, push)], 'without the folder, its turns are over');

  // The first version with a training week let the loose ones take turns too.
  const old = emptyDatabase();
  migrations.slice(0, 14).forEach((step) => old.execSync(step));
  old.execSync(`
    PRAGMA user_version = 14;
    INSERT INTO template (id, name) VALUES ('t1', 'Push');
    INSERT INTO planned_day (weekday, template_id) VALUES (1, 't1'), (3, NULL);`);
  setUp(old, ref, 'kg');
  assert.deepEqual(getPlannedDays(old), [on(1, 't1')]);
});

test('a program that alternates fits in a week', () => {
  const { db } = phone();
  const folderId = addProgram(
    db,
    programs.find(({ name }) => name === 'Five by five')!,
  );
  for (const weekday of [1, 3, 5]) planDay(db, mon, weekday, all(folderId));
  const [a, b] = getTemplates(db).map(({ name }) => name);
  const next = (day: Day) => trainingWeek(db, day, 1)!(day).next!;
  const done: string[] = [];
  for (const day of [mon, wed, fri, nextMon, addDays(nextMon, 2)]) {
    assert.equal(next(day).day, day);
    const { name, id } = next(day).plan;
    train(db, day, name, id);
    done.push(name);
  }
  assert.deepEqual(done, [a, b, a, b, a]);
});

test('reminders and extra calories stay as they are, unless they were on the same days', () => {
  const { db, push, pull } = withLifts();
  setTargets(db, mon, { kcal: 2600, protein: 150, carbs: 310, fat: 84 });
  planDay(db, mon, 1, template(push));
  assert.equal(getTrainingPlan(db, mon), null, 'nothing gets turned on');
  assert.equal(getSettings(db).reminders, null);

  const remind = (weekdays: number[]) =>
    changeSettings(db, { reminders: withReminder(null, 'workout', { about: 'workout', at: 1020, weekdays }) });
  const reminded = () => readReminders(getSettings(db).reminders)[0]!.weekdays;
  planDay(db, mon, 3, template(pull));
  assert.deepEqual(usualTrainingDays(db, mon), [1, 3], 'a new plan starts with these days');
  setTrainingPlan(db, mon, { weekdays: [1, 3], extra: 200 });
  remind([1, 3]);
  planDay(db, tue, 3, null);
  planDay(db, tue, 4, template(pull));
  assert.deepEqual(getTrainingPlan(db, tue), { weekdays: [1, 4], extra: 200 });
  assert.deepEqual(getTrainingPlan(db, mon), { weekdays: [1, 3], extra: 200 }, 'days gone by keep what they had');
  assert.deepEqual(reminded(), [1, 4]);

  remind([6]);
  setTrainingPlan(db, tue, { weekdays: [2, 6], extra: 200 });
  planDay(db, tue, 5, template(push));
  assert.deepEqual([reminded(), getTrainingPlan(db, tue)!.weekdays], [[6], [2, 6]], 'days of their own stay');

  remind([1, 4, 5]);
  clearWeek(db);
  assert.deepEqual(reminded(), [1, 4, 5], 'and without a week, they’re just days again');
});

test('a reminder names the workout of its day', () => {
  const { db, push, pull, legs } = withLifts();
  const remind = (day: Day) =>
    remindersForPhone(db, [{ about: 'workout', at: 1020, weekdays: [1, 3, 5, 6] }], day, 1).map(
      ({ id, title, weekdays, doneOn }) => [id, title, weekdays, doneOn],
    );
  assert.deepEqual(remind(mon), [['workout', 'Time for your workout', 0b1101010, null]], 'the same as ever');

  planDay(db, mon, 1, template(push));
  planDay(db, mon, 3, template(pull));
  planDay(db, mon, 5, template(legs));
  assert.deepEqual(remind(mon), [
    ['workout:1', 'Time for Push', 1 << 1, null],
    ['workout:3', 'Time for Pull', 1 << 3, null],
    ['workout:5', 'Time for Legs', 1 << 5, null],
    ['workout:6', 'Time for your workout', 1 << 6, null],
  ]);
  train(db, mon, 'Legs', legs);
  assert.deepEqual(
    remind(mon),
    [
      ['workout:3', 'Time for Pull', 1 << 3, mon],
      ['workout:5', 'Time for Push', 1 << 5, mon],
      ['workout:6', 'Time for your workout', 1 << 6, mon],
      ['workout:1', 'Time for Push', 1 << 1, mon],
    ],
    'these two changed places, and next Monday is as planned',
  );
  train(db, tue, 'Pull', pull);
  assert.deepEqual(
    remind(wed).find(([id]) => id === 'workout:3'),
    ['workout:3', 'Time for Pull', 1 << 3, wed],
    'done a day early, so it’s next due a week later',
  );
});

test('weeks in a row count every workout, planned or not', () => {
  const { db, push } = withLifts();
  for (const days of [-15, -8, -7, 0]) train(db, addDays(mon, days), 'Push', push);
  assert.equal(getWeeksInARow(db, mon, 1), 4);
  assert.equal(getWeeksInARow(db, nextMon, 1), 4);
  assert.equal(getWeeksInARow(db, addDays(nextMon, 7), 1), 0);
});

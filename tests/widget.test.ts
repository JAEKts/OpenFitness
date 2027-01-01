import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { addExercise } from '../src/db/sets.ts';
import { setTargets } from '../src/db/targets.ts';
import { createTemplate } from '../src/db/templates.ts';
import { planDay } from '../src/db/training-week.ts';
import { widgetData } from '../src/db/widget.ts';
import { forAndroid, workoutWidgetData } from '../src/db/workout-widget.ts';
import { finishWorkout, startWorkout } from '../src/db/workouts.ts';
import { barbellEnd } from '../src/lib/barbell-art.ts';
import { addDays } from '../src/lib/dates.ts';
import { themeFor } from '../src/lib/palette.ts';
import { freshPhone } from './helpers.ts';
import { month, on } from './made-up-month.ts';

const look = (base: 'light' | 'dark') => themeFor({ base, highContrast: false, clearColors: false });
const looks = { light: look('light'), dark: look('dark') };

test('the widget shows what’s left of today, and starts over tomorrow', () => {
  const { db, cleanUp } = month();
  try {
    // A Sunday with 3,000 kcal, 170 g of protein, 340 g of carbs and 85 g of fat on it. The plan has three days with more.
    const { days, bars } = widgetData(db, on(6), looks);
    const [today, tomorrow] = days;
    assert.deepEqual([today!.day, today!.kcal, today!.text], ['2026-03-08', '230', 'kcal over']);
    assert.deepEqual(today!.macros[0], { name: 'Protein', left: '40 g over' });
    assert.deepEqual([tomorrow!.day, tomorrow!.kcal, tomorrow!.text], ['2026-03-09', '300', 'kcal left']);
    assert.equal(days.length, 8);
    assert.notDeepEqual(bars[today!.bar.light], bars[today!.bar.dark]);
  } finally {
    cleanUp();
  }
});

test('every empty day has the same drawing, which only goes in once', () => {
  const { db, cleanUp } = freshPhone();
  try {
    setTargets(db, '2026-03-02', { kcal: 2500, protein: 150, carbs: 300, fat: 70 });
    const { days, bars } = widgetData(db, '2026-03-02', looks);
    assert.equal(bars.length, 2);
    assert.deepEqual([days[7]!.kcal, days[7]!.text, days[7]!.macros[2]!.left], ['2,500', 'kcal left', '70 g left']);
  } finally {
    cleanUp();
  }
});

test('without a goal it counts up', () => {
  const { db, cleanUp } = freshPhone();
  try {
    const [today] = widgetData(db, '2026-03-02', looks).days;
    assert.deepEqual([today!.kcal, today!.text, today!.macros[1]!.left], ['0', 'kcal today', '0 g']);
  } finally {
    cleanUp();
  }
});

/** What readPath in modules/home-widget understands: these letters, and only round corners that turn right. */
function assertReadable(d: string) {
  const steps = [...d.matchAll(/([MLlHhVvAcZz])([^A-Za-z]*)/g)];
  assert.equal(steps.map(([step]) => step).join(''), d);
  for (const [, kind, rest] of steps) {
    const numbers = [...rest!.matchAll(/-?[0-9]*\.?[0-9]+/g)].map(([number]) => Number(number));
    assert.equal(numbers.join(''), rest!.replaceAll(' ', ''), 'no number gets lost');
    const size = { M: 2, L: 2, l: 2, H: 1, h: 1, V: 1, v: 1, c: 6, A: 7, Z: 0, z: 0 }[kind!]!;
    assert.ok(size === 0 ? numbers.length === 0 : numbers.length > 0 && numbers.length % size === 0, d);
    if (kind === 'A') assert.deepEqual(numbers.slice(2, 5), [0, 0, 1]);
  }
}

test('the widget can read every line of the drawing', () => {
  for (const filled of [0, 0.01, 0.04, 0.5, 0.97, 1]) {
    const plates = ['a', 'b', 'c'].map((key) => ({ key, colour: '#D93142', edge: '#8F6A00', filled }));
    for (const { d, fill, stroke, width } of barbellEnd(plates, looks.dark)) {
      assertReadable(d);
      assert.ok(fill ? !stroke : stroke && width, 'filled, or drawn with a line');
    }
  }
});

test('the workout widget shows what’s next, and the week only for who plans it', () => {
  const { db, ref, cleanUp } = freshPhone();
  const monday = '2026-03-02';
  const data = (day = monday) => workoutWidgetData(db, ref, day, 1, looks);
  try {
    assert.deepEqual(data().days[0], {
      ...{ day: monday, text: '', name: 'Start a workout', figure: 0, page: 'workouts', week: null },
    });
    assert.equal(data().figures.length, 1);

    const [push, pull] = ['Push', 'Pull'].map((name, i) => {
      const id = createTemplate(db, name);
      addExercise(db, 'template', id, ['fed:Pushups', 'fed:Barbell_Deadlift'][i]!);
      return id;
    }) as [string, string];
    finishWorkout(db, startWorkout(db, addDays(monday, -2), 'Push', { holder: 'template', id: push }));
    assert.deepEqual([data().days[0]!.text, data().days[0]!.name, data().days[0]!.week], ['Next up', 'Push', null]);

    planDay(db, monday, 1, { templateId: pull, folderId: null });
    planDay(db, monday, 4, { templateId: push, folderId: null });
    const { days, figures } = data();
    assert.deepEqual(
      days.map(({ text, name }) => `${name}: ${text}`).slice(0, 4),
      ['Pull: Today', 'Pull: Next up', 'Pull: Next up', 'Push: Today'],
      'the mornings after it’s right without the app, also when Monday didn’t work out',
    );
    assert.equal(days[0]!.week!.letters.join(''), 'MTWTFSS');
    assert.equal(days[1]!.week!.today, 1);
    assert.equal(days[0]!.week!.spoken, 'today planned, Thursday planned');
    assert.ok(figures.length <= 2);
    for (const { d } of days[0]!.week!.marks.dark) assertReadable(d);
    const colors = JSON.stringify([data().colors, days, figures]).match(/"(#|rgb|hsl)[^"]*"/g)!;
    assert.ok(colors.length > 20 && colors.every((color) => /^"#([0-9a-f]{6}|[0-9a-f]{8})"$/i.test(color)), 'only colors that Android can read'); // prettier-ignore
    assert.equal(forAndroid('rgba(0, 16, 255, 0.2)'), '#330010ff');

    const running = startWorkout(db, monday, 'Pull', { holder: 'template', id: pull });
    assert.deepEqual([data().days[0]!.text, data().days[0]!.page], ['Going on now', `workout/${running}`]);
    assert.equal(data().days[1]!.page, 'workouts');
    finishWorkout(db, running);
    assert.deepEqual([data().days[0]!.text, data().days[0]!.name], ['Thursday', 'Push']);
    assert.match(data().days[0]!.week!.spoken, /^today done/);
  } finally {
    cleanUp();
  }
});

test('the widget can read every drawing of an exercise', () => {
  const { drawings } = JSON.parse(readFileSync(new URL('../data/drawings.json', import.meta.url), 'utf8')) as {
    drawings: { paths: string[]; fills: Record<string, string>[] }[];
  };
  for (const { paths, fills } of drawings) {
    for (const d of [...paths, ...fills.flatMap((one) => Object.values(one))]) if (/^M/.test(d)) assertReadable(d);
  }
});

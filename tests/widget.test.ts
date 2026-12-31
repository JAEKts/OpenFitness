import assert from 'node:assert/strict';
import { test } from 'node:test';

import { setTargets } from '../src/db/targets.ts';
import { widgetData } from '../src/db/widget.ts';
import { barbellEnd } from '../src/lib/barbell-art.ts';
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

test('the widget can read every line of the drawing', () => {
  for (const filled of [0, 0.01, 0.04, 0.5, 0.97, 1]) {
    const plates = ['a', 'b', 'c'].map((key) => ({ key, colour: '#D93142', edge: '#8F6A00', filled }));
    for (const { d, fill, stroke, width } of barbellEnd(plates, looks.dark)) {
      // See readPath in modules/home-widget: these letters, and only round corners that turn right.
      const steps = [...d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)];
      assert.equal(steps.map(([step]) => step).join(''), d);
      for (const [, kind, rest] of steps) {
        const numbers = rest!.trim().split(' ').filter(Boolean).map(Number);
        assert.ok(numbers.every(Number.isFinite), d);
        assert.equal(numbers.length, { M: 2, L: 2, l: 2, H: 1, h: 1, V: 1, v: 1, A: 7, Z: 0 }[kind!], d);
        if (kind === 'A') assert.deepEqual(numbers.slice(2, 5), [0, 0, 1]);
      }
      assert.ok(fill ? !stroke : stroke && width, 'filled, or drawn with a line');
    }
  }
});

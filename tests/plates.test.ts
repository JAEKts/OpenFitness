import assert from 'node:assert/strict';
import { test } from 'node:test';

import { effortChoices, hasEffort, showEffort, speakEffort } from '../src/lib/effort.ts';
import { barFor, gymPlates, listPlates, platesFor, warmUpSets } from '../src/lib/plates.ts';
import { mix } from '../src/lib/palette.ts';
import { clipPaths, crossedPath, farEdgePath, filledPath } from '../src/lib/paths.ts';

test('plates for each side', () => {
  const lb = (weight: number, bar = 45) => platesFor(weight, bar, gymPlates.lb);
  assert.deepEqual(lb(195), { side: [45, 25, 5], short: 0 });
  assert.deepEqual(lb(315), { side: [45, 45, 45], short: 0 });
  assert.deepEqual(lb(45), { side: [], short: 0 });
  assert.equal(lb(40), null, 'lighter than the bar');
  assert.deepEqual(lb(196), { side: [45, 25, 5], short: 1 });
  assert.deepEqual(platesFor(102.5, 20, gymPlates.kg), { side: [25, 15, 1.25], short: 0 });
  assert.deepEqual(platesFor(100, 20, [20, 10, 5]), { side: [20, 20], short: 0 });
  assert.deepEqual([[45, 25, 5], [45, 45, 5], [45], [45, 45], []].map(listPlates), [
    '45, 25 and 5',
    '2 × 45 and 5',
    '45',
    '2 × 45',
    '',
  ]);
});

test('the bar goes by the equipment, and by the unit', () => {
  assert.deepEqual([barFor('barbell', null, 'lb'), barFor('barbell', null, 'kg')], [45, 20]);
  assert.equal(barFor('e-z curl bar', null, 'lb'), 25);
  assert.equal(barFor('dumbbell', null, 'lb'), null);
  assert.equal(barFor('barbell', 15, 'kg'), 15);
  assert.equal(barFor('barbell', 20.41, 'kg'), 20, 'a bar of 45 lb');
  assert.equal(barFor('barbell', 15, 'lb'), 35);
});

test('warm-ups lead up to the weight', () => {
  const lb = (weight: number) => warmUpSets(weight, 45, gymPlates.lb, 'lb').map((set) => [set.weight, set.reps]);
  assert.deepEqual(lb(225), [
    [45, 10],
    [115, 5],
    [160, 3],
    [190, 2],
  ]);
  assert.deepEqual(lb(65), [
    [45, 10],
    [55, 2],
  ]);
  assert.deepEqual(lb(45), []);
  assert.deepEqual(
    warmUpSets(100, 20, gymPlates.kg, 'kg').map((set) => set.weight),
    [20, 50, 70, 85],
  );
  assert.deepEqual(
    warmUpSets(60, null, gymPlates.lb, 'lb').map((set) => set.weight),
    [30, 40, 50],
    'dumbbells',
  );
  for (let weight = 50; weight < 500; weight += 5) {
    const sets = warmUpSets(weight, 45, gymPlates.lb, 'lb');
    assert.ok(sets.every((set, i) => set.weight < weight && set.weight > (sets[i - 1]?.weight ?? 0)));
    assert.ok(
      sets.every((set) => platesFor(set.weight, 45, gymPlates.lb)!.short === 0),
      String(weight),
    );
  }
});

test('effort reads as RPE or as reps left', () => {
  assert.deepEqual(
    [showEffort(8, 'rpe'), showEffort(8, 'left'), showEffort(6, 'left')],
    ['RPE 8', '2 left', '4+ left'],
  );
  assert.deepEqual([speakEffort(9, 'left'), speakEffort(10, 'left')], ['1 rep left', '0 reps left']);
  assert.deepEqual(
    effortChoices.left.map(({ label }) => label),
    ['0', '1', '2', '3', '4+'],
  );
  assert.ok(hasEffort('left', 'weight_reps') && hasEffort('rpe', 'duration'));
  assert.ok(!hasEffort('left', 'duration'), 'a plank has no reps');
  assert.ok(!hasEffort('off', 'weight_reps'));
});

test('a plate fills up from the bottom, inside its round corners', () => {
  const box = { left: 0, top: 0, width: 30, height: 100 };
  const corner = 'A5 5 0 0 1';
  assert.equal(filledPath(box, 5), `M5 0H25${corner} 30 5V95${corner} 25 100H5${corner} 0 95V5${corner} 5 0Z`);
  assert.equal(filledPath(box, 5, 0.5), `M0 50H30V95${corner} 25 100H5${corner} 0 95Z`);
  assert.equal(filledPath(box, 5, 0.02), `M1 98H29${corner} 25 100H5${corner} 1 98Z`, 'narrower near the bottom');
  assert.equal(filledPath(box, 5, 1.4), filledPath(box, 5), 'no higher than the plate');
  assert.equal(farEdgePath(box, 5, 6, 0.5), `M24 50H30V95${corner} 25 100H24Z`);
  assert.equal(crossedPath(0, 10, 0, 4, 5), 'M0 0l4 4M4 0l-4 4M5 0l4 4M9 0l-4 4');
  assert.equal(clipPaths(100).grip, 'M112.3 30.8L120 13.6');
});

test('a colour in between two others', () => {
  assert.equal(mix('#000000', '#FFFFFF', 0.5), '#808080');
  assert.equal(mix('#F5BD1F', '#8A4A00', 0), '#f5bd1f');
});

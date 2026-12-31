import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readDrawings, readExercises } from '../scripts/build-reference.ts';

const drawings = readDrawings();

test('every drawing belongs to exercises in the list, and no exercise has two', () => {
  const names = new Set(readExercises().map(({ name }) => name));
  const used = drawings.flatMap((drawing) => drawing.for);
  assert.deepEqual(
    used.filter((name) => !names.has(name)),
    [],
  );
  assert.equal(new Set(used).size, used.length);
  assert.equal(new Set(drawings.map(({ name }) => name)).size, drawings.length);
});

test('a drawing is one to three paths, on a grid of a thousand', () => {
  for (const { name, paths } of drawings) {
    assert.ok(paths.length >= 1 && paths.length <= 3, name);
    for (const path of paths) {
      assert.match(path, /^M\d+ \d+[clzM \d-]+z$/, name);
      assert.ok(path.length < 60_000, `${name} is ${path.length} long`);
    }
  }
});

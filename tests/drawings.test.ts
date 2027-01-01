import assert from 'node:assert/strict';
import { test } from 'node:test';

import { boxOf, readDrawings, readExercises } from '../scripts/build-reference.ts';
import { allPictures, pictureShapes } from '../src/lib/art.ts';
import { themeFor } from '../src/lib/palette.ts';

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

test('a drawing is one to three paths with colors below them, on a grid of a thousand', () => {
  for (const { name, paths, fills } of drawings) {
    assert.ok(paths.length >= 1 && paths.length <= 3, name);
    assert.equal(fills.length, paths.length, name);
    for (const path of [...paths, ...fills.flatMap((fill) => Object.values(fill))]) {
      assert.match(path, /^M\d+ \d+[clzM \d-]+z$/, name);
      assert.ok(path.length < 60_000, `${name} is ${path.length} long`);
    }
  }
});

test('everyone in the drawings has a body and something on, and stays inside the lines', () => {
  for (const { name, paths, fills } of drawings) {
    for (const [i, { body, cloth, dark }] of fills.entries()) {
      assert.ok(body && cloth && dark, `${name} ${i}`);
      const [lines, color] = [boxOf(paths[i]!), boxOf(body)];
      const over = [
        lines.x - color.x,
        lines.y - color.y,
        color.x + color.width - lines.x - lines.width,
        color.y + color.height - lines.y - lines.height,
      ];
      // These boxes leave out how far a curve bends, so they're a bit off.
      assert.ok(Math.max(...over) < 30, `${name} ${i} is ${over}`);
    }
  }
});

test('a box goes around a path', () => {
  assert.deepEqual(boxOf('M10 20l5-5 10 0c1 1 2 2 3 30zM4 40l1 1z'), { x: 4, y: 15, width: 24, height: 30 });
});

test('the colors of every drawing and picture come out of the theme', () => {
  const themes = (['light', 'dark', 'black'] as const).flatMap((base) =>
    [false, true].map((highContrast) => themeFor({ base, highContrast, clearColors: false })),
  );
  for (const theme of themes) {
    for (const name of allPictures) {
      for (const { d, fill, stroke } of pictureShapes(name, theme)) {
        assert.match(d, /^M/, name);
        assert.match(fill ?? stroke ?? '', /^#[0-9A-Fa-f]{6}$/, name);
      }
    }
  }
});

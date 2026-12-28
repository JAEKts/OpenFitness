import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readCsv, readUnit, unzip } from '../scripts/usda.ts';
import { sampleLists, zip } from './helpers.ts';

test('reads a named file from a zip, in any folder', () => {
  const file = zip({ 'folder/sr_legacy_food.csv': 'wrong', 'folder/food.csv': 'right', 'top.json': '{}' });
  assert.equal(unzip(file, /^food\.csv$/).toString(), 'right');
  assert.equal(unzip(file, /\.json$/).toString(), '{}');
  assert.throws(() => unzip(file, /^missing$/), /It holds: folder\/sr_legacy_food\.csv/);
  assert.throws(() => unzip(Buffer.from('<html>Not found</html>'), /x/), /not a zip file/);
});

test('reads CSV with quotes, commas, blanks and either line ending', () => {
  const rows = (text: string) => [...readCsv(Buffer.from(text), ['a', 'c'])];
  assert.deepEqual(rows('a,b,c\n1,2,3\n'), [{ a: '1', c: '3' }]);
  assert.deepEqual(rows('"a","b","c"\r\n"x, y","","1/2"" bits"\r\n'), [{ a: 'x, y', c: '1/2" bits' }]);
  assert.deepEqual(rows('a,b,c\n1,2,'), [{ a: '1', c: '' }]);
  assert.deepEqual(rows('a,b,c\n"line\nbreak",,z'), [{ a: 'line\nbreak', c: 'z' }]);
  assert.throws(() => rows('a,b\n1,2'), /Missing columns: c/);
});

test('keeps the units the app stores and skips repeats in other units', () => {
  assert.deepEqual(['G', 'MG', 'UG', 'µg', 'KCAL'].map(readUnit), ['g', 'mg', 'ug', 'ug', 'kcal']);
  assert.deepEqual(['kJ', 'IU'].map(readUnit), [null, null]);
});

test('reads survey foods: names spelled out, portions in order', () => {
  const { survey, nutrients } = sampleLists();
  const milk = survey[0]!;
  assert.equal(milk.name, 'Milk, type not specified');
  assert.equal(milk.category, 'Milk, reduced fat');
  assert.deepEqual(milk.portions, [
    { name: '1 cup', grams: 244 },
    { name: '1 fl oz', grams: 30.5 },
    { name: 'Typical amount', grams: 244 },
  ]);
  assert.equal(milk.nutrients.get(208), 52);
  assert.equal(milk.nutrients.get(320), 60);
  assert.equal(nutrients.get(320)!.unit, 'ug');
  assert.equal(survey[2]!.name, 'Yogurt, Greek, type of milk not specified, plain');
});

test('reads plain ingredients: whole portions, extras kept, repeats and strays dropped', () => {
  const { standard, nutrients } = sampleLists();
  assert.equal(standard.length, 5); // the sample_food row isn't one of them
  const chicken = standard.find((food) => food.name.startsWith('Chicken'))!;
  // "3 oz" weighs 85 g. Calling that "1 oz" would treble every entry.
  assert.deepEqual(chicken.portions[1], { name: '3 oz', grams: 85 });
  assert.deepEqual(chicken.portions[2], { name: '0.5 breast, bone and skin removed', grams: 86 });
  assert.equal(chicken.category, 'Poultry Products');
  assert.equal(chicken.nutrients.get(504), 2.65);
  assert.equal(nutrients.get(504)!.name, 'Leucine');
  assert.ok(!chicken.nutrients.has(268), 'kilojoules repeat the energy value');
  const oil = standard.find((food) => food.name.startsWith('Oil'))!;
  assert.ok(!oil.nutrients.has(504), 'a blank is unknown, not zero');
  assert.equal(standard.at(-1)!.name, 'Cereal, "Os", plain, 1/2" pieces');
});

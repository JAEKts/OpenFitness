import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';

import { build } from '../scripts/build-reference.ts';
import { calmName, readPlainFoods } from '../scripts/plain-foods.ts';
import { addEntry } from '../src/db/diary.ts';
import { findFoods } from '../src/db/food-search.ts';
import { getFood, renameFoods, usdaName, waysOf } from '../src/db/foods.ts';
import { setUp } from '../src/db/setup.ts';
import { nearestWord } from '../src/lib/text.ts';
import { wrap } from './helpers.ts';

const everyday = readPlainFoods(readFileSync(join(import.meta.dirname, '../data/foods.txt'), 'utf8'));

/** Some of USDA's other entries, which used to come first or fill the list. */
const others = `
Egg, creamed|Egg, whole, pickled|Egg white, omelet, scrambled, or fried, with meat|Chicken, back|Chicken, tail
Chicken breast, stewed, skin eaten|Chicken breast, stewed, skin not eaten|Chicken breast, sauteed, skin eaten
Salmon salad|Lomi salmon|Rice, fried, meatless|Spaghetti squash, raw|Tomato, green, pickled|Pepper steak
Big Mac (McDonalds)|McDONALD'S, BIG MAC|WENDY'S, french fries|KFC, Fried Chicken, ORIGINAL RECIPE, Wing
`
  .trim()
  .split(/[|\n]/);

let id = 1;
const food = (name: string) => ({
  fdcId: id++,
  name,
  category: 'Foods',
  portions: [],
  nutrients: new Map([208, 203, 205, 204].map((code) => [code, 1])),
});

const folder = mkdtempSync(join(tmpdir(), 'openfitness-'));
const file = join(folder, 'reference.db');
const survey = [...everyday.flatMap(({ ways }) => ways.map(({ usda }) => usda)), ...others].map(food);
const { unknown } = build(file, [], { survey, standard: [], nutrients: new Map() }, everyday);
const ref = wrap(new DatabaseSync(file, { readOnly: true }));
after(() => rmSync(folder, { recursive: true, force: true }));

function phone() {
  const db = wrap(new DatabaseSync(':memory:'));
  setUp(db, ref, 'lb');
  return db;
}
const db = phone();
const search = (text: string) => findFoods(db, ref, text);
const names = (text: string) => search(text).foods.map((food) => food.name);

test('the list of everyday foods has no doubles', () => {
  assert.deepEqual(unknown, []);
  assert.ok(everyday.length > 1000);
  const twice = (list: string[]) => list.filter((name, i) => list.indexOf(name) !== i);
  assert.deepEqual(twice(everyday.map(({ name }) => name.toLowerCase())), []);
  assert.deepEqual(twice(everyday.flatMap(({ ways }) => ways.map(({ usda }) => usda))), []);
  for (const { name, ways } of everyday) {
    if (ways.length === 2) assert.ok(ways.every(({ way }) => way) && ways[0]!.way !== ways[1]!.way, name);
  }
  assert.throws(() => readPlainFoods('Chicken breast'), /can't be read: Chicken breast/);
});

test('a food is one line, and the rest of USDA’s entries stay apart', () => {
  const { foods, kinds, guess } = search('chicken breast');
  assert.deepEqual(
    foods.map(({ name, detail }) => [name, detail]),
    [
      ['Chicken breast', 'Cooked'],
      ['Fried chicken breast', null],
    ],
  );
  assert.equal(kinds.length, 4, 'three ways to cook it, and the rotisserie one');
  assert.ok(kinds.every((kind) => !foods.some((food) => food.id === kind.id)));
  assert.equal(guess, null);
});

test('searches start with the food people usually mean', () => {
  const expected = {
    egg: 'Egg',
    eggs: 'Egg',
    'egg whites': 'Egg whites',
    'boiled egg': 'Egg',
    chicken: 'Chicken breast',
    'grilled chicken': 'Chicken breast',
    'ground beef': 'Ground beef, 80% lean',
    steak: 'Sirloin steak',
    salmon: 'Salmon',
    tuna: 'Canned tuna in water',
    rice: 'White rice',
    'rice with chicken': 'Chicken and rice',
    pasta: 'Pasta',
    oats: 'Oatmeal',
    bread: 'White bread',
    toast: 'White bread',
    'greek yogurt': 'Greek yogurt, nonfat',
    cheese: 'Cheddar cheese',
    milk: 'Whole milk',
    '2% milk': '2% milk',
    butter: 'Butter',
    chips: 'Potato chips',
    potatoes: 'Potato',
    tomato: 'Tomato',
    apple: 'Apple',
    banan: 'Banana',
    coffee: 'Coffee',
    beer: 'Beer',
    burger: 'Hamburger',
    pizza: 'Cheese pizza',
    'mac and cheese': 'Mac and cheese',
    'chicken and rice': 'Chicken and rice',
    'protein powder': 'Whey protein powder',
  };
  for (const [text, name] of Object.entries(expected)) assert.equal(names(text)[0], name, `searching “${text}”`);
});

test('nicknames and words written together find the food too', () => {
  for (const text of ['glizzy', 'glizzies', 'hotdog bun', 'hot dog with bun']) {
    assert.ok(names(text).includes(text.includes('bun') ? 'Hot dog bun' : 'Hot dog with bun'), text);
  }
  assert.equal(names('glizzy')[0], 'Hot dog with bun');
  assert.equal(names('coke')[0], 'Cola');
  assert.equal(names('diet coke')[0], 'Diet cola');
  assert.equal(names('icecream')[0], 'Vanilla ice cream');
  assert.equal(names('spaghetti')[0], 'Pasta');
  assert.equal(names('pbj')[0], 'Peanut butter and jelly sandwich');
});

test('typos are put right, and words that no food has are left out', () => {
  const expected = {
    'chiken brest': ['chicken breast', '', 'Chicken breast'],
    brocoli: ['broccoli', '', 'Broccoli'],
    spagetti: ['spaghetti', '', 'Pasta'],
    'costco glizzy': ['glizzy', 'costco', 'Hot dog with bun'],
    'costco glizy': ['glizzy', 'costco', 'Hot dog with bun'],
    'costco hot do': ['hot do', 'costco', 'Hot dog with bun'], // still typing
    'kirkland signature chicken breast': ['chicken breast', 'kirkland signature', 'Chicken breast'],
    'trader joes orange chicken': ['orange chicken', 'trader joes', 'Orange chicken'],
    'in n out burger': ['burger', 'out', 'Hamburger'],
    'costco food court hot dog': ['hot dog', 'costco', 'Hot dog'],
  };
  for (const [text, [food, brand, first]] of Object.entries(expected)) {
    assert.deepEqual(search(text).guess, { food, brand }, text);
    assert.equal(names(text)[0], first, text);
  }
  assert.equal(names('sweet potatoe')[0], 'Sweet potato');
  assert.equal(names('mac n cheese')[0], 'Mac and cheese');
  assert.deepEqual(search('costco'), { foods: [], kinds: [], guess: { food: '', brand: 'costco' } });
  assert.deepEqual(names('costco food court'), [], 'no angel food cake');
  assert.deepEqual(search("  % ' _ "), { foods: [], kinds: [], guess: null });
  assert.deepEqual(names('pre workout'), [], 'no pretzels');
  assert.deepEqual(names('raising canes'), [], 'no cakes');

  const words = ['chicken', 'broccoli', 'whipped', 'corn'];
  assert.equal(nearestWord('chikcen', words), 'chicken', 'two letters swapped');
  assert.equal(nearestWord('brocolli', words), 'broccoli');
  assert.equal(nearestWord('born', words), null, 'nobody gets the first letter wrong');
  assert.equal(nearestWord('con', words), null, 'too short to tell');
});

test('fast food that USDA has measured is found by its name', () => {
  const { foods, kinds, guess } = search('big mac');
  assert.deepEqual([foods, guess], [[], null], '“mac” alone would be mac and cheese');
  assert.deepEqual(kinds.map(({ name }) => name).toSorted(), ['Big Mac (McDonalds)', "McDonald's, Big Mac"]);
  assert.equal(calmName("WENDY'S, french fries"), "Wendy's, french fries");
  assert.equal(calmName('KFC, Fried Chicken, ORIGINAL RECIPE, Wing'), 'KFC, Fried Chicken, Original Recipe, Wing');
  assert.equal(calmName('Egg, whole, raw'), 'Egg, whole, raw');
});

test('raw and cooked are the same food, and it opens the way you logged it last', () => {
  const db = phone();
  const first = (text: string) => findFoods(db, ref, text).foods[0]!;
  const [cooked, raw] = [first('chicken breast'), first('raw chicken breast')];
  assert.deepEqual(
    [cooked.name, cooked.detail, raw.name, raw.detail],
    ['Chicken breast', 'Cooked', 'Chicken breast', 'Raw'],
  );
  assert.deepEqual(waysOf(ref, raw.id), {
    name: 'Chicken breast',
    ways: [
      { id: cooked.id, way: 'cooked' },
      { id: raw.id, way: 'raw' },
    ],
  });
  assert.equal(waysOf(ref, first('banana').id), null);
  assert.equal(getFood(db, ref, raw.id)!.name, 'Chicken breast, raw', 'the diary says which');
  assert.equal(
    usdaName(ref, raw.id),
    'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
    'and its page says which of USDA’s it is',
  );
  assert.equal(usdaName(ref, 'something of your own'), null);

  addEntry(db, ref, '2026-12-30', 'dinner', raw.id, { portionId: null, quantity: 200, amount: 200 });
  assert.equal(first('chicken breast').id, raw.id);
  assert.equal(first('cooked chicken breast').id, cooked.id);
});

test('food you logged before gets the plain name', () => {
  const db = phone();
  const [egg] = findFoods(db, ref, 'egg').foods;
  addEntry(db, ref, '2026-12-30', 'breakfast', egg!.id, { portionId: null, quantity: 100, amount: 100 });
  db.runSync("UPDATE food SET name = 'Egg, whole, boiled or poached' WHERE id = ?", egg!.id);
  db.runSync("INSERT INTO food (id, kind, name, source) VALUES ('mine', 'custom', 'Egg, my way', 'user')");
  renameFoods(db, ref);
  const kept = db.getAllSync<{ name: string }>('SELECT name FROM food ORDER BY kind DESC').map(({ name }) => name);
  assert.deepEqual(kept, ['Egg', 'Egg, my way']);
});

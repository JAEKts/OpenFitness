import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';

import { build } from '../scripts/build-reference.ts';
import { searchFoods } from '../src/db/foods.ts';
import { wrap } from './helpers.ts';

/**
 * USDA's real names, picked because they compete: next to every food people mean are the ones that
 * used to come first instead. Add to these when a search gives you something silly.
 */
const survey = `
Egg, creamed|Egg, deviled|Egg, Benedict|Egg, whole, raw|Egg, whole, pickled|Egg, white only, raw
Egg, whole, fried with oil|Egg, whole, boiled or poached|Egg, white, cooked, no added fat
Egg white, omelet, scrambled, or fried, with meat|Egg omelet or scrambled egg, no added fat
Chicken, back|Chicken, tail|Chicken, neck or ribs|Chicken nuggets, from frozen|Chicken fillet, grilled
Chicken breast, stewed, skin eaten|Chicken breast, grilled without sauce, skin not eaten
Chicken breast, baked, broiled, or roasted, skin not eaten, from raw
Salmon salad|Salmon cake sandwich|Lomi salmon|Fish, salmon, raw|Fish, salmon, baked or broiled
Tuna cake or patty|Tuna salad with egg|Fish, tuna, canned|Cape Cod|Fish, cod, fried|Fish, cod, baked or broiled
Rice, fried, meatless|Rice, fried, with beef|Rice cake|Rice, white, cooked, no added fat|Rice, white, cooked, glutinous
Spaghetti sauce|Spaghetti squash, cooked|Pasta, cooked|Bread, nut|Bread, soy|Bread, white|Bread, whole wheat
Yogurt, soy|Yogurt, liquid|Yogurt, whole milk, plain|Yogurt, Greek, with oats|Yogurt, Greek, nonfat milk, plain
Mozzarella sticks, breaded, baked, or fried|Cheese, Mozzarella, part skim|Cottage cheese, farmer's|Cheese, cottage, low fat
Milk, malted|Milk, whole|Milk, reduced fat (2%)|Hot chocolate / cocoa, made with whole or reduced fat (2%) milk
Butter, tub|Butter, stick|Peanut butter|Chips, rice|Potato chips, plain|Cookie, chocolate chip
Tomato, green, pickled|Tomatoes, raw|Peppers, hot, raw|Peppers, sweet, red, raw|Pepper steak|Broccoli, raw
Banana, raw|Banana, baked|Banana chips|Coffee, Cuban|Coffee, brewed|Tea, bubble|Tea, hot, leaf, black
Soft drink, cola|Soft drink, cola, diet|Soft drink, root beer|Veggie burger, on bun|Hamburger, from fast food, 1 medium patty
Bacon bits|Bacon, lettuce, tomato sandwich on wheat|Bacon, type of meat not specified, cooked
Tortilla, flour|Walnuts, excluding honey roasted|Honey
`;
const forRecipes = 'Bacon, for use on a sandwich|Chicken, for use with vegetables|Spinach, for use on a sandwich';
const standard = 'Broccoli, raw|Honey|Wheat flour, white, all-purpose, enriched, bleached|Fish, cod, Atlantic, raw';

let id = 1;
const foods = (names: string, category: string) =>
  names
    .trim()
    .split(/[|\n]/)
    .map((name) => ({
      fdcId: id++,
      name,
      category,
      portions: [],
      nutrients: new Map([208, 203, 205, 204].map((code) => [code, 1])),
    }));

const folder = mkdtempSync(join(tmpdir(), 'openfitness-'));
const file = join(folder, 'reference.db');
build(file, [], {
  survey: [...foods(survey, 'Foods'), ...foods(forRecipes, 'Not included in a food category')],
  standard: foods(standard, 'Foods'),
  nutrients: new Map(),
});
const ref = wrap(new DatabaseSync(file, { readOnly: true }));
after(() => rmSync(folder, { recursive: true, force: true }));
const search = (text: string) => searchFoods(ref, text).map((food) => food.name);

test('searches start with the food people usually mean', () => {
  const expected = {
    egg: 'Egg, whole, boiled or poached',
    'egg whites': 'Egg, white, cooked, no added fat',
    'scrambled eggs': 'Egg omelet or scrambled egg, no added fat',
    chicken: 'Chicken breast, baked, broiled, or roasted, skin not eaten, from raw',
    'grilled chicken': 'Chicken breast, grilled without sauce, skin not eaten',
    salmon: 'Fish, salmon, baked or broiled',
    tuna: 'Fish, tuna, canned',
    cod: 'Fish, cod, baked or broiled',
    rice: 'Rice, white, cooked, no added fat',
    'rice cake': 'Rice cake',
    bread: 'Bread, white',
    yogurt: 'Yogurt, whole milk, plain',
    'greek yogurt': 'Yogurt, Greek, nonfat milk, plain',
    mozzarella: 'Cheese, Mozzarella, part skim',
    'cottage cheese': 'Cheese, cottage, low fat',
    milk: 'Milk, whole',
    '2% milk': 'Milk, reduced fat (2%)',
    butter: 'Butter, stick',
    chips: 'Potato chips, plain',
    tomato: 'Tomatoes, raw',
    banana: 'Banana, raw',
    coffee: 'Coffee, brewed',
    tea: 'Tea, hot, leaf, black',
    flour: 'Wheat flour, white, all-purpose, enriched, bleached',
    honey: 'Honey',
  };
  for (const [text, name] of Object.entries(expected)) assert.equal(search(text)[0], name, `searching "${text}"`);
});

test('everyday words that USDA leaves out still find the food', () => {
  assert.equal(search('coke')[0], 'Soft drink, cola');
  assert.equal(search('diet coke')[0], 'Soft drink, cola, diet');
  assert.equal(search('bell pepper')[0], 'Peppers, sweet, red, raw');
  assert.equal(search('spaghetti')[0], 'Pasta, cooked');
  assert.equal(search('burger')[0], 'Hamburger, from fast food, 1 medium patty');
});

test("USDA's recipe amounts come last, and a food on both lists isn't pushed up twice", () => {
  assert.equal(search('bacon')[0], 'Bacon, type of meat not specified, cooked');
  assert.equal(search('bacon').at(-1), 'Bacon, for use on a sandwich');
  assert.deepEqual(search('spinach'), ['Spinach, for use on a sandwich'], 'they can still be found');
  const cod = search('cod');
  assert.ok(cod.indexOf('Fish, cod, Atlantic, raw') > cod.indexOf('Fish, cod, fried'));
});

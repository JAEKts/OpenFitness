import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, test } from 'node:test';

import { buildProducts } from '../scripts/build-products.ts';
import { addEntry, addTotals, getEntries, lastAmount } from '../src/db/diary.ts';
import { type Amount, getFood, ownFoods, recentFoods, searchOwnFoods } from '../src/db/foods.ts';
import {
  daysLoggedBefore,
  getNutrients,
  insertFood,
  type NewFood,
  removeFood,
  replaceFood,
} from '../src/db/own-foods.ts';
import {
  findProduct,
  foodForBarcode,
  keepProduct,
  type ProductRow,
  productCount,
  productSearch,
  toProductResult,
} from '../src/db/products.ts';
import {
  addIngredient,
  canGoIn,
  changeIngredient,
  createRecipe,
  getIngredient,
  getRecipe,
  removeIngredient,
  renameRecipe,
  setCookedWeight,
  setServings,
} from '../src/db/recipes.ts';
import { migrations } from '../src/db/schema.ts';
import { setUp } from '../src/db/setup.ts';
import type { Db } from '../src/db/types.ts';
import { brandedFiles, emptyDatabase, freshPhone, usdaFoods, wrap, zip } from './helpers.ts';

const phones: { cleanUp: () => void }[] = [];
const phone = () => {
  const made = freshPhone();
  phones.push(made);
  return made;
};
const folder = mkdtempSync(join(tmpdir(), 'openfitness-'));
let list: Db;
before(async () => {
  writeFileSync(join(folder, 'branded.zip'), zip(brandedFiles()));
  await buildProducts(join(folder, 'branded.zip'), join(folder, 'products.db'));
  list = wrap(new DatabaseSync(join(folder, 'products.db'), { readOnly: true }));
});
after(() => {
  phones.forEach((p) => p.cleanUp());
  rmSync(folder, { recursive: true, force: true });
});

const near = (actual: number | null | undefined, expected: number, about = 0.01) =>
  assert.ok(Math.abs((actual ?? NaN) - expected) < about, `${actual} should be about ${expected}`);
const yesterday = '2026-12-26';
const today = '2026-12-27';
const milk = '0051111000014';

const bar = (change: Partial<NewFood> = {}): NewFood => ({
  kind: 'custom',
  name: 'Peanut bar',
  brand: 'Trailhead',
  barcode: '0071234567806',
  unit: 'g',
  source: 'user',
  serving: { name: '1 bar', amount: 40 },
  per100: new Map([
    [208, 500], // 200 a bar
    [203, 25],
    [205, 50],
    [204, 25],
  ]),
  ...change,
});
/** So many of a food's first portion. */
function portions(db: Db, foodId: string, quantity: number): Amount {
  const portion = db.getFirstSync<{ id: string; amount: number }>(
    'SELECT id, amount FROM food_portion WHERE food_id = ? AND position = 0',
    foodId,
  )!;
  return { portionId: portion.id, quantity, amount: quantity * portion.amount };
}
const weight = (amount: number): Amount => ({ portionId: null, quantity: amount, amount });
const kcalOn = (db: Db, day: string) => addTotals(getEntries(db, day)).kcal.amount;

test('a database from before packaged food keeps everything in it', () => {
  const { ref } = phone();
  const db = emptyDatabase();
  // Version 4, the way 0.2.7 left it, with some food in it.
  migrations.slice(0, 4).forEach((step) => db.execSync(step));
  db.execSync(`
    PRAGMA user_version = 4;
    PRAGMA foreign_keys = ON;
    INSERT INTO profile (id, weight_unit) VALUES (1, 'lb');
    INSERT INTO meal (id, name, position) VALUES ('lunch', 'Lunch', 1);
    INSERT INTO food (id, kind, name, source, source_ref, is_favourite, updated_at)
      VALUES ('fdc:1', 'generic', 'Rice, white', 'usda_fndds', '1', 1, '2026-12-01T10:00:00.000Z');
    INSERT INTO food_portion (id, food_id, name, amount) VALUES ('fdc:1:0', 'fdc:1', '1 cup', 158);
    INSERT INTO food_nutrient (food_id, nutrient_id, per_100) VALUES ('fdc:1', 208, 129), ('fdc:1', 203, 2.67);
    INSERT INTO diary_entry (id, log_date, meal_id, food_id, portion_id, quantity, amount, logged_at)
      VALUES ('e1', '2026-12-20', 'lunch', 'fdc:1', 'fdc:1:0', 2, 316, '2026-12-20T18:00:00.000Z');`);
  const everything = () =>
    ['food', 'food_portion', 'food_nutrient', 'diary_entry'].map((table) => db.getAllSync(`SELECT * FROM ${table}`));
  const [foods, portions, nutrients, entries] = everything();

  setUp(db, ref, 'kg');
  // The same as before, next to what's new since.
  const withNew = (rows: unknown[] | undefined, added: object) =>
    rows!.map((row) => ({ ...(row as object), ...added }));
  assert.deepEqual(everything(), [
    withNew(foods, { source_year: null }),
    portions,
    nutrients,
    withNew(entries, { repeat_id: null, eaten_at: null }),
  ]);
  assert.deepEqual(db.getAllSync('PRAGMA foreign_key_check'), []);
  assert.equal(
    db.getFirstSync<{ foreign_keys: number }>('PRAGMA foreign_keys')!.foreign_keys,
    1,
    'the links are checked again',
  );
  assert.throws(() => db.runSync("DELETE FROM food WHERE id = 'fdc:1'"), /FOREIGN KEY/);
  near(kcalOn(db, '2026-12-20'), 129 * 3.16);

  // A change to a food still gets a time of its own.
  db.runSync("UPDATE food SET is_favourite = 0 WHERE id = 'fdc:1'");
  assert.notEqual(db.getFirstSync<{ at: string }>('SELECT updated_at AS at FROM food')!.at, '2026-12-01T10:00:00.000Z');
});

test('a barcode on the built-in list becomes a food that can be logged', () => {
  const { db, ref } = phone();
  assert.equal(productCount(list), 3);
  assert.equal(findProduct(list, '0099999999999'), null);

  const id = foodForBarcode(db, list, milk, today)!;
  const food = getFood(db, ref, id)!;
  assert.deepEqual(
    [food.name, food.brand, food.barcode, food.unit, food.kind, food.source, food.year],
    ['Whole Milk', 'Maple Hill', milk, 'ml', 'branded', 'usda_branded', 2023],
  );
  assert.deepEqual(
    food.portions.map(({ name, amount }) => [name, amount]),
    [['1 cup', 240]],
  );
  addEntry(db, ref, today, 'breakfast', id, portions(db, id, 1));
  near(kcalOn(db, today), 150);
  near(getNutrients(db, id).get(307), 50, 0.01);

  // Scanned again, it's the same food, with the amount from last time.
  assert.equal(foodForBarcode(db, list, milk, today), id);
  assert.equal(lastAmount(db, id)!.quantity, 1);
  assert.deepEqual(
    recentFoods(db).map((f) => [f.name, f.detail, f.per]),
    [['Whole Milk', 'Maple Hill', '1 cup (240 ml)']],
  );
  near(recentFoods(db)[0]!.kcal, 150);
});

test('when a label changes, days before today keep the old one', () => {
  const { db, ref } = phone();
  const old = keepProduct(
    db,
    {
      ...findProduct(list, milk)!,
      per100: new Map([
        [208, 50],
        [203, 3],
        [205, 5],
        [204, 2],
      ]),
    },
    yesterday,
  );
  addEntry(db, ref, yesterday, 'breakfast', old, portions(db, old, 1));
  addEntry(db, ref, today, 'breakfast', old, portions(db, old, 2));

  const id = foodForBarcode(db, list, milk, today)!;
  assert.notEqual(id, old);
  near(kcalOn(db, yesterday), 120);
  near(kcalOn(db, today), 300);
  assert.equal(recentFoods(db).length, 1, 'both versions are one food');
  assert.equal(recentFoods(db)[0]!.id, id);
  assert.equal(recentFoods(db)[0]!.per, '2 cups (480 ml)', 'with what you had last time');
  near(recentFoods(db)[0]!.kcal, 300, 0.01);
  assert.deepEqual(recentFoods(db)[0]!.usual, portions(db, id, 2), 'in the new version’s own portion');
  assert.equal(foodForBarcode(db, list, milk, today), id, 'and it settles');
  assert.equal(db.getFirstSync<{ n: number }>('SELECT count(*) AS n FROM food')!.n, 2);
});

test('packaged food is found by name, brand or both', () => {
  const found = (text: string) => {
    const search = productSearch(text, 60)!;
    return list.getAllSync<ProductRow>(search.sql, ...search.params).map(toProductResult);
  };
  assert.deepEqual(
    found('whole milk').map((r) => r.code),
    [milk],
  );
  assert.deepEqual(
    found('maple').map((r) => [r.name, r.detail, r.kcal, r.per]),
    [['Whole Milk', 'Maple Hill', 150, '1 cup']],
  );
  assert.deepEqual(
    found('oat works lemon').map((r) => r.name),
    ['Cake Mix, Lemon'],
  );
  assert.deepEqual(
    found('sparkling').map((r) => r.code),
    ['12345670'],
    'a short barcode stays short',
  );
  assert.deepEqual(found('whole lemon'), []);
  assert.equal(productSearch("  ' ", 60), null);
});

test('a food you typed in is found by its barcode and wins from the list', () => {
  const { db, ref } = phone();
  const id = insertFood(db, bar({ barcode: milk }));
  assert.equal(foodForBarcode(db, list, milk, today), id);
  const listed = () => ownFoods(db, 'custom').map((f) => [f.name, f.detail, f.kcal, f.per]);
  assert.deepEqual(listed(), [['Peanut bar', 'Trailhead', 200, '1 bar (40 g)']], 'one of it, before you’ve had any');
  addEntry(db, ref, today, 'snacks', id, portions(db, id, 2));
  near(kcalOn(db, today), 400);
  assert.deepEqual(listed(), [['Peanut bar', 'Trailhead', 400, '2 bars (80 g)']]);
  assert.deepEqual(
    searchOwnFoods(db, 'trail bar').map((f) => f.id),
    [id],
  );
  assert.deepEqual(searchOwnFoods(db, 'bars').length, 1);
  assert.deepEqual(searchOwnFoods(db, 'almond'), []);

  // Once it's removed the list counts again, and the day keeps what was eaten.
  removeFood(db, id);
  assert.notEqual(foodForBarcode(db, list, milk, today), id);
  assert.deepEqual([ownFoods(db, 'custom').length, recentFoods(db).length], [0, 0]);
  near(kcalOn(db, today), 400);
});

test('food you have had before says where its numbers are from', () => {
  const { db } = phone();
  insertFood(db, bar());
  insertFood(db, bar({ name: 'Peanut cake', brand: null }));
  insertFood(db, bar({ name: 'Peanut milk', kind: 'branded', source: 'usda_branded', barcode: milk }));
  insertFood(db, bar({ name: 'Peanut shake', kind: 'branded', source: 'open_food_facts' }));
  createRecipe(db, 'Peanut stew');
  assert.deepEqual(
    searchOwnFoods(db, 'peanut').map(({ name, detail, source }) => [name, detail, source]),
    [
      ['Peanut bar', 'Trailhead', 'your own food'],
      ['Peanut cake', 'Your own food', null],
      ['Peanut milk', 'Trailhead', 'USDA'],
      ['Peanut shake', 'Trailhead', 'Open Food Facts'],
      ['Peanut stew', 'Recipe', null],
    ],
  );
});

test('a correction counts from today, or for every day when the old numbers were wrong', () => {
  const { db, ref } = phone();
  const wrong = insertFood(db, bar());
  for (const day of ['2026-12-01', yesterday, today]) addEntry(db, ref, day, 'snacks', wrong, portions(db, wrong, 1));
  addEntry(db, ref, today, 'snacks', wrong, weight(100));
  assert.equal(daysLoggedBefore(db, wrong, today), 2);

  const heavier = bar({ serving: { name: '1 big bar', amount: 50 } });
  const second = replaceFood(db, wrong, heavier, today);
  near(kcalOn(db, yesterday), 200);
  near(kcalOn(db, today), 250 + 500);
  assert.equal(getEntries(db, today)[0]!.portion, '1 big bar');
  assert.equal(daysLoggedBefore(db, second, today), 2, 'the days before still count');
  assert.deepEqual(lastAmount(db, second), weight(100));

  const third = replaceFood(db, second, bar({ serving: { name: '1 bar', amount: 60 } }), today, true);
  assert.deepEqual([kcalOn(db, '2026-12-01'), kcalOn(db, yesterday)].map(Math.round), [300, 300]);
  near(kcalOn(db, today), 300 + 500);
  assert.deepEqual(
    ownFoods(db, 'custom').map((f) => f.id),
    [third],
  );
  assert.equal(
    db.getFirstSync<{ n: number }>('SELECT count(*) AS n FROM food WHERE replaced_by = ?', third)!.n,
    2,
    'every older version points at the newest',
  );
});

test('changing between a weight and just a serving keeps what was eaten', () => {
  const { db, ref } = phone();
  const byWeight = insertFood(db, bar());
  addEntry(db, ref, today, 'snacks', byWeight, weight(80));
  addEntry(db, ref, today, 'snacks', byWeight, portions(db, byWeight, 1));

  // 80 g was two bars, so it stays two when the weight goes.
  const byServing = replaceFood(
    db,
    byWeight,
    bar({ unit: 'serving', serving: { name: '1 bar', amount: 1 }, per100: new Map([[208, 20000]]) }),
    today,
  );
  assert.deepEqual(
    getEntries(db, today).map((e) => [e.portion, e.quantity, e.unit]),
    [
      ['1 bar', 2, 'serving'],
      ['1 bar', 1, 'serving'],
    ],
  );
  near(kcalOn(db, today), 600);
  assert.equal(addTotals(getEntries(db, today)).protein.atLeast, true, 'nobody typed in the protein');

  // Back to numbers for 100 g with no serving at all: there's no telling what a bar weighs, so nothing moves.
  const plain = replaceFood(db, byServing, bar({ serving: null }), today);
  near(kcalOn(db, today), 600);
  assert.equal(getEntries(db, today)[0]!.foodId, byServing);
  assert.equal(lastAmount(db, plain), null);
});

test('a recipe adds up its ingredients and spreads them over the cooked dish', () => {
  const { db, ref } = phone();
  const [rice] = usdaFoods(ref, 'rice white cooked');
  const egg = usdaFoods(ref, 'egg whole boiled')[0]!;
  const id = createRecipe(db, 'Egg fried rice');
  assert.deepEqual(
    [getRecipe(db, id)!.rawWeight, getFood(db, ref, id)!.per100.kcal],
    [null, null],
    'empty to start with',
  );

  const per = (food: string) => getFood(db, ref, food)!.per100;
  addIngredient(db, ref, id, rice!.id, weight(400), today);
  addIngredient(db, ref, id, egg.id, { portionId: `${egg.id}:0`, quantity: 2, amount: 100 }, today);
  setServings(db, id, 4, today);
  const total = per(rice!.id).kcal! * 4 + per(egg.id).kcal!;
  let recipe = getRecipe(db, id)!;
  assert.deepEqual(
    [recipe.rawWeight, recipe.cookedWeight, recipe.servings, recipe.ingredients.length],
    [500, null, 4, 2],
  );
  near(per(id).kcal, total / 5);
  near(recipe.ingredients[1]!.kcal, per(egg.id).kcal!);

  // The pan lost 100 g of water: the same calories in less food.
  setCookedWeight(db, id, 400, today);
  near(per(id).kcal, total / 4);
  assert.deepEqual(
    getFood(db, ref, id)!.portions.map(({ name, amount }) => [name, amount]),
    [['1 serving', 100]],
  );
  addEntry(db, ref, today, 'dinner', id, portions(db, id, 1));
  addEntry(db, ref, today, 'dinner', id, weight(200));
  near(kcalOn(db, today), total / 4 + total / 2);
  assert.deepEqual(
    ownFoods(db, 'recipe').map((f) => [f.name, f.detail, f.per]),
    [['Egg fried rice', 'Recipe', '200 g']],
  );

  // Changed on the day it's logged, what's logged moves with it.
  const [first, second] = getRecipe(db, id)!.ingredients;
  changeIngredient(db, second!.id, { portionId: null, quantity: 200, amount: 200 }, today);
  near(kcalOn(db, today), (total + per(egg.id).kcal!) * 0.75);
  removeIngredient(db, first!.id, today);
  recipe = getRecipe(db, id)!;
  assert.deepEqual(
    recipe.ingredients.map((i) => i.name),
    ['Egg'],
  );
  assert.equal(recipe.id, id, 'no earlier day has it, so it needs no second version');
  near(kcalOn(db, today), per(egg.id).kcal! * 2 * 0.75);
});

test('changing a recipe leaves earlier days alone', () => {
  const { db, ref } = phone();
  const [rice] = usdaFoods(ref, 'rice white cooked');
  const first = createRecipe(db, 'Rice');
  addIngredient(db, ref, first, rice!.id, weight(400), yesterday);
  const kcal = getFood(db, ref, rice!.id)!.per100.kcal!;
  setServings(db, first, 2, yesterday);
  addEntry(db, ref, yesterday, 'dinner', first, portions(db, first, 1));
  addEntry(db, ref, today, 'lunch', first, portions(db, first, 1));

  // Two changes in a row make one new version, and the first id still leads to it.
  const item = getRecipe(db, first)!.ingredients[0]!.id;
  changeIngredient(db, item, weight(800), today);
  setServings(db, first, 4, today);
  const now = getRecipe(db, first)!;
  assert.notEqual(now.id, first);
  assert.deepEqual([now.servings, now.ingredients.length, now.ingredients[0]!.amount], [4, 1, 800]);
  near(kcalOn(db, yesterday), kcal * 2);
  near(kcalOn(db, today), kcal * 2);
  setServings(db, first, 2, today);
  near(kcalOn(db, today), kcal * 4);
  near(kcalOn(db, yesterday), kcal * 2);
  assert.equal(db.getFirstSync<{ n: number }>("SELECT count(*) AS n FROM food WHERE kind = 'recipe'")!.n, 2);

  renameRecipe(db, first, 'Plain rice');
  assert.equal(getEntries(db, yesterday)[0]!.name, 'Plain rice');
  assert.deepEqual(
    ownFoods(db, 'recipe').map((f) => f.name),
    ['Plain rice'],
  );
  removeFood(db, now.id);
  assert.deepEqual([getRecipe(db, first), ownFoods(db, 'recipe').length, getEntries(db, today).length], [null, 0, 1]);
});

test('a corrected food also corrects the recipes it is in, and the recipes those are in', () => {
  const { db, ref } = phone();
  const food = insertFood(db, bar());
  const inner = createRecipe(db, 'Bar crumble');
  addIngredient(db, ref, inner, food, portions(db, food, 2), yesterday); // 80 g, 400 kcal
  const outer = createRecipe(db, 'Breakfast');
  addIngredient(db, ref, outer, inner, portions(db, inner, 1), yesterday);
  addEntry(db, ref, yesterday, 'breakfast', outer, portions(db, outer, 1));
  addEntry(db, ref, today, 'breakfast', outer, portions(db, outer, 1));
  near(kcalOn(db, today), 400);

  assert.equal(canGoIn(db, outer, inner), false, 'the outer one has the inner one inside');
  assert.equal(canGoIn(db, inner, inner), false);
  assert.equal(canGoIn(db, inner, outer), true);
  assert.throws(() => addIngredient(db, ref, inner, outer, portions(db, outer, 1), today), /own ingredients/);

  const better = replaceFood(db, food, bar({ serving: { name: '1 bar', amount: 50 } }), today); // now 250 a bar
  near(kcalOn(db, today), 500);
  near(kcalOn(db, yesterday), 400);
  const [ingredient] = getRecipe(db, inner)!.ingredients;
  assert.equal(ingredient!.foodId, better);
  assert.equal(getRecipe(db, outer)!.rawWeight, 100);

  // A page that was opened with an ingredient of the old version still finds it, and changes the new one.
  addEntry(db, ref, yesterday, 'snacks', inner, portions(db, inner, 1));
  const heavier = replaceFood(db, better, bar({ serving: { name: '1 bar', amount: 60 } }), today);
  assert.notEqual(getRecipe(db, inner)!.id, inner);
  assert.deepEqual(
    [getIngredient(db, ingredient!.id)!.foodId, getIngredient(db, ingredient!.id)!.amount],
    [heavier, 120],
  );
  changeIngredient(db, ingredient!.id, portions(db, heavier, 1), today);
  assert.equal(getRecipe(db, inner)!.rawWeight, 60);
});

test('a recipe says when an ingredient leaves something out, and works without weights', () => {
  const { db, ref } = phone();
  const [rice] = usdaFoods(ref, 'rice white cooked');
  const sauce = insertFood(
    db,
    bar({ name: 'Sauce', unit: 'serving', serving: { name: '1 packet', amount: 1 }, per100: new Map([[208, 9000]]) }),
  );
  const id = createRecipe(db, 'Rice with sauce');
  addIngredient(db, ref, id, rice!.id, weight(300), today);
  addEntry(db, ref, today, 'lunch', id, weight(150));
  const half = kcalOn(db, today);

  // The packet has no weight, so the dish can only go by the serving. What was logged by weight stays half of it.
  addIngredient(db, ref, id, sauce, portions(db, sauce, 1), today);
  const food = getFood(db, ref, id)!;
  assert.deepEqual([food.unit, getRecipe(db, id)!.rawWeight], ['serving', null]);
  assert.deepEqual(
    getEntries(db, today).map((e) => [e.portion, e.quantity]),
    [['1 serving', 0.5]],
  );
  near(kcalOn(db, today), half + 45);
  const totals = addTotals(getEntries(db, today));
  assert.deepEqual([totals.kcal.atLeast, totals.protein.atLeast], [false, true]);

  // Weighing the dish brings the grams back.
  setCookedWeight(db, id, 350, today);
  assert.equal(getFood(db, ref, id)!.unit, 'g');
  near(getEntries(db, today)[0]!.amount, 175);
  near(kcalOn(db, today), half + 45);
});

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { eachRow } from '../scripts/big-csv.ts';
import { buildProducts, labelCalories } from '../scripts/build-products.ts';
import { brandName, productName } from '../scripts/product-names.ts';
import { servingName } from '../src/lib/serving.ts';
import { brandedFiles, zip } from './helpers.ts';

test('a CSV file in pieces reads the same as in one go', async () => {
  const text = '\uFEFF"id","name","note"\r\n"1","Sea salt, ""flaky""","two\nlines"\n2,plain,\n\n"3","","last, one"';
  const bytes = Buffer.from(text);
  for (const size of [1, 2, 3, 7, 1000]) {
    const pieces = Array.from({ length: Math.ceil(bytes.length / size) }, (_, i) =>
      bytes.subarray(i * size, (i + 1) * size),
    );
    const rows: string[][] = [];
    await eachRow(pieces as unknown as AsyncIterable<Buffer>, ['note', 'id', 'name'], (row) => rows.push(row));
    assert.deepEqual(rows, [
      ['two\nlines', '1', 'Sea salt, "flaky"'],
      ['', '2', 'plain'],
      ['last, one', '3', ''],
    ]);
  }
  const none = eachRow([bytes] as unknown as AsyncIterable<Buffer>, ['price'], () => {});
  await assert.rejects(none, /Missing columns: price/);
});

test('names read like the pack, without the brand and the repeats', () => {
  const names: [string, string | null, string][] = [
    [
      'MAPLE HILL, POTATO CHIPS, SOUR CREAM & ONION, SOUR CREAM & ONION',
      'Maple Hill',
      'Potato Chips, Sour Cream & Onion',
    ],
    ["CAMPFIRE S'MORES GRANOLA BARS, CAMPFIRE S'MORES", 'Oat Works', "Campfire S'mores Granola Bars"],
    ['CRUSHED PINEAPPLE IN 100% PINEAPPLE JUICE, 20 OZ', null, 'Crushed Pineapple in 100% Pineapple Juice, 20 oz'],
    ['Whole milk', null, 'Whole milk'],
    ['ULTRA- FILTERED MILK 52 OUNCE Each', null, 'Ultra-Filtered Milk 52 Ounce Each'],
    ['EGG BEATERS Florentine, 15 OZ', null, 'Egg Beaters Florentine, 15 OZ'],
    ['Kettle Chips BBQ, Non-GMO', null, 'Kettle Chips BBQ, Non-GMO'],
    ['SMOKEHOUSE BBQ CHIPS', null, 'Smokehouse BBQ Chips'],
    ['MAPLE HILL', 'Maple Hill', 'Maple Hill'],
  ];
  for (const [given, brand, expected] of names) assert.equal(productName(given, brand), expected);
  assert.ok(productName('VERY LONG NAME '.repeat(12), null).length <= 80);

  assert.equal(brandName("BOB'S BEST", 'Best Foods, Inc.'), "Bob's Best");
  assert.equal(brandName('', 'The Oat Works Company-0049000000016'), 'Oat Works');
  assert.equal(brandName('NOT A BRANDED ITEM', ''), null);
});

test('servings read like the label', () => {
  const servings: [string, string | null][] = [
    ['0.25 PIZZA', '1/4 pizza'],
    ['1.5 cup', '1 1/2 cup'],
    ['2 cup', '2 cups'],
    ['8 OZA', '8 fl oz'],
    ['1.4 ONZ', '1.4 oz'],
    ['5 SPEARS | ABOUT', '5 spears'],
    ['1 cookie (16g)', '1 cookie'],
    ['2 TEASP', '2 tsp'],
    ['30 GRM', null],
    ['Amount per serving', null],
    ['', null],
  ];
  for (const [given, expected] of servings) assert.equal(servingName(given), expected, given);
});

test('calories come back the way the label rounds them', () => {
  assert.equal(labelCalories(62, 240), 150); // a cup of milk
  assert.equal(labelCalories(39, 355), 140); // a can of soda
  assert.equal(labelCalories(536, 28), 150); // an ounce of chips
  assert.equal(labelCalories(133, 15), 20);
  assert.equal(labelCalories(287, 100), 287); // too exact to be rounded, so it's left alone
});

test('the list takes the newest complete label of each product', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'openfitness-'));
  try {
    writeFileSync(join(folder, 'branded.zip'), zip(brandedFiles()));
    const found = await buildProducts(join(folder, 'branded.zip'), join(folder, 'products.db'));
    const db = new DatabaseSync(join(folder, 'products.db'), { readOnly: true });
    const list = db
      .prepare(
        `SELECT p.*, b.name AS brand, s.name AS serving
         FROM product p LEFT JOIN brand b ON b.id = p.brand LEFT JOIN serving s ON s.id = p.serving ORDER BY barcode`,
      )
      .all()
      .map((row) => ({ ...row }));
    db.close();

    assert.deepEqual(found, { barcodes: 5, count: 3 });
    assert.deepEqual(list[0], {
      barcode: 12345670,
      name: 'Sparkling Water',
      brand: null,
      serving: '1 can',
      size: 3550,
      liquid: 1,
      year: 24,
      kcal: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      fiber: null,
      sugar: null,
      saturated: null,
      sodium: 25,
      cholesterol: null,
      calcium: null,
      iron: null,
      potassium: null,
      vitamin_d: null,
      trans: null,
      added: null,
    });
    // The 2025 label has no fat, so it's the one from 2023, and not the older one either.
    const [, milk, mix] = list as { name: string; kcal: number; protein: number; vitamin_d: number; year: number }[];
    assert.deepEqual([milk!.name, milk!.year, milk!.kcal, milk!.protein], ['Whole Milk', 23, 150, 80]);
    assert.equal(milk!.vitamin_d, 25); // 41.7 international units per 100 ml is 2.5 micrograms a cup
    // Dry, the way it comes, though the prepared one is newer.
    assert.deepEqual([mix!.name, mix!.kcal], ['Cake Mix, Lemon', 160]);
    // It can't have more added sugar than sugar, so that's left out.
    const { sugar, added, trans } = list[2] as Record<string, number | null>;
    assert.deepEqual([sugar, added, trans], [200, null, 2]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

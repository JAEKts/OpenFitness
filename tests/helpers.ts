import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { crc32, deflateRawSync } from 'node:zlib';

import { build, type Lists, readExercises } from '../scripts/build-reference.ts';
import { readStandardReference, readSurveyFoods, type UsdaNutrient } from '../scripts/usda.ts';
import { otherKinds } from '../src/db/food-search.ts';
import type { FoodResult } from '../src/db/foods.ts';
import { setUp } from '../src/db/setup.ts';
import type { Db } from '../src/db/types.ts';
import { plain } from '../src/lib/text.ts';

/** Gives Node's SQLite the same calls as Expo's, so the app's own queries can run in tests. */
export function wrap(file: DatabaseSync): Db {
  const flat = (params: unknown[]) => params.flat() as SQLInputValue[];
  const db = {
    execSync: (sql: string) => file.exec(sql),
    getAllSync: (sql: string, ...params: unknown[]) =>
      file
        .prepare(sql)
        .all(...flat(params))
        .map((r) => ({ ...r })),
    getFirstSync: (sql: string, ...params: unknown[]) => {
      const row = file.prepare(sql).get(...flat(params));
      return row ? { ...row } : null;
    },
    runSync: (sql: string, ...params: unknown[]) => file.prepare(sql).run(...flat(params)),
    withTransactionSync: (task: () => void) => {
      file.exec('BEGIN');
      try {
        task();
        file.exec('COMMIT');
      } catch (error) {
        file.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return db as unknown as Db;
}

/** USDA's own entries by their names. The app shows its everyday foods first: see search.test.ts. */
export function usdaFoods(ref: Db, text: string): FoodResult[] {
  const words = plain(text).split(' ').filter(Boolean);
  return words.length === 0 ? [] : otherKinds(ref, words, 60);
}

/** A small zip file, made the way USDA's are. */
export function zip(files: Record<string, string>): Buffer {
  const parts: Buffer[] = [];
  const index: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    const packed = deflateRawSync(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(crc32(data), 16);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(at, 42);
    parts.push(local, Buffer.from(name), packed);
    index.push(entry, Buffer.from(name));
    at += 30 + name.length + packed.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(Buffer.concat(index).length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, ...index, end]);
}

export const fixture = (name: string) => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');

/** Rounded, made-up values in USDA's own file layouts. For tests only. */
export function sampleLists(): Lists {
  const nutrients = new Map<number, UsdaNutrient>();
  const survey = readSurveyFoods(Buffer.from(fixture('survey.json')), nutrients);
  const tables = ['food', 'food_category', 'food_nutrient', 'food_portion', 'nutrient', 'sr_legacy_food'];
  const folder = 'FoodData_Central_sr_legacy_food_csv_2018-04';
  const files = Object.fromEntries(tables.map((t) => [`${folder}/${t}.csv`, fixture(`standard/${t}.csv`)]));
  return { survey, standard: readStandardReference(zip(files), nutrients), nutrients };
}

export const emptyDatabase = () => wrap(new DatabaseSync(':memory:'));

/** A fresh user database and food list, as on a phone's first run. */
export function freshPhone() {
  const folder = mkdtempSync(join(tmpdir(), 'openfitness-'));
  build(join(folder, 'reference.db'), readExercises(), sampleLists());
  const ref = wrap(new DatabaseSync(join(folder, 'reference.db'), { readOnly: true }));
  const db = emptyDatabase();
  setUp(db, ref, 'kg');
  return { db, ref, cleanUp: () => rmSync(folder, { recursive: true, force: true }) };
}

/** Made-up packaged food in the layout of USDA's branded list. For tests only. */
export function brandedFiles(): Record<string, string> {
  const line = (values: (string | number)[]) =>
    values.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',');
  const table = (rows: (string | number)[][]) => rows.map(line).join('\r\n') + '\r\n';
  // id, name, barcode, brand, owner, serving size, unit, serving, date, state, then what it has per 100
  type Item = [number, string, string, string, string, number, string, string, string, string, Record<number, number>];
  const items: Item[] = [
    [
      1,
      'WHOLE MILK',
      '00051111000014',
      'MAPLE HILL',
      'Maple Hill',
      240,
      'ml',
      '1 cup',
      '2021-02-01',
      '',
      { 1008: 60, 1003: 3, 1005: 5, 1004: 3 },
    ],
    [
      2,
      'MAPLE HILL, WHOLE MILK, WHOLE MILK',
      '051111000014',
      'MAPLE HILL',
      'Maple Hill',
      240,
      'ml',
      '1 cup',
      '2023-02-01',
      '',
      { 1008: 62, 1003: 3.33, 1005: 5, 1004: 3.33, 2000: 5, 1258: 2.08, 1093: 50, 1110: 41.7 },
    ],
    [
      3,
      'WHOLE MILK, 1 GAL',
      '051111000014',
      'MAPLE HILL',
      'Maple Hill',
      240,
      'MLT',
      '1 cup',
      '2025-02-01',
      '',
      { 1008: 62, 1003: 3.33, 1005: 5 },
    ],
    [
      4,
      'CAKE MIX, LEMON',
      '071234567899',
      'OAT WORKS',
      'Oat Works',
      40,
      'g',
      '1/12 package',
      '2022-01-01',
      'UNPREPARED',
      { 1008: 400, 1003: 5, 1005: 85, 1004: 5, 1079: 2.5, 2000: 50, 1235: 90, 1257: 0.5 },
    ],
    [
      5,
      'CAKE MIX, LEMON',
      '071234567899',
      'OAT WORKS',
      'Oat Works',
      80,
      'g',
      '1 slice',
      '2024-01-01',
      'PREPARED',
      { 1008: 325, 1003: 5, 1005: 42.5, 1004: 15 },
    ],
    [
      6,
      'SPARKLING WATER',
      '12345670',
      'NOT A BRANDED ITEM',
      '',
      355,
      'ml',
      '1 CAN',
      '2024-06-01',
      '',
      { 1008: 0, 1003: 0, 1005: 0, 1004: 0, 1093: 7 },
    ],
    [
      7,
      'IMPOSSIBLE SPREAD',
      '071234567806',
      'OAT WORKS',
      'Oat Works',
      30,
      'g',
      '2 Tbsp',
      '2024-01-01',
      '',
      { 1008: 1600, 1003: 10, 1005: 90, 1004: 60 },
    ],
    [
      8,
      'VITAMIN DROPS',
      '071234567813',
      'OAT WORKS',
      'Oat Works',
      400,
      'IU',
      '1 drop',
      '2024-01-01',
      '',
      { 1008: 0, 1003: 0, 1005: 0, 1004: 0 },
    ],
    [
      9,
      'NO CALORIES GIVEN',
      '071234567820',
      'OAT WORKS',
      'Oat Works',
      30,
      'g',
      '1 bar',
      '2024-01-01',
      '',
      { 1003: 10, 1005: 50, 1004: 10 },
    ],
  ];
  return {
    'FoodData_Central_branded_food_csv/branded_food.csv': table([
      [
        'fdc_id',
        'brand_owner',
        'brand_name',
        'gtin_upc',
        'ingredients',
        'serving_size',
        'serving_size_unit',
        'household_serving_fulltext',
        'modified_date',
        'available_date',
        'preparation_state_code',
      ],
      ...items.map(([id, , barcode, brand, owner, size, unit, serving, date, state]) => [
        id,
        owner,
        brand,
        barcode,
        'WATER, "SALT"',
        size,
        unit,
        serving,
        date,
        date,
        state,
      ]),
    ]),
    'FoodData_Central_branded_food_csv/food.csv': table([
      ['fdc_id', 'data_type', 'description'],
      ...items.map(([id, name]) => [id, 'branded_food', name]),
    ]),
    'FoodData_Central_branded_food_csv/food_nutrient.csv': table([
      ['id', 'fdc_id', 'nutrient_id', 'amount'],
      ...items.flatMap((item) =>
        Object.entries(item[10]).map(([nutrient, amount], i) => [item[0] * 100 + i, item[0], nutrient, amount]),
      ),
    ]),
  };
}

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { crc32, deflateRawSync } from 'node:zlib';

import { build, type Lists, readExercises } from '../scripts/build-reference.ts';
import { readStandardReference, readSurveyFoods, type UsdaNutrient } from '../scripts/usda.ts';
import { setUp } from '../src/db/setup.ts';
import type { Db } from '../src/db/types.ts';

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

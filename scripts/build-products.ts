/**
 * Builds assets/products.db, the read-only list of US packaged food that ships with the app. A scanned
 * barcode is looked up in here first, so it works offline and nobody sees what you scan.
 *
 *   npm run products    downloads USDA's list (about 450 MB) and builds it
 *
 * GitHub does this for the released app. "npm install" runs it with --if-missing, which makes an empty
 * list, so a fresh copy of the project works at once and only looks barcodes up online. The result
 * isn't kept in git.
 *
 * The download is kept in data/usda. If it fails, get the "Branded" CSV zip from
 * https://fdc.nal.usda.gov/download-datasets in a browser, put it there, and run it again.
 */
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import { servingName } from '../src/lib/serving.ts';
import { eachRow, openInZip } from './big-csv.ts';
import { brandName, productName } from './product-names.ts';

const root = join(import.meta.dirname, '..');
const url = 'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_branded_food_csv_2026-10-29.zip';

/**
 * Whole numbers take the least room, and everything is for one serving, as on the label. `size` is a
 * serving in tenths of a gram or a milliliter. Grams of protein and so on are in tenths as well.
 */
const schema = `
CREATE TABLE brand (id INTEGER PRIMARY KEY, name TEXT NOT NULL) STRICT;
CREATE TABLE serving (id INTEGER PRIMARY KEY, name TEXT NOT NULL) STRICT;
CREATE TABLE product (
  barcode     INTEGER PRIMARY KEY,  -- as a number, so zeros in front make no difference
  name        TEXT NOT NULL,
  brand       INTEGER,
  serving     INTEGER,              -- what the label calls it, null for just "1 serving"
  size        INTEGER NOT NULL,
  liquid      INTEGER NOT NULL,     -- 1 for milliliters
  year        INTEGER NOT NULL,     -- when USDA last heard about it, 21 for 2021
  kcal        INTEGER NOT NULL,
  protein     INTEGER NOT NULL,
  carbs       INTEGER NOT NULL,
  fat         INTEGER NOT NULL,
  fiber       INTEGER,
  sugar       INTEGER,
  saturated   INTEGER,
  sodium      INTEGER,              -- mg
  cholesterol INTEGER,              -- mg
  calcium     INTEGER,              -- mg
  iron        INTEGER,              -- tenths of a mg
  potassium   INTEGER,              -- mg
  vitamin_d   INTEGER,              -- tenths of a microgram
  trans       INTEGER,
  added       INTEGER               -- the sugar that the maker put in
) STRICT;`;

/** USDA's ids in this list, in the order of the columns above, with what the stored number is a tenth of. */
const nutrients = [
  { ids: ['1008'], scale: 1 },
  { ids: ['1003'], scale: 10 },
  { ids: ['1005'], scale: 10 },
  { ids: ['1004'], scale: 10 },
  { ids: ['1079'], scale: 10 },
  { ids: ['2000'], scale: 10 },
  { ids: ['1258'], scale: 10 },
  { ids: ['1093'], scale: 1 },
  { ids: ['1253'], scale: 1 },
  { ids: ['1087'], scale: 1 },
  { ids: ['1089'], scale: 10 },
  { ids: ['1092'], scale: 1 },
  { ids: ['1114', '1110'], scale: 10 }, // micrograms, or else international units, 40 to a microgram
  { ids: ['1257'], scale: 10 },
  { ids: ['1235'], scale: 10 },
];
const columns = nutrients.length;

/**
 * Some of these are a part of another one: fiber and sugar of the carbs, both kinds of fat of the fat, and added
 * sugar of the sugar. More of the part than of the whole is a mistake, give or take the gram that labels round off.
 */
const partOf = [
  [4, 2],
  [5, 2],
  [6, 3],
  [13, 3],
  [14, 5],
] as const;

type Row = {
  id: number;
  brand: string;
  owner: string;
  serving: string;
  size: number;
  liquid: boolean;
  date: string;
  prepared: boolean;
};

const grams = new Set(['g', 'grm', 'gm']);
const milliliters = new Set(['ml', 'mlt']);

/**
 * USDA gives calories per 100 g, rounded to a whole number, so 150 for a cup of milk comes back as
 * 148.8. US labels round to 5 up to 50 calories and to 10 above that, which tells what it said.
 */
export function labelCalories(per100: number, size: number): number {
  const value = (per100 * size) / 100;
  const step = value > 50 ? 10 : 5;
  const near = Math.round(value / step) * step;
  return Math.abs(near - value) <= (0.5 * size) / 100 + 0.05 ? near : Math.round(value);
}

/** Reads the three tables that matter out of USDA's zip, and writes the list. Returns what it found. */
export async function buildProducts(zip: string, file: string) {
  // 1. Every record with a barcode. Most products have several, one for each time the maker sent it in.
  const byBarcode = new Map<number, Row[]>();
  const place = new Map<string, number>();
  await eachRow(
    openInZip(zip, 'branded_food.csv'),
    [
      'fdc_id',
      'gtin_upc',
      'brand_name',
      'brand_owner',
      'serving_size',
      'serving_size_unit',
      'household_serving_fulltext',
      'modified_date',
      'available_date',
      'preparation_state_code',
    ],
    ([id, gtin, brand, owner, amount, unit, serving, modified, available, state]) => {
      const digits = gtin!.replace(/\D/g, '');
      const barcode = Number(digits);
      const size = Number(amount);
      const measure = unit!.toLowerCase();
      if (digits.length < 8 || digits.length > 14 || barcode === 0) return;
      if (!(size > 0 && size <= 2000) || !(grams.has(measure) || milliliters.has(measure))) return;
      place.set(id!, place.size);
      const row: Row = {
        id: Number(id),
        brand: brand!,
        owner: owner!,
        serving: serving!,
        size,
        liquid: milliliters.has(measure),
        date: available || modified || '',
        prepared: state === 'PREPARED', // with the milk and eggs already in it
      };
      const rows = byBarcode.get(barcode);
      if (rows) rows.push(row);
      else byBarcode.set(barcode, [row]);
    },
  );

  // 2. Their nutrients. NaN is unknown, which isn't the same as zero.
  const values = new Float32Array(place.size * columns).fill(NaN);
  const column = new Map(nutrients.flatMap(({ ids }, i) => ids.map((id, choice) => [id, { i, choice }] as const)));
  await eachRow(openInZip(zip, 'food_nutrient.csv'), ['nutrient_id', 'fdc_id', 'amount'], ([nutrient, id, amount]) => {
    const to = column.get(nutrient!);
    const row = to && place.get(id!);
    if (!to || row === undefined || amount === '') return;
    const at = row * columns + to.i;
    if (to.choice === 0) values[at] = Number(amount);
    else if (Number.isNaN(values[at])) values[at] = Number(amount) / 40;
  });

  // 3. The newest record that has calories and all three macros.
  const chosen = new Map<number, { barcode: number; row: Row; at: number }>();
  for (const [barcode, rows] of byBarcode) {
    rows.sort(
      (a, b) => Number(a.prepared) - Number(b.prepared) || (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id),
    );
    for (const row of rows) {
      const at = place.get(String(row.id))! * columns;
      const [kcal = NaN, protein = NaN, carbs = NaN, fat = NaN] = values.subarray(at, at + 4);
      // Per 100 g. More than 100 g of macros or 900 kcal is a mistake, give or take what labels round off.
      const slack = 100 / row.size;
      const possible = protein + carbs + fat <= 105 + 1.5 * slack && kcal <= 905 + 5 * slack;
      if (possible && protein >= 0 && carbs >= 0 && fat >= 0 && kcal >= 0) {
        chosen.set(row.id, { barcode, row, at });
        break;
      }
    }
  }
  const names = new Map<number, string>();
  await eachRow(openInZip(zip, 'food.csv'), ['fdc_id', 'description'], ([id, description]) => {
    if (chosen.has(Number(id))) names.set(Number(id), description!);
  });

  // Makers spell their own name in several ways: "fairlife" and "FAIRLIFE". The most common one stands for all.
  const spellings = new Map<string, Map<string, number>>();
  for (const { row } of chosen.values()) {
    const brand = brandName(row.brand, row.owner);
    if (brand === null) continue;
    const counts = spellings.get(brand.toLowerCase()) ?? new Map<string, number>();
    spellings.set(brand.toLowerCase(), counts.set(brand, (counts.get(brand) ?? 0) + 1));
  }
  const usual = new Map([...spellings].map(([key, counts]) => [key, [...counts].sort((a, b) => b[1] - a[1])[0]![0]]));

  // 4. The list itself, in the order of the barcodes, which packs it tightest.
  rmSync(file, { force: true });
  const db = new DatabaseSync(file);
  db.exec(`${schema} BEGIN`);
  const numbering = (table: string) => {
    const ids = new Map<string, number>();
    const add = db.prepare(`INSERT INTO ${table} VALUES (?, ?)`);
    return (name: string | null) => {
      if (name === null) return null;
      if (!ids.has(name)) {
        ids.set(name, ids.size + 1);
        add.run(ids.size, name);
      }
      return ids.get(name)!;
    };
  };
  const brandId = numbering('brand');
  const servingId = numbering('serving');
  const add = db.prepare(`INSERT INTO product VALUES (${new Array(7 + columns).fill('?').join(', ')})`);
  let count = 0;
  for (const { barcode, row, at } of [...chosen.values()].sort((a, b) => a.barcode - b.barcode)) {
    const brand = usual.get(brandName(row.brand, row.owner)?.toLowerCase() ?? '') ?? null;
    const name = productName(names.get(row.id) ?? '', brand);
    if (name === '') continue;
    const amounts = nutrients.map(({ scale }, i) => {
      const per100 = values[at + i]!;
      if (Number.isNaN(per100) || per100 < 0) return null;
      return i === 0 ? labelCalories(per100, row.size) : Math.round(((per100 * row.size) / 100) * scale);
    });
    for (const [part, whole] of partOf) if (amounts[part]! > (amounts[whole] ?? Infinity) + 10) amounts[part] = null;
    const size = Math.max(1, Math.round(row.size * 10));
    const year = Number(row.date.slice(2, 4)) || 0;
    add.run(
      barcode,
      name,
      brandId(brand),
      servingId(servingName(row.serving)),
      size,
      Number(row.liquid),
      year,
      ...amounts,
    );
    count++;
  }
  db.exec('COMMIT; VACUUM');
  db.close();
  return { barcodes: byBarcode.size, count };
}

/** An empty list with the right tables. Every barcode is then looked up online. */
function buildEmpty(file: string) {
  const db = new DatabaseSync(file);
  db.exec(schema);
  db.close();
}

async function download(): Promise<string> {
  const folder = join(root, 'data/usda');
  const file = join(folder, basename(url));
  if (existsSync(file)) return file;
  console.log(`Downloading ${basename(url)}, about 450 MB`);
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`The USDA site answered ${response.status} for ${url}`);
  mkdirSync(folder, { recursive: true });
  await pipeline(
    Readable.fromWeb(response.body as import('node:stream/web').ReadableStream),
    createWriteStream(`${file}.part`),
  );
  renameSync(`${file}.part`, file);
  return file;
}

async function main() {
  const file = join(root, 'assets/products.db');
  if (process.argv.includes('--if-missing')) {
    if (!existsSync(file)) buildEmpty(file);
    return;
  }
  // Build beside the old file and swap at the end, so a failure never leaves the app without a list.
  const { barcodes, count } = await buildProducts(await download(), `${file}.new`);
  if (count < 350_000)
    throw new Error(`Only ${count} products came out (expected about 430,000). USDA's file may have changed.`);
  renameSync(`${file}.new`, file);
  const size = (statSync(file).size / 1e6).toFixed(1);
  console.log(`assets/products.db is ready: ${count.toLocaleString()} products, ${size} MB.`);
  console.log(`Left out ${(barcodes - count).toLocaleString()} without complete or possible numbers.`);
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  main().catch((error: Error) => {
    console.error(`\n${error.message}\n`);
    console.error('The list was not changed. The top of scripts/build-products.ts says how to add the file by hand.');
    process.exit(1);
  });
}

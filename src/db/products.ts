import type { Day } from '../lib/dates.ts';
import { asPacked } from '../lib/text.ts';
import type { Food, FoodResult } from './foods.ts';
import { insertFood, type NewFood, replaceFood } from './own-foods.ts';
import type { Db } from './types.ts';

/**
 * Packaged food by its barcode. The app comes with a list of US products, made by
 * scripts/build-products.ts from the labels their makers send to USDA. `list` is that database. It's
 * read-only, and separate from the other foods because it's the biggest part of the app.
 */

type Row = {
  barcode: number;
  name: string;
  brand: string | null;
  serving: string | null;
  size: number;
  liquid: number;
  year: number;
} & Record<keyof typeof stored, number | null>;

/** The list's columns by USDA nutrient number, and what the whole numbers in them are a part of. */
const stored = {
  kcal: { nutrient: 208, scale: 1 },
  protein: { nutrient: 203, scale: 10 },
  carbs: { nutrient: 205, scale: 10 },
  fat: { nutrient: 204, scale: 10 },
  fiber: { nutrient: 291, scale: 10 },
  sugar: { nutrient: 269, scale: 10 },
  saturated: { nutrient: 606, scale: 10 },
  sodium: { nutrient: 307, scale: 1 },
  cholesterol: { nutrient: 601, scale: 1 },
  calcium: { nutrient: 301, scale: 1 },
  iron: { nutrient: 303, scale: 10 },
  potassium: { nutrient: 306, scale: 1 },
  vitamin_d: { nutrient: 328, scale: 10 },
  trans: { nutrient: 605, scale: 10 },
  added: { nutrient: 539, scale: 10 },
} as const;
const names = Object.keys(stored) as (keyof typeof stored)[];

export function productCount(list: Db): number {
  return list.getFirstSync<{ n: number }>('SELECT count(*) AS n FROM product')!.n;
}

/** A product from the built-in list, with its numbers per 100 g or ml. */
export function findProduct(list: Db, barcode: string): NewFood | null {
  const row = list.getFirstSync<Row>(
    `SELECT p.barcode, p.name, b.name AS brand, s.name AS serving, p.size, p.liquid, p.year,
            ${names.map((name) => `p.${name}`).join(', ')}
     FROM product p LEFT JOIN brand b ON b.id = p.brand LEFT JOIN serving s ON s.id = p.serving
     WHERE p.barcode = ?`,
    Number(barcode),
  );
  if (!row) return null;

  const amount = row.size / 10;
  const per100 = names.flatMap((name): [number, number][] => {
    const { nutrient, scale } = stored[name];
    const value = row[name];
    return value === null ? [] : [[nutrient, (value / scale / amount) * 100]];
  });
  return {
    kind: 'branded',
    name: row.name,
    brand: row.brand,
    barcode,
    unit: row.liquid ? 'ml' : 'g',
    source: 'usda_branded',
    sourceRef: barcode,
    year: row.year ? 2000 + row.year : null,
    serving: { name: row.serving ?? '1 serving', amount },
    per100: new Map(per100),
  };
}

/**
 * Finds products by name and brand: every word has to be in one of the two. The query looks at the
 * whole list, so it's run in the background, once someone stops typing.
 */
export function productSearch(text: string, limit: number): { sql: string; params: string[] } | null {
  const words = asPacked(text).split(' ').filter(Boolean);
  if (words.length === 0) return null;
  // Apostrophes come and go: "reeses" has to find "Reese's".
  const bare = (column: string) => `replace(${column}, '''', '')`;
  return {
    sql: `
      SELECT p.barcode, p.name, b.name AS brand, s.name AS serving, p.size, p.liquid, p.kcal, max(p.year) AS year
      FROM product p LEFT JOIN brand b ON b.id = p.brand LEFT JOIN serving s ON s.id = p.serving
      WHERE ${words
        .map((_, i) => `'%' || ?${i + 3}`)
        .map(
          (has) =>
            `(${bare('p.name')} LIKE ${has} OR p.brand IN (SELECT id FROM brand WHERE ${bare('name')} LIKE ${has}))`,
        )
        .join(' AND ')}
      GROUP BY lower(p.name), p.brand, p.size, p.kcal -- the same food in packs of 6 and 12
      ORDER BY 3 * coalesce((${bare('b.name')} LIKE ?1) + (${bare('b.name')} || ' ' LIKE ?2), 0)
             + 2 * ((${bare('p.name')} LIKE ?1) + (${bare('p.name')} || ' ' LIKE ?2))
             + 5 * (${words.map((_, i) => `' ' || ${bare('p.name')} LIKE '% ' || ?${i + 3}`).join(' AND ')})
             + max(p.year) / 2.0 - length(p.name) / 12.0 DESC, p.name
      LIMIT ${limit}`,
    // The first word at the start of a name, that word as a whole, and then every word.
    params: [`${words[0]}%`, `${words[0]} %`, ...words.map((word) => `${word}%`)],
  };
}

export type ProductRow = Pick<Row, 'barcode' | 'name' | 'brand' | 'serving' | 'size' | 'liquid' | 'kcal'>;

export const toProductResult = (row: ProductRow): FoodResult & { code: string } => ({
  id: `product:${row.barcode}`,
  // The way the rest of the app writes them: 13 digits, or 8 on a small pack.
  code: String(row.barcode).padStart(row.barcode < 1e8 ? 8 : 13, '0'),
  name: row.name,
  detail: row.brand,
  kcal: row.kcal,
  per: row.serving ?? `${row.size / 10} ${row.liquid ? 'ml' : 'g'}`,
});

/** Your own version of a scanned food, if you have one. What you typed in yourself comes first. */
export function ownByBarcode(db: Db, barcode: string): Pick<Food, 'id' | 'kind' | 'source'> | null {
  return db.getFirstSync<Pick<Food, 'id' | 'kind' | 'source'>>(
    `SELECT id, kind, source FROM food
     WHERE barcode = ? AND replaced_by IS NULL AND deleted_at IS NULL
     ORDER BY kind = 'custom' DESC, created_at DESC LIMIT 1`,
    barcode,
  );
}

/**
 * The food behind a barcode, without going online. What you typed in yourself comes first. Then the
 * built-in list, and then what came from Open Food Facts before. Null when none of them has it.
 */
export function foodForBarcode(db: Db, list: Db, barcode: string, today: Day): string | null {
  const own = ownByBarcode(db, barcode);
  if (own?.kind === 'custom') return own.id;
  const product = findProduct(list, barcode);
  return product ? keepProduct(db, product, today) : (own?.id ?? null);
}

/**
 * Copies a product into the user's database and returns its id. When it's already there, that one is
 * used, or replaced if the label has changed since.
 */
export function keepProduct(db: Db, product: NewFood, today: Day): string {
  const own = ownByBarcode(db, product.barcode!);
  if (!own) return insertFood(db, product);
  if (own.kind === 'custom' || isSame(db, own.id, product)) return own.id;
  return replaceFood(db, own.id, product, today);
}

/**
 * Copies a food that the online search found, and returns its id. Restaurant food has no barcode, so it
 * goes by its number at Open Food Facts, and it's replaced when its numbers have changed there. Food with
 * a barcode stays the way it is, because looking it up by that brings more nutrients than the search does.
 */
export function keepOnline(db: Db, food: NewFood, today: Day): string {
  if (food.barcode) return ownByBarcode(db, food.barcode)?.id ?? insertFood(db, food);
  const own = db.getFirstSync<Pick<Food, 'id' | 'kind'>>(
    `SELECT now.id, now.kind FROM food f JOIN food now ON now.id = coalesce(f.replaced_by, f.id)
     WHERE f.source = ? AND f.source_ref = ? AND now.deleted_at IS NULL ORDER BY now.created_at DESC LIMIT 1`,
    food.source,
    food.sourceRef ?? null,
  );
  if (!own) return insertFood(db, food);
  return own.kind === 'custom' || isSame(db, own.id, food) ? own.id : replaceFood(db, own.id, food, today);
}

function isSame(db: Db, id: string, product: NewFood): boolean {
  const kept = db.getFirstSync<{ name: string; brand: string | null; serving: string | null; amount: number | null }>(
    `SELECT f.name, f.brand, p.name AS serving, p.amount
     FROM food f LEFT JOIN food_portion p ON p.food_id = f.id AND p.position = 0 WHERE f.id = ?`,
    id,
  )!;
  const values = new Map(
    db
      .getAllSync<{ code: number; value: number }>(
        'SELECT nutrient_id AS code, per_100 AS value FROM food_nutrient WHERE food_id = ?',
        id,
      )
      .map(({ code, value }) => [code, value]),
  );
  return (
    kept.name === product.name &&
    kept.brand === product.brand &&
    kept.serving === (product.serving?.name ?? null) &&
    Math.abs((kept.amount ?? 0) - (product.serving?.amount ?? 0)) < 0.01 &&
    values.size === product.per100.size &&
    [...product.per100].every(([code, value]) => Math.abs((values.get(code) ?? -1) - value) < 0.01)
  );
}

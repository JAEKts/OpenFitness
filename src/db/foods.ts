import { addDays, type Day } from '../lib/dates.ts';
import { amountText, foodsText, type FoodUnit } from '../lib/portions.ts';
import { plain, stem } from '../lib/text.ts';
import { later } from './meals.ts';
import type { Db } from './types.ts';

/**
 * Foods live in two places. `ref` is the read-only USDA list that ships with the app. `db` is the
 * user's own database, which gets a copy of each food the first time it's logged. That way a backup
 * is complete by itself, and an updated food list never changes what was logged before.
 *
 * Packaged food (products.ts), food you typed in (own-foods.ts) and recipes (recipes.ts) only live in
 * `db`. They can change. Then the diary's earlier days keep the version they were logged with, and
 * `replaced_by` points from every older version to the newest one.
 */

/** Null means the source doesn't say, which isn't the same as zero. */
export type Macros = {
  kcal: number | null;
  protein: number | null;
  /** All of them. `netCarbs` in diary.ts takes the fibre off. */
  carbs: number | null;
  fibre: number | null;
  fat: number | null;
  /**
   * The numbers of the ones that leave something out, such as "203,205", because an ingredient of a
   * recipe doesn't say. The real amount is at least what's here.
   */
  partial?: string | null;
};
/** `amount` is in the food's own unit. */
export type Portion = { id: string; name: string; amount: number };
export type FoodKind = 'generic' | 'branded' | 'custom' | 'recipe';
export type Food = {
  id: string;
  kind: FoodKind;
  name: string;
  brand: string | null;
  barcode: string | null;
  source: string;
  /** How old the numbers are, for packaged food. */
  year: number | null;
  unit: FoodUnit;
  per100: Macros;
  portions: Portion[];
};
/** A line in a list of foods. The calories are for `per`: "100 g" or "1 can". */
export type FoodResult = {
  id: string;
  name: string;
  detail: string | null;
  /** Where its numbers are from, unless `detail` says so. For lists that mix food from everywhere. */
  source?: string | null;
  kcal: number | null;
  per: string;
  /** How much that is, for food you've had before or typed in, so one tap can log it. */
  usual?: Amount;
  /** A recipe that logs its foods one by one. */
  isApart?: boolean;
  /** Its barcode, or its number at Open Food Facts when it has none. */
  code?: string | null;
};

/** So many of a portion, or by weight when `portionId` is null. `amount` is the two multiplied. */
export type Amount = { portionId: string | null; quantity: number; amount: number };

export const usdaId = (fdcId: number) => `fdc:${fdcId}`;
const fdcId = (id: string) => (id.startsWith('fdc:') ? Number(id.slice(4)) : null);

/** USDA's own numbers for the headline nutrients. */
export const macroCodes = { kcal: 208, protein: 203, carbs: 205, fibre: 291, fat: 204 } as const;

/** Picks the headline nutrients out of a food's rows. */
export const macroColumns = (rows: string, scale = '1') =>
  Object.entries(macroCodes)
    .map(([name, code]) => `max(CASE ${rows}.nutrient_id WHEN ${code} THEN ${rows}.per_100 END) * ${scale} AS ${name}`)
    .join(', ');

/** Goes with it for the user's own database. The built-in list has no recipes, so nothing there is partial. */
export const partialColumn = (rows: string) =>
  `group_concat(CASE WHEN ${rows}.is_partial THEN ${rows}.nutrient_id END) AS partial`;

export function scaleMacros(per100: Macros, amount: number): Macros {
  const scale = (value: number | null) => (value === null ? null : (value * amount) / 100);
  return {
    kcal: scale(per100.kcal),
    protein: scale(per100.protein),
    carbs: scale(per100.carbs),
    fibre: scale(per100.fibre),
    fat: scale(per100.fat),
    partial: per100.partial,
  };
}

export function foodCount(ref: Db): number {
  return ref.getFirstSync<{ n: number }>('SELECT count(*) AS n FROM food')!.n;
}

type OwnRow = {
  id: string;
  /** For a recipe that logs its foods one by one, how many those are. */
  apart: number | null;
  kind: FoodKind;
  source: string;
  name: string;
  brand: string | null;
  code: string | null;
  unit: FoodUnit;
  per100: number | null;
  /** Its first portion, if it has any. */
  firstId: string | null;
  first: string | null;
  size: number | null;
  /** What you had last time, and which version of the food that was. Null if you never did. */
  lastFood: string | null;
  portionId: string | null;
  quantity: number;
  amount: number;
};

/**
 * For lists: every food in the user's own database, with its first portion and how much you had last time.
 * `had` picks which times those are. Add a WHERE to it.
 */
const rowsWith = (had = 'TRUE') => `
  WITH last AS (
    SELECT coalesce(old.replaced_by, old.id) AS id, d.food_id AS lastFood, d.portion_id AS portionId, d.quantity,
           d.amount, count(DISTINCT d.log_date) AS days, max(d.created_at || printf('%012d', d.rowid)) AS at
    FROM diary_entry d JOIN food old ON old.id = d.food_id
    WHERE d.deleted_at IS NULL AND ${had} GROUP BY 1)
  SELECT f.id, f.kind, f.source, f.name, f.brand, coalesce(f.barcode, f.source_ref) AS code, f.basis_unit AS unit,
         (SELECT count(i.id) FROM recipe r LEFT JOIN recipe_item i ON i.recipe_id = r.food_id
          WHERE r.food_id = f.id AND r.is_apart = 1 GROUP BY r.food_id) AS apart,
         (SELECT per_100 FROM food_nutrient WHERE food_id = f.id AND nutrient_id = 208) AS per100,
         p.id AS firstId, p.name AS first, p.amount AS size, last.lastFood, last.portionId, last.quantity, last.amount
  FROM food f
  LEFT JOIN food_portion p ON p.food_id = f.id AND p.position = 0
  LEFT JOIN last ON last.id = f.id`;
const ownRows = rowsWith();

const ownKinds: Record<FoodKind, string | null> = {
  recipe: 'Recipe',
  custom: 'Your own food',
  generic: null,
  branded: null,
};

/** A food goes by what you had last time, or by one of its first portion, or by 100 g. */
function toResult(db: Db, row: OwnRow): FoodResult {
  const { id, kind, source, name, brand, code, unit, per100, firstId, first, size, lastFood, portionId, quantity } =
    row;
  const last = lastFood === null ? null : sameAmount(db, { portionId, quantity, amount: row.amount }, lastFood, id);
  const usual =
    last ??
    (firstId === null || size === null
      ? { portionId: null, quantity: 100, amount: 100 }
      : { portionId: firstId, quantity: 1, amount: size });
  const portion =
    usual.portionId === null || usual.portionId === firstId
      ? first
      : db.getFirstSync<{ name: string }>('SELECT name FROM food_portion WHERE id = ?', usual.portionId)!.name;
  return {
    id,
    name,
    detail: brand ?? (row.apart !== null ? 'Saved together' : ownKinds[kind]),
    source: source === 'open_food_facts' ? 'Open Food Facts' : source !== 'user' ? 'USDA' : brand && 'your own food',
    kcal: per100 === null ? null : (per100 * usual.amount) / 100,
    per:
      row.apart !== null
        ? foodsText(row.apart)
        : amountText(usual.portionId === null ? null : portion, usual.quantity, usual.amount, unit),
    usual,
    isApart: row.apart !== null,
    code,
  };
}

/** What you logged most recently, newest first, each in its newest version. */
export function recentFoods(db: Db, limit = 30): FoodResult[] {
  return db
    .getAllSync<OwnRow>(
      `${ownRows} WHERE last.id IS NOT NULL AND f.deleted_at IS NULL ORDER BY last.at DESC LIMIT ?`,
      limit,
    )
    .map((row) => toResult(db, row));
}

/**
 * What you usually have with a meal: what was in it on the most days of the last four weeks comes first, each
 * with the amount from last time. What the meal has on this day already is left out, and so is food that's
 * still waiting for its meal.
 */
export function usualFoods(db: Db, day: Day, mealId: string, limit: number): FoodResult[] {
  return db
    .getAllSync<OwnRow>(
      `${rowsWith('d.meal_id = ? AND d.log_date >= ? AND d.log_date < ?')}
       WHERE last.id IS NOT NULL AND f.deleted_at IS NULL AND f.id NOT IN (
         SELECT coalesce(old.replaced_by, old.id) FROM diary_entry d JOIN food old ON old.id = d.food_id
         WHERE d.log_date = ? AND d.meal_id IN (?, ?) AND d.deleted_at IS NULL)
       ORDER BY last.days DESC, last.at DESC LIMIT ?`,
      mealId,
      addDays(day, -28),
      day,
      day,
      mealId,
      later.id,
      limit,
    )
    .map((row) => toResult(db, row));
}

const isCurrent = 'f.replaced_by IS NULL AND f.deleted_at IS NULL';

/** The foods you typed in, or your recipes, by name. */
export function ownFoods(db: Db, kind: 'custom' | 'recipe'): FoodResult[] {
  return db
    .getAllSync<OwnRow>(`${ownRows} WHERE f.kind = ? AND ${isCurrent} ORDER BY f.name COLLATE NOCASE`, kind)
    .map((row) => toResult(db, row));
}

/** The foods with a star, from any list. */
export function favoriteFoods(db: Db): FoodResult[] {
  return db
    .getAllSync<OwnRow>(`${ownRows} WHERE f.is_favourite = 1 AND ${isCurrent} ORDER BY f.name COLLATE NOCASE`)
    .map((row) => toResult(db, row));
}

export const isFavorite = (db: Db, id: string): boolean =>
  db.getFirstSync('SELECT 1 FROM food WHERE id = ? AND is_favourite = 1', newestVersion(db, id)) !== null;

/** Gives a food a star or takes it away. A built-in food is copied first, the way logging does. */
export function setFavorite(db: Db, ref: Db, id: string, on: boolean) {
  keepFood(db, ref, id);
  db.runSync('UPDATE food SET is_favourite = ? WHERE id = ?', on ? 1 : 0, newestVersion(db, id));
}

/** The same with a search, along with packaged food you've scanned before. */
export function searchOwnFoods(db: Db, text: string): FoodResult[] {
  const words = plain(text).split(' ').filter(Boolean).map(stem);
  if (words.length === 0) return [];
  return db
    .getAllSync<OwnRow>(`${ownRows} WHERE f.kind <> 'generic' AND ${isCurrent} ORDER BY f.name COLLATE NOCASE`)
    .filter(({ name, brand }) => {
      const all = ` ${plain(name)} ${plain(brand ?? '')}`;
      return words.every((word) => all.includes(` ${word}`));
    })
    .map((row) => toResult(db, row));
}

/** What people call a food, when it's one of the everyday ones: "Chicken breast, raw". */
const builtInNames = `
  SELECT f.id, coalesce(p.name || coalesce(', ' || p.way, ''), f.name) AS name
  FROM food f LEFT JOIN plain p ON p.food_id = f.id`;

/** What USDA calls a built-in food, which may go by a shorter name here. */
export function usdaName(ref: Db, id: string): string | null {
  return ref.getFirstSync<{ name: string }>('SELECT name FROM food WHERE id = ?', fdcId(id) ?? -1)?.name ?? null;
}

/** Foods that were logged before keep up with the names in the built-in list. */
export function renameFoods(db: Db, ref: Db) {
  const kept = db.getAllSync<{ id: string; name: string }>("SELECT id, name FROM food WHERE kind = 'generic'");
  if (kept.length === 0) return;
  const names = new Map(
    ref
      .getAllSync<{ id: number; name: string }>(
        `${builtInNames} WHERE f.id IN (SELECT value FROM json_each(?))`,
        JSON.stringify(kept.map(({ id }) => fdcId(id)).filter((id) => id !== null)),
      )
      .map(({ id, name }) => [usdaId(id), name]),
  );
  for (const { id, name } of kept) {
    const now = names.get(id);
    if (now !== undefined && now !== name) db.runSync('UPDATE food SET name = ? WHERE id = ?', now, id);
  }
}

export type Way = { id: string; way: string };
/** A food that's listed both raw and cooked: what it's called, and both ways, the usual one first. */
export function waysOf(ref: Db, id: string): { name: string; ways: Way[] } | null {
  const rows = ref.getAllSync<{ id: number; name: string; way: string }>(
    `SELECT food_id AS id, name, way FROM plain
     WHERE position = (SELECT position FROM plain WHERE food_id = ? AND other IS NOT NULL) ORDER BY is_first DESC`,
    fdcId(id) ?? -1,
  );
  if (rows.length < 2) return null;
  return { name: rows[0]!.name, ways: rows.map(({ id, way }) => ({ id: usdaId(id), way })) };
}

type FoodRow = Omit<Food, 'id' | 'per100' | 'portions'> & Macros;

function toFood(id: string, row: FoodRow, portions: Portion[]): Food {
  const { kcal, protein, carbs, fibre, fat, partial, ...about } = row;
  return { id, ...about, per100: { kcal, protein, carbs, fibre, fat, partial }, portions };
}

/** The user's own copy if there is one, otherwise the built-in food. */
export function getFood(db: Db, ref: Db, id: string): Food | null {
  const query = (about: string) =>
    `SELECT f.name, f.source, ${about}, ${macroColumns('n')}
     FROM food f LEFT JOIN food_nutrient n ON n.food_id = f.id WHERE f.id = ? GROUP BY f.id`;

  const own = db.getFirstSync<FoodRow>(
    query(`f.kind, f.brand, f.barcode, f.source_year AS year, f.basis_unit AS unit, ${partialColumn('n')}`),
    id,
  );
  if (own) {
    const portions = db.getAllSync<Portion>(
      'SELECT id, name, amount FROM food_portion WHERE food_id = ? ORDER BY position',
      id,
    );
    return toFood(id, own, portions);
  }

  const usda = fdcId(id);
  if (usda === null) return null;
  const known = ref.getFirstSync<{ name: string }>(`${builtInNames} WHERE f.id = ?`, usda)?.name;
  const builtIn = ref.getFirstSync<FoodRow>(
    query("'generic' AS kind, NULL AS brand, NULL AS barcode, NULL AS year, 'g' AS unit"),
    usda,
  );
  if (!builtIn) return null;
  const portions = ref
    .getAllSync<{ position: number; name: string; grams: number }>(
      'SELECT position, name, grams FROM food_portion WHERE food_id = ? ORDER BY position',
      usda,
    )
    .map(({ position, name, grams }) => ({ id: `${id}:${position}`, name, amount: grams }));
  return toFood(id, { ...builtIn, name: known ?? builtIn.name }, portions);
}

/** The newest version of a food. Built-in ones only have one. */
export function newestVersion(db: Db, id: string): string {
  const food = db.getFirstSync<{ newest: string | null }>('SELECT replaced_by AS newest FROM food WHERE id = ?', id);
  return food?.newest ?? id;
}

/**
 * An amount of one version of a food, for another version of it: two servings stay two servings, and
 * 150 g stays 150 g. When the new version only goes by the serving, a weight turns into servings, and
 * the other way around. Null when nothing says how much a serving was.
 */
export function sameAmount(db: Db, { portionId, quantity, amount }: Amount, from: string, to: string): Amount | null {
  if (from === to) return { portionId, quantity, amount };
  const unit = (id: string) =>
    db.getFirstSync<{ unit: FoodUnit }>('SELECT basis_unit AS unit FROM food WHERE id = ?', id)!.unit;
  const portion = (id: string, position: number) =>
    db.getFirstSync<{ id: string; amount: number }>(
      'SELECT id, amount FROM food_portion WHERE food_id = ? AND position = ?',
      id,
      position,
    );
  if (portionId !== null) {
    const { position } = db.getFirstSync<{ position: number }>(
      'SELECT position FROM food_portion WHERE id = ?',
      portionId,
    )!;
    const same = portion(to, position);
    if (same) return { portionId: same.id, quantity, amount: quantity * same.amount };
    return unit(from) === 'serving' || unit(to) === 'serving' ? null : { portionId: null, quantity: amount, amount };
  }
  if (unit(to) !== 'serving') return { portionId: null, quantity, amount };
  const [old, next] = [portion(from, 0), portion(to, 0)];
  if (!old || !next) return null;
  const servings = amount / old.amount;
  return { portionId: next.id, quantity: servings, amount: servings * next.amount };
}

/** Copies a built-in food into the user's database, with every nutrient it has. Safe to repeat. */
export function keepFood(db: Db, ref: Db, id: string) {
  if (db.getFirstSync('SELECT 1 FROM food WHERE id = ?', id)) return;
  const usda = fdcId(id);
  const food = getFood(db, ref, id);
  if (usda === null || !food) throw new Error(`No food with the id ${id}`);

  db.runSync(
    "INSERT INTO food (id, kind, name, source, source_ref) VALUES (?, 'generic', ?, ?, ?)",
    id,
    food.name,
    food.source,
    String(usda),
  );
  food.portions.forEach((portion, position) =>
    db.runSync(
      'INSERT INTO food_portion (id, food_id, name, amount, position) VALUES (?, ?, ?, ?, ?)',
      portion.id,
      id,
      portion.name,
      portion.amount,
      position,
    ),
  );
  const values = JSON.stringify(
    ref.getAllSync(
      `SELECT n.nutrient_id, n.per_100, t.name, t.unit, t.position
       FROM food_nutrient n JOIN nutrient t ON t.id = n.nutrient_id WHERE n.food_id = ?`,
      usda,
    ),
  );
  // Some USDA foods list extras, such as amino acids, that the starting nutrient list leaves out.
  db.runSync(
    `INSERT OR IGNORE INTO nutrient (id, name, unit, category, position)
     SELECT value ->> 'nutrient_id', value ->> 'name', value ->> 'unit', 'other', value ->> 'position'
     FROM json_each(?)`,
    values,
  );
  db.runSync(
    `INSERT INTO food_nutrient (food_id, nutrient_id, per_100)
     SELECT ?, value ->> 'nutrient_id', value ->> 'per_100' FROM json_each(?)`,
    id,
    values,
  );
}

import type { Day } from '../lib/dates.ts';
import { type FoodUnit, oneOf } from '../lib/portions.ts';
import { type Amount, sameAmount } from './foods.ts';
import { updateRecipes } from './recipes.ts';
import { newId, now, type Db } from './types.ts';

/** Food that isn't on the built-in USDA list: packaged food, and what someone types in from a label. */
export type NewFood = {
  kind: 'branded' | 'custom';
  name: string;
  brand: string | null;
  barcode: string | null;
  unit: FoodUnit;
  source: 'usda_branded' | 'open_food_facts' | 'user';
  /** What it's called at the source, which is its barcode. */
  sourceRef?: string;
  year?: number | null;
  /** What one serving is called, and how much it is in the food's unit. */
  serving: { name: string; amount: number } | null;
  /** By USDA nutrient number, per 100 of the unit. What isn't in here is unknown. */
  per100: Map<number, number>;
};

export function insertFood(db: Db, food: NewFood): string {
  const id = newId(db);
  db.runSync(
    `INSERT INTO food (id, kind, name, brand, barcode, basis_unit, source, source_ref, source_year)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    food.kind,
    food.name,
    food.brand,
    food.barcode,
    food.unit,
    food.source,
    food.sourceRef ?? null,
    food.year ?? null,
  );
  const portions = food.serving ? [food.serving, oneOf(food.serving.name, food.serving.amount)] : [];
  portions.forEach((portion, position) => {
    if (portion === null) return;
    db.runSync(
      'INSERT INTO food_portion (id, food_id, name, amount, position) VALUES (?, ?, ?, ?, ?)',
      newId(db),
      id,
      portion.name,
      portion.amount,
      position,
    );
  });
  for (const [code, value] of food.per100) {
    db.runSync('INSERT INTO food_nutrient (food_id, nutrient_id, per_100) VALUES (?, ?, ?)', id, code, value);
  }
  return id;
}

/**
 * Puts a changed food in the place of an old one, and returns its id. What was logged from today on
 * moves to the new one, and so do recipes. Earlier days keep the old numbers, unless `everyDay` says
 * the old ones were a mistake.
 */
export function replaceFood(db: Db, oldId: string, food: NewFood, today: Day, everyDay = false): string {
  const id = insertFood(db, food);
  db.runSync('UPDATE food SET is_favourite = (SELECT is_favourite FROM food WHERE id = ?) WHERE id = ?', oldId, id);
  // Every older version points straight at the newest, so nothing has to follow a chain.
  db.runSync('UPDATE food SET replaced_by = ? WHERE id = ? OR replaced_by = ?', id, oldId, oldId);
  moveEntries(db, id, everyDay ? '0000-00-00' : today);
  updateRecipes(db, id, today);
  return id;
}

/** Moves the diary's entries of older versions over to the newest one, from a day on. */
export function moveEntries(db: Db, id: string, from: Day) {
  const entries = db.getAllSync<Amount & { entry: string; foodId: string }>(
    `SELECT d.id AS entry, d.food_id AS foodId, d.portion_id AS portionId, d.quantity, d.amount
     FROM diary_entry d JOIN food f ON f.id = d.food_id
     WHERE f.replaced_by = ? AND d.log_date >= ? AND d.deleted_at IS NULL`,
    id,
    from,
  );
  for (const { entry, foodId, ...amount } of entries) {
    const same = sameAmount(db, amount, foodId, id);
    if (!same) continue; // it stays with the version it was logged with
    db.runSync(
      'UPDATE diary_entry SET food_id = ?, portion_id = ?, quantity = ?, amount = ? WHERE id = ?',
      id,
      same.portionId,
      same.quantity,
      same.amount,
      entry,
    );
  }
}

/** How many days before today have this food, in any of its versions. */
export function daysLoggedBefore(db: Db, id: string, today: Day): number {
  return db.getFirstSync<{ n: number }>(
    `SELECT count(DISTINCT d.log_date) AS n FROM diary_entry d JOIN food f ON f.id = d.food_id
     WHERE (f.id = ? OR f.replaced_by = ?) AND d.log_date < ? AND d.deleted_at IS NULL`,
    id,
    id,
    today,
  )!.n;
}

/** Every nutrient of a food that the label form shows, per 100 of its unit. */
export function getNutrients(db: Db, id: string): Map<number, number> {
  return new Map(
    db
      .getAllSync<{ code: number; value: number }>(
        'SELECT nutrient_id AS code, per_100 AS value FROM food_nutrient WHERE food_id = ?',
        id,
      )
      .map(({ code, value }) => [code, value]),
  );
}

/** Takes a food or recipe off the lists. Days and recipes that have it keep it. */
export function removeFood(db: Db, id: string) {
  db.runSync('UPDATE food SET deleted_at = ? WHERE id = ?', now(), id);
}

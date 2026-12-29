import type { Day } from '../lib/dates.ts';
import type { FoodUnit } from '../lib/portions.ts';
import { type Amount, keepFood, macroCodes, macroColumns, type Macros, partialColumn, sameAmount } from './foods.ts';
import { newId, now, type Db } from './types.ts';

export type Meal = { id: string; name: string };
export type Entry = Macros & {
  id: string;
  mealId: string;
  foodId: string;
  name: string;
  brand: string | null;
  portionId: string | null;
  portion: string | null;
  quantity: number;
  /** In the food's own unit. */
  amount: number;
  unit: FoodUnit;
};

export function getMeals(db: Db): Meal[] {
  return db.getAllSync<Meal>('SELECT id, name FROM meal WHERE deleted_at IS NULL ORDER BY position');
}

const entryColumns = `
  SELECT d.id, d.meal_id AS mealId, d.food_id AS foodId, f.name, f.brand, f.basis_unit AS unit,
         d.portion_id AS portionId, p.name AS portion, d.quantity, d.amount,
         ${macroColumns('n', 'd.amount / 100')}, ${partialColumn('n')}
  FROM diary_entry d
  JOIN food f ON f.id = d.food_id
  LEFT JOIN food_portion p ON p.id = d.portion_id
  LEFT JOIN food_nutrient n ON n.food_id = d.food_id AND n.nutrient_id IN (203, 204, 205, 208, 291)
  WHERE d.deleted_at IS NULL`;

export function getEntries(db: Db, day: Day): Entry[] {
  return db.getAllSync<Entry>(`${entryColumns} AND d.log_date = ? GROUP BY d.id ORDER BY d.created_at, d.rowid`, day);
}

export function getEntry(db: Db, id: string): Entry | null {
  return db.getFirstSync<Entry>(`${entryColumns} AND d.id = ? GROUP BY d.id`, id);
}

/**
 * How much of this food you had last time, so it can be offered again. After a food was changed, that
 * can be from an older version of it, with the same portions in the same order.
 */
export function lastAmount(db: Db, foodId: string): Amount | null {
  const last = db.getFirstSync<Amount & { foodId: string }>(
    `SELECT d.food_id AS foodId, d.portion_id AS portionId, d.quantity, d.amount
     FROM diary_entry d JOIN food f ON f.id = d.food_id
     WHERE (f.id = ? OR f.replaced_by = ?) AND d.deleted_at IS NULL ORDER BY d.created_at DESC, d.rowid DESC LIMIT 1`,
    foodId,
    foodId,
  );
  return last && sameAmount(db, last, last.foodId, foodId);
}

export type Total = { amount: number; atLeast: boolean };
export type Totals = Record<'kcal' | 'protein' | 'carbs' | 'fat', Total>;

/** Carbs without the fibre. */
const netCarbs = ({ carbs, fibre }: Macros) => (carbs === null ? null : Math.max(0, carbs - (fibre ?? 0)));

/** Adds up a day or a meal. A food with a value missing makes that total an "at least". */
export function addTotals(entries: Macros[], net = false): Totals {
  const total = (name: keyof Totals, value = (entry: Macros) => entry[name]): Total => ({
    amount: entries.reduce((sum, entry) => sum + (value(entry) ?? 0), 0),
    atLeast: entries.some((entry) => entry[name] === null || entry.partial?.includes(String(macroCodes[name]))),
  });
  return {
    kcal: total('kcal'),
    protein: total('protein'),
    carbs: total('carbs', net ? netCarbs : undefined),
    fat: total('fat'),
  };
}

export function addEntry(db: Db, ref: Db, day: Day, mealId: string, foodId: string, amount: Amount) {
  keepFood(db, ref, foodId);
  const id = newId(db);
  db.runSync(
    `INSERT INTO diary_entry (id, log_date, meal_id, food_id, portion_id, quantity, amount, logged_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    day,
    mealId,
    foodId,
    amount.portionId,
    amount.quantity,
    amount.amount,
    now(),
  );
  return id;
}

export function changeEntry(db: Db, id: string, mealId: string, amount: Amount) {
  db.runSync(
    'UPDATE diary_entry SET meal_id = ?, portion_id = ?, quantity = ?, amount = ? WHERE id = ?',
    mealId,
    amount.portionId,
    amount.quantity,
    amount.amount,
    id,
  );
}

export function removeEntry(db: Db, id: string) {
  db.runSync('UPDATE diary_entry SET deleted_at = ? WHERE id = ?', now(), id);
}

/** Whether everything eaten that day is in the diary. Only these days can tell what someone really burns. */
export const isFullyLogged = (db: Db, day: Day) =>
  db.getFirstSync('SELECT 1 FROM day WHERE log_date = ? AND food_complete = 1 AND deleted_at IS NULL', day) !== null;

export function setFullyLogged(db: Db, day: Day, done: boolean) {
  db.runSync(
    `INSERT INTO day (log_date, food_complete) VALUES (?, ?)
     ON CONFLICT (log_date) DO UPDATE SET food_complete = excluded.food_complete, deleted_at = NULL`,
    day,
    done ? 1 : 0,
  );
}

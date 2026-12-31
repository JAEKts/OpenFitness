import type { Day, Month } from '../lib/dates.ts';
import type { FoodUnit } from '../lib/portions.ts';
import {
  type Amount,
  keepFood,
  macroCodes,
  macroColumns,
  type Macros,
  newestVersion,
  partialColumn,
  sameAmount,
} from './foods.ts';
import { getMeals, later, openLater } from './meals.ts';
import { newId, now, type Db } from './types.ts';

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
  loggedAt: string;
  /** By the clock, such as "18:30". Null when you didn't say. */
  eatenAt: string | null;
  /** It logged itself, or it's the one that the others come from. */
  repeats: 0 | 1;
};

const entryColumns = `
  SELECT d.id, d.meal_id AS mealId, d.food_id AS foodId, f.name, f.brand, f.basis_unit AS unit,
         d.portion_id AS portionId, p.name AS portion, d.quantity, d.amount, d.logged_at AS loggedAt,
         d.eaten_at AS eatenAt,
         EXISTS (SELECT 1 FROM repeat_food r WHERE r.id = d.repeat_id AND r.deleted_at IS NULL) AS repeats,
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

/** The days of a month with food on them. */
export const daysWithFood = (db: Db, month: Month): Day[] =>
  db
    .getAllSync<{ day: Day }>(
      'SELECT DISTINCT log_date AS day FROM diary_entry WHERE log_date LIKE ? AND deleted_at IS NULL',
      `${month}-%`,
    )
    .map(({ day }) => day);

/** The latest day before this one that has food on it. */
export const lastDayWithFood = (db: Db, before: Day): Day | null =>
  db.getFirstSync<{ day: Day | null }>(
    'SELECT max(log_date) AS day FROM diary_entry WHERE log_date < ? AND deleted_at IS NULL',
    before,
  )!.day;

/** Returns the new entry's id. */
export function addEntry(db: Db, ref: Db, day: Day, mealId: string, foodId: string, amount: Amount): string {
  keepFood(db, ref, foodId);
  if (mealId === later.id) openLater(db);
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
  moveEntry(db, id, mealId);
  db.runSync(
    'UPDATE diary_entry SET portion_id = ?, quantity = ?, amount = ? WHERE id = ?',
    amount.portionId,
    amount.quantity,
    amount.amount,
    id,
  );
}

/** Makes an entry one of another food: raw chicken in place of cooked. Its amount is set separately. */
export function changeFood(db: Db, ref: Db, id: string, foodId: string) {
  keepFood(db, ref, foodId);
  db.runSync('UPDATE diary_entry SET food_id = ?, portion_id = NULL WHERE id = ?', foodId, id);
}

export function moveEntry(db: Db, id: string, mealId: string) {
  if (mealId === later.id) openLater(db);
  db.runSync('UPDATE diary_entry SET meal_id = ? WHERE id = ?', mealId, id);
}

export function removeEntry(db: Db, id: string) {
  db.runSync('UPDATE diary_entry SET deleted_at = ? WHERE id = ?', now(), id);
}

/** Takes that back. */
export function restoreEntry(db: Db, id: string) {
  db.runSync('UPDATE diary_entry SET deleted_at = NULL WHERE id = ?', id);
}

/** When you ate it, as "18:30". */
export function setEatenAt(db: Db, id: string, time: string | null) {
  db.runSync('UPDATE diary_entry SET eaten_at = ? WHERE id = ?', time, id);
}

/** Puts entries on another day, in another meal, or both. Returns where they were, for `putBack`. */
export function moveAll(db: Db, ids: string[], { day, mealId }: { day?: Day; mealId?: string }): Place[] {
  if (mealId === later.id) openLater(db);
  return ids.map((id) => {
    const before = db.getFirstSync<Place>(
      'SELECT id, log_date AS day, meal_id AS mealId FROM diary_entry WHERE id = ?',
      id,
    )!;
    // On another day, it isn't the one that logged itself there anymore.
    db.runSync(
      `UPDATE diary_entry SET repeat_id = CASE WHEN log_date = ?2 THEN repeat_id END, log_date = ?2, meal_id = ?3
       WHERE id = ?1`,
      id,
      day ?? before.day,
      mealId ?? before.mealId,
    );
    return before;
  });
}

type Place = { id: string; day: Day; mealId: string };
export function putBack(db: Db, places: Place[]) {
  for (const { id, day, mealId } of places) {
    db.runSync('UPDATE diary_entry SET log_date = ?, meal_id = ? WHERE id = ?', day, mealId, id);
  }
}

/**
 * Logs entries once more on another day, each in its own meal unless you say which one. If a food was changed since,
 * it's the new version of it. Returns the new entries' ids.
 */
export function copyEntries(db: Db, ref: Db, ids: string[], day: Day, mealId?: string): string[] {
  const meals = new Set(getMeals(db).map((meal) => meal.id));
  return ids.flatMap((id) => {
    const entry = getEntry(db, id);
    if (!entry) return [];
    const food = newestVersion(db, entry.foodId);
    const amount = sameAmount(db, entry, entry.foodId, food) ?? entry;
    const meal = mealId ?? (meals.has(entry.mealId) ? entry.mealId : later.id);
    return [addEntry(db, ref, day, meal, amount === entry ? entry.foodId : food, amount)];
  });
}

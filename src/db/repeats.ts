import { addDays, type Day } from '../lib/dates.ts';
import type { FoodUnit } from '../lib/portions.ts';
import { weekdayOf } from '../lib/training-days.ts';
import { type Amount, newestVersion, sameAmount } from './foods.ts';
import { later, openLater } from './meals.ts';
import { newId, now, type Db } from './types.ts';

/** A food that logs itself on the weekdays you chose, 0 for Sunday. */
export type Repeat = Amount & {
  id: string;
  foodId: string;
  name: string;
  portion: string | null;
  unit: FoodUnit;
  mealId: string;
  meal: string;
  weekdays: number[];
};

const columns = `
  SELECT r.id, r.food_id AS foodId, f.name, r.portion_id AS portionId, p.name AS portion, f.basis_unit AS unit,
         r.quantity, r.amount, r.meal_id AS mealId, m.name AS meal, r.weekdays AS bits
  FROM repeat_food r JOIN food f ON f.id = r.food_id JOIN meal m ON m.id = r.meal_id
  LEFT JOIN food_portion p ON p.id = r.portion_id
  WHERE r.deleted_at IS NULL`;
type Row = Omit<Repeat, 'weekdays'> & { bits: number };
const toRepeat = ({ bits, ...row }: Row): Repeat => ({
  ...row,
  weekdays: [0, 1, 2, 3, 4, 5, 6].filter((weekday) => bits & (1 << weekday)),
});
const toBits = (weekdays: number[]) => weekdays.reduce((bits, weekday) => bits | (1 << weekday), 0);

export const getRepeats = (db: Db): Repeat[] =>
  db.getAllSync<Row>(`${columns} ORDER BY m.position, r.created_at, r.rowid`).map(toRepeat);

/** The one that logged an entry, or that was started from it. Null once it's stopped. */
export function repeatOf(db: Db, entryId: string): Repeat | null {
  const row = db.getFirstSync<Row>(
    `${columns} AND r.id = (SELECT repeat_id FROM diary_entry WHERE id = ?)`,
    entryId,
  );
  return row && toRepeat(row);
}

/** Has an entry log itself on these weekdays, from tomorrow on. */
export function startRepeat(db: Db, entryId: string, weekdays: number[], today: Day): string {
  const id = newId(db);
  db.runSync(
    `INSERT INTO repeat_food (id, meal_id, food_id, portion_id, quantity, amount, eaten_at, weekdays, filled_to)
     SELECT ?, meal_id, food_id, portion_id, quantity, amount, eaten_at, ?, ? FROM diary_entry WHERE id = ?`,
    id,
    toBits(weekdays),
    today,
    entryId,
  );
  db.runSync('UPDATE diary_entry SET repeat_id = ? WHERE id = ?', id, entryId);
  return id;
}

/** Other weekdays, from tomorrow on. */
export function setWeekdays(db: Db, id: string, weekdays: number[]) {
  db.runSync('UPDATE repeat_food SET weekdays = ? WHERE id = ?', toBits(weekdays), id);
}

/** What's logged already stays. */
export function stopRepeat(db: Db, id: string) {
  db.runSync('UPDATE repeat_food SET deleted_at = ? WHERE id = ?', now(), id);
}

/** Takes that back. */
export function goOnRepeating(db: Db, id: string) {
  db.runSync('UPDATE repeat_food SET deleted_at = NULL WHERE id = ?', id);
}

/** From the next time on, it logs what this entry says: its amount, meal and time. */
export function repeatLike(db: Db, id: string, entryId: string) {
  db.runSync(
    `UPDATE repeat_food SET (meal_id, food_id, portion_id, quantity, amount, eaten_at) =
       (SELECT meal_id, food_id, portion_id, quantity, amount, eaten_at FROM diary_entry WHERE id = ?)
     WHERE id = ?`,
    entryId,
    id,
  );
}

type Due = Amount & { id: string; mealId: string; foodId: string; isGone: number; bits: number; filledTo: Day };

const dueRows = (db: Db, today: Day) =>
  db.getAllSync<Due>(
    `SELECT r.id, CASE WHEN m.deleted_at IS NULL THEN r.meal_id ELSE '${later.id}' END AS mealId, r.food_id AS foodId,
            r.portion_id AS portionId, r.quantity, r.amount, r.weekdays AS bits, r.filled_to AS filledTo,
            f.deleted_at IS NOT NULL AND f.replaced_by IS NULL AS isGone
     FROM repeat_food r JOIN food f ON f.id = r.food_id JOIN meal m ON m.id = r.meal_id
     WHERE r.deleted_at IS NULL AND r.filled_to < ?`,
    today,
  );

/** Whether there's anything for `fillRepeats` to do. */
export const isRepeatDue = (db: Db, today: Day): boolean => dueRows(db, today).length > 0;

/** After this many days away, it only looks back this far. */
const furthest = 31;

/** Logs what repeats, on every day up to today that it hasn't been seen to. Nothing comes back that you took off. */
export function fillRepeats(db: Db, today: Day) {
  for (const { id, mealId, foodId, isGone, bits, filledTo, ...amount } of dueRows(db, today)) {
    // A food that was changed since goes on as its new version, and a deleted one stops.
    const food = newestVersion(db, foodId);
    const same = sameAmount(db, amount, foodId, food);
    if (isGone || !same) {
      stopRepeat(db, id);
      continue;
    }
    if (mealId === later.id) openLater(db);
    const oldest = addDays(today, 1 - furthest);
    let day = addDays(filledTo, 1);
    if (day < oldest) day = oldest;
    for (; day <= today; day = addDays(day, 1)) {
      if (!(bits & (1 << weekdayOf(day)))) continue;
      db.runSync(
        `INSERT OR IGNORE INTO diary_entry
           (id, log_date, meal_id, food_id, portion_id, quantity, amount, eaten_at, logged_at, repeat_id)
         SELECT ?, ?, ?, ?, ?, ?, ?, eaten_at, ?, id FROM repeat_food WHERE id = ?`,
        newId(db),
        day,
        mealId,
        food,
        same.portionId,
        same.quantity,
        same.amount,
        now(),
        id,
      );
    }
    db.runSync(
      `UPDATE repeat_food SET filled_to = ?, food_id = ?, portion_id = ?, quantity = ?, amount = ? WHERE id = ?`,
      today,
      food,
      same.portionId,
      same.quantity,
      same.amount,
      id,
    );
  }
}

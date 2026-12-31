import type { Day } from '../lib/dates.ts';
import { newId, now, type Db } from './types.ts';

/** Something to drink, in milliliters. */
export type Drink = { id: string; ml: number; at: string };

export const getDrinks = (db: Db, day: Day): Drink[] =>
  db.getAllSync<Drink>(
    'SELECT id, ml, created_at AS at FROM water WHERE log_date = ? AND deleted_at IS NULL ORDER BY created_at, rowid',
    day,
  );

/** All of a day's drinks together. */
export const waterOn = (db: Db, day: Day): number =>
  db.getFirstSync<{ ml: number }>(
    'SELECT coalesce(sum(ml), 0) AS ml FROM water WHERE log_date = ? AND deleted_at IS NULL',
    day,
  )!.ml;

/** For each day with something on it. */
export const waterByDay = (db: Db, from: Day, to: Day): { day: Day; ml: number }[] =>
  db.getAllSync(
    `SELECT log_date AS day, sum(ml) AS ml FROM water
     WHERE log_date BETWEEN ? AND ? AND deleted_at IS NULL GROUP BY log_date ORDER BY log_date`,
    from,
    to,
  );

export function addWater(db: Db, day: Day, ml: number): string {
  const id = newId(db);
  db.runSync('INSERT INTO water (id, log_date, ml) VALUES (?, ?, ?)', id, day, ml);
  return id;
}

export function removeWater(db: Db, id: string) {
  db.runSync('UPDATE water SET deleted_at = ? WHERE id = ?', now(), id);
}

/** Takes that back. */
export function restoreWater(db: Db, id: string) {
  db.runSync('UPDATE water SET deleted_at = NULL WHERE id = ?', id);
}

import type { Day } from '../lib/dates.ts';
import type { GoalKind } from '../lib/needs.ts';
import { newId, now, type Db } from './types.ts';

/** `rate` is the percent of body weight to gain a week, below zero to lose. */
export type Goal = { kind: GoalKind; rate: number };

export function getGoal(db: Db): Goal | null {
  return db.getFirstSync<Goal>(
    `SELECT kind, rate_pct_week AS rate FROM goal
     WHERE ends_on IS NULL AND deleted_at IS NULL ORDER BY starts_on DESC, created_at DESC LIMIT 1`,
  );
}

/** The goal and the day it began, for drawing its pace, and the weight to get to. */
export function getGoalWithStart(db: Db): { rate: number; from: Day; targetKg: number | null } | null {
  return db.getFirstSync<{ rate: number; from: Day; targetKg: number | null }>(
    `SELECT rate_pct_week AS rate, starts_on AS "from", target_kg AS targetKg FROM goal
     WHERE ends_on IS NULL AND deleted_at IS NULL ORDER BY starts_on DESC, created_at DESC LIMIT 1`,
  );
}

/** Starts a goal, and ends the one before it. Goals that lasted less than a day aren't kept. */
export function setGoal(db: Db, day: Day, rate: number) {
  const current = getGoal(db);
  if (current?.rate === rate) return;
  const targetKg = getGoalWithStart(db)?.targetKg ?? null;
  db.runSync(
    `UPDATE goal SET ends_on = ?, deleted_at = CASE WHEN starts_on = ? THEN ? END
     WHERE ends_on IS NULL AND deleted_at IS NULL`,
    day,
    day,
    now(),
  );
  const kind: GoalKind = rate > 0 ? 'gain' : rate < 0 ? 'lose' : 'maintain';
  db.runSync(
    'INSERT INTO goal (id, kind, rate_pct_week, starts_on, target_kg) VALUES (?, ?, ?, ?, ?)',
    newId(db),
    kind,
    rate,
    day,
    targetKg,
  );
}

/** The weight to get to, in kilograms. Null for just a pace. */
export function setGoalWeight(db: Db, day: Day, targetKg: number | null) {
  if (getGoal(db) === null) setGoal(db, day, 0);
  db.runSync('UPDATE goal SET target_kg = ? WHERE ends_on IS NULL AND deleted_at IS NULL', targetKg);
}

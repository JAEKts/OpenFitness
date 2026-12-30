import { type Day, today } from '../lib/dates.ts';
import { isTooFar, usualDays } from '../lib/usual.ts';
import { dayTargets } from './training-plan.ts';
import type { Db } from './types.ts';

export type LoggedDay = {
  day: Day;
  kcal: number;
  /** What you usually eat around that day. Null in your first week. */
  usual: number | null;
  /** So far from it that something is probably missing or mistyped. */
  isOdd: boolean;
  /** Odd, but you said it's right. */
  isKept: boolean;
  /** Whether it says anything about what you burn. */
  counts: boolean;
};

/** Every day with food on it before `until`, which itself isn't over yet. They all count, except the odd ones. */
export function loggedDays(db: Db, until: Day = today()): LoggedDay[] {
  const rows = db.getAllSync<{ day: Day; kcal: number; kept: number }>(
    `SELECT d.log_date AS day, sum(n.per_100 * d.amount / 100) AS kcal, coalesce(max(day.food_complete), 0) AS kept
     FROM diary_entry d
     JOIN food_nutrient n ON n.food_id = d.food_id AND n.nutrient_id = 208
     LEFT JOIN day ON day.log_date = d.log_date AND day.deleted_at IS NULL
     WHERE d.deleted_at IS NULL AND d.log_date < ?
     GROUP BY d.log_date ORDER BY d.log_date`,
    until,
  );
  const targetOn = dayTargets(db);
  const usual = usualDays(rows.map(({ day, kcal }) => ({ day, kcal, target: targetOn(day).targets?.kcal ?? null })));
  return rows.map(({ day, kcal, kept }, i) => {
    const isOdd = isTooFar(kcal, usual[i]!);
    const isKept = isOdd && kept === 1;
    return { day, kcal, usual: usual[i]!, isOdd, isKept, counts: !isOdd || isKept };
  });
}

/**
 * Counts an odd day after all, or stops doing that. It's kept where versions up to 0.2.12 had a tick for
 * days that were fully logged, so those still count too.
 */
export function keepDay(db: Db, day: Day, keep: boolean) {
  db.runSync(
    `INSERT INTO day (log_date, food_complete) VALUES (?, ?)
     ON CONFLICT (log_date) DO UPDATE SET food_complete = excluded.food_complete, deleted_at = NULL`,
    day,
    keep ? 1 : 0,
  );
}

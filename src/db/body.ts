import type { Day } from '../lib/dates.ts';
import type { WeightUnit } from '../lib/units.ts';
import { newId, now, type Db } from './types.ts';

export type WeighIn = { id: string; day: Day; value: number; unit: WeightUnit };

const columns = "SELECT id, log_date AS day, value, unit FROM body_entry WHERE kind = 'weight' AND deleted_at IS NULL";

export function getWeighIn(db: Db, day: Day): WeighIn | null {
  return db.getFirstSync<WeighIn>(`${columns} AND log_date = ?`, day);
}

/** The latest one before a day, to start the next one from. */
export function lastWeighIn(db: Db, before: Day): WeighIn | null {
  return db.getFirstSync<WeighIn>(`${columns} AND log_date < ? ORDER BY log_date DESC LIMIT 1`, before);
}

/** One weigh-in a day. Saving again replaces that day's number. */
export function saveWeighIn(db: Db, day: Day, value: number, unit: WeightUnit) {
  const existing = getWeighIn(db, day);
  if (existing) {
    db.runSync(
      'UPDATE body_entry SET value = ?, unit = ?, measured_at = ? WHERE id = ?',
      value,
      unit,
      now(),
      existing.id,
    );
  } else {
    db.runSync(
      "INSERT INTO body_entry (id, log_date, kind, value, unit, measured_at) VALUES (?, ?, 'weight', ?, ?, ?)",
      newId(db),
      day,
      value,
      unit,
      now(),
    );
  }
}

/** Takes back a removal, unless you've weighed in again since. */
export function restoreWeighIn(db: Db, { id, day }: WeighIn) {
  if (getWeighIn(db, day) === null) db.runSync('UPDATE body_entry SET deleted_at = NULL WHERE id = ?', id);
}

export function removeWeighIn(db: Db, day: Day) {
  db.runSync(
    "UPDATE body_entry SET deleted_at = ? WHERE kind = 'weight' AND log_date = ? AND deleted_at IS NULL",
    now(),
    day,
  );
}

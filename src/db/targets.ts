import type { Day } from '../lib/dates.ts';
import type { Grams } from '../lib/macros.ts';
import { newId, now, type Db } from './types.ts';

export type Targets = Grams & { kcal: number };

// USDA's own codes for the four.
const codes: Record<keyof Targets, number> = { kcal: 208, protein: 203, carbs: 205, fat: 204 };

/**
 * The targets for a day: the latest set on or before it. A new target counts from the day you set
 * it, so older days keep the one you had then. Days before your first target are shown with that one.
 */
export function getTargets(db: Db, day: Day): Targets | null {
  const from = db.getFirstSync<{ day: Day }>(
    `SELECT valid_from AS day FROM nutrient_target
     WHERE nutrient_id = 208 AND day_type = 'any' AND deleted_at IS NULL
     ORDER BY valid_from <= ? DESC, CASE WHEN valid_from <= ? THEN valid_from END DESC, valid_from LIMIT 1`,
    day,
    day,
  );
  if (!from) return null;
  const rows = db.getAllSync<{ code: number; amount: number }>(
    `SELECT nutrient_id AS code, min_amount AS amount FROM nutrient_target
     WHERE valid_from = ? AND day_type = 'any' AND deleted_at IS NULL`,
    from.day,
  );
  const amount = (name: keyof Targets) => rows.find((row) => row.code === codes[name])?.amount ?? 0;
  const targets = { kcal: amount('kcal'), protein: amount('protein'), carbs: amount('carbs'), fat: amount('fat') };
  return targets.kcal > 0 ? targets : null;
}

/** Whether the targets for a day are ones you typed in, not the ones the app worked out. */
export function hasOwnTargets(db: Db, day: Day): boolean {
  const latest = db.getFirstSync<{ source: string }>(
    `SELECT source FROM nutrient_target
     WHERE nutrient_id = 208 AND day_type = 'any' AND deleted_at IS NULL AND valid_from <= ?
     ORDER BY valid_from DESC LIMIT 1`,
    day,
  );
  return latest?.source === 'user';
}

/** Every set of targets you've had, oldest first, with the day each one began. */
export function targetHistory(db: Db): (Targets & { from: Day })[] {
  return db.getAllSync<Targets & { from: Day }>(
    `SELECT valid_from AS "from", ${(Object.keys(codes) as (keyof Targets)[])
      .map((name) => `max(CASE WHEN nutrient_id = ${codes[name]} THEN min_amount END) AS ${name}`)
      .join(', ')}
     FROM nutrient_target WHERE day_type = 'any' AND deleted_at IS NULL AND nutrient_id IN (203, 204, 205, 208)
     GROUP BY valid_from ORDER BY valid_from`,
  );
}

/**
 * Sets the targets from a day on, or with null stops using them from that day. `source` tells the
 * ones the app worked out from the ones you chose.
 */
export function setTargets(db: Db, day: Day, targets: Targets | null, source: 'auto' | 'user' = 'user') {
  db.runSync(
    `UPDATE nutrient_target SET deleted_at = ?
     WHERE valid_from >= ? AND day_type = 'any' AND deleted_at IS NULL AND nutrient_id IN (203, 204, 205, 208)`,
    now(),
    day,
  );
  for (const name of Object.keys(codes) as (keyof Targets)[]) {
    db.runSync(
      'INSERT INTO nutrient_target (id, nutrient_id, min_amount, valid_from, source) VALUES (?, ?, ?, ?, ?)',
      newId(db),
      codes[name],
      targets?.[name] ?? 0, // zero means none
      day,
      source,
    );
  }
}

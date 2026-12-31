import type { Day } from '../lib/dates.ts';
import type { ReadMeasurement } from '../lib/read-measurements.ts';
import { saveWeighIn } from './body.ts';
import { saveMeasurement } from './measurements.ts';
import type { Db } from './types.ts';

/** The ones that aren't here yet. What someone measured themselves in this app always stays. */
export function newMeasurements(db: Db, found: ReadMeasurement[]): ReadMeasurement[] {
  const known = new Set(
    db
      .getAllSync<{ day: Day; kind: string }>(
        `SELECT log_date AS day, kind FROM measurement WHERE deleted_at IS NULL
         UNION SELECT log_date, 'weight' FROM body_entry WHERE kind = 'weight' AND deleted_at IS NULL`,
      )
      .map(({ day, kind }) => `${day} ${kind}`),
  );
  return found.filter(({ day, kind }) => {
    const key = `${day} ${kind}`;
    if (known.has(key)) return false;
    known.add(key); // twice on one day in the file as well
    return true;
  });
}

/** Adds the ones that aren't here yet, and says how many that were. */
export function importMeasurements(db: Db, found: ReadMeasurement[]): number {
  const fresh = newMeasurements(db, found);
  for (const one of fresh) {
    if (one.kind === 'weight') saveWeighIn(db, one.day, one.value, one.unit);
    else saveMeasurement(db, one.kind, one.day, { value: one.value, second: one.second ?? null, unit: one.unit });
  }
  return fresh.length;
}

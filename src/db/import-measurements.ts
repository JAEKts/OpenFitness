import type { Day } from '../lib/dates.ts';
import type { ReadMeasurement } from '../lib/read-measurements.ts';
import { saveWeighIn } from './body.ts';
import { addMeasure, ownMeasures, saveMeasurement } from './measurements.ts';
import type { Db } from './types.ts';

/** The ones that aren't here yet. What someone measured themselves in this app always stays. */
export function newMeasurements(db: Db, found: ReadMeasurement[]): ReadMeasurement[] {
  const known = new Set(
    db
      .getAllSync<{ day: Day; kind: string }>(
        `SELECT m.log_date AS day, coalesce('own ' || k.name, m.kind) AS kind
         FROM measurement m LEFT JOIN measure_kind k ON k.id = m.kind WHERE m.deleted_at IS NULL
         UNION SELECT log_date, 'weight' FROM body_entry WHERE kind = 'weight' AND deleted_at IS NULL`,
      )
      .map(({ day, kind }) => `${day} ${kind}`),
  );
  return found.filter((one) => {
    const key = `${one.day} ${one.kind === 'own' ? `own ${one.name}` : one.kind}`;
    if (known.has(key)) return false;
    known.add(key); // twice on one day in the file as well
    return true;
  });
}

/** Adds the ones that aren't here yet, and says how many that were. */
export function importMeasurements(db: Db, found: ReadMeasurement[]): number {
  const fresh = newMeasurements(db, found);
  /** The id of a kind of someone's own, which is new if there's none with this name. */
  const kindOf = (name: string, unit: string) =>
    ownMeasures(db).find((own) => own.name.toLowerCase() === name.toLowerCase())?.id ?? addMeasure(db, name, unit);
  for (const one of fresh) {
    if (one.kind === 'weight') saveWeighIn(db, one.day, one.value, one.unit);
    else if (one.kind === 'own') {
      saveMeasurement(db, one.day, {
        kind: kindOf(one.name, one.unit),
        value: one.value,
        second: null,
        unit: one.unit,
      });
    } else saveMeasurement(db, one.day, { ...one, second: one.second ?? null });
  }
  return fresh.length;
}

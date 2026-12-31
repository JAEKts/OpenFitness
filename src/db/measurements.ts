import type { Day } from '../lib/dates.ts';
import { allMeasures, type MeasureKind, measures, type Taken } from '../lib/measures.ts';
import { newId, now, type Db } from './types.ts';

export type Measurement = Taken & { id: string; day: Day; kind: MeasureKind; at: string };

const columns = `SELECT id, log_date AS day, kind, value, second, unit, measured_at AS at
                 FROM measurement WHERE deleted_at IS NULL`;

/** Every measurement of one kind, the oldest first. */
export const getMeasurements = (db: Db, kind: MeasureKind): Measurement[] =>
  db.getAllSync<Measurement>(`${columns} AND kind = ? ORDER BY log_date, measured_at, rowid`, kind);

/** Every measurement in a period, the oldest first. */
export const measurementsIn = (db: Db, from: Day, to: Day): Measurement[] =>
  db.getAllSync<Measurement>(`${columns} AND log_date BETWEEN ? AND ? ORDER BY log_date, measured_at, rowid`, from, to);

/** The latest of every kind there is, in the order they're listed. */
export function latestMeasurements(db: Db): Measurement[] {
  const latest = db.getAllSync<Measurement>(
    `SELECT id, day, kind, value, second, unit, at FROM (
       SELECT id, log_date AS day, kind, value, second, unit, measured_at AS at,
              row_number() OVER (PARTITION BY kind ORDER BY log_date DESC, measured_at DESC, rowid DESC) AS place
       FROM measurement WHERE deleted_at IS NULL)
     WHERE place = 1`,
  );
  return allMeasures.flatMap((kind) => latest.find((one) => one.kind === kind) ?? []);
}

/**
 * Saves a measurement and gives back its id. A tape goes around you once a day, so another one replaces that day's.
 * Blood pressure and heart rate are often taken a few times, and each of those counts.
 */
export function saveMeasurement(db: Db, kind: MeasureKind, day: Day, { value, second, unit }: Taken): string {
  const { sort } = measures[kind];
  const same =
    sort === 'pressure' || sort === 'beats'
      ? null
      : db.getFirstSync<{ id: string }>(
          'SELECT id FROM measurement WHERE kind = ? AND log_date = ? AND deleted_at IS NULL',
          kind,
          day,
        );
  if (same) {
    changeMeasurement(db, same.id, { value, second, unit });
    return same.id;
  }
  const id = newId(db);
  db.runSync(
    'INSERT INTO measurement (id, log_date, kind, value, second, unit, measured_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id,
    day,
    kind,
    value,
    second,
    unit,
    now(),
  );
  return id;
}

export function changeMeasurement(db: Db, id: string, { value, second, unit }: Taken) {
  db.runSync('UPDATE measurement SET value = ?, second = ?, unit = ? WHERE id = ?', value, second, unit, id);
}

export function removeMeasurement(db: Db, id: string) {
  db.runSync('UPDATE measurement SET deleted_at = ? WHERE id = ?', now(), id);
}

export function restoreMeasurement(db: Db, id: string) {
  db.runSync('UPDATE measurement SET deleted_at = NULL WHERE id = ?', id);
}

import type { Day } from '../lib/dates.ts';
import { allMeasures, isBuiltIn, measures, type OwnMeasure, type Taken } from '../lib/measures.ts';
import { changeSettings, getSettings } from './settings.ts';
import { newId, now, type Db } from './types.ts';

export type Measurement = Taken & { id: string; day: Day; at: string; name: string };
type Row = Omit<Measurement, 'name'> & { ownName: string | null };

const columns = `SELECT m.id, m.log_date AS day, m.kind, m.value, m.second, m.unit, m.measured_at AS at, k.name AS ownName
                 FROM measurement m LEFT JOIN measure_kind k ON k.id = m.kind WHERE m.deleted_at IS NULL`;
const withName = ({ ownName, ...row }: Row): Measurement => ({
  ...row,
  name: isBuiltIn(row.kind) ? measures[row.kind].name : (ownName ?? ''),
});

/** Every measurement of one kind, the oldest first. */
export const getMeasurements = (db: Db, kind: string): Measurement[] =>
  db.getAllSync<Row>(`${columns} AND m.kind = ? ORDER BY m.log_date, m.measured_at, m.rowid`, kind).map(withName);

/** Every measurement in a period, the oldest first. */
export const measurementsIn = (db: Db, from: Day, to: Day): Measurement[] =>
  db
    .getAllSync<Row>(`${columns} AND m.log_date BETWEEN ? AND ? ORDER BY m.log_date, m.measured_at, m.rowid`, from, to)
    .map(withName);

/** The latest of every kind there is, in the order they're listed. */
export function latestMeasurements(db: Db): Measurement[] {
  const latest = db
    .getAllSync<Row>(
      `SELECT * FROM (
         SELECT c.*, row_number() OVER (PARTITION BY kind ORDER BY day DESC, at DESC, place DESC) AS place_in
         FROM (${columns.replace(' FROM measurement', ', m.rowid AS place FROM measurement')}) c)
       WHERE place_in = 1`,
    )
    .map(withName);
  const kinds = [...allMeasures, ...ownMeasures(db).map(({ id }) => id)];
  return kinds.flatMap((kind) => latest.find((one) => one.kind === kind) ?? []);
}

/**
 * Saves a measurement and gives back its id. A tape goes around you once a day, so another one replaces that day's.
 * Blood pressure and heart rate are often taken a few times, and so can be what someone added, so each of those counts.
 */
export function saveMeasurement(db: Db, day: Day, taken: Taken): string {
  const { kind, value, second, unit } = taken;
  const isDaily = isBuiltIn(kind) && ['length', 'percent'].includes(measures[kind].sort);
  const same = isDaily
    ? db.getFirstSync<{ id: string }>(
        'SELECT id FROM measurement WHERE kind = ? AND log_date = ? AND deleted_at IS NULL',
        kind,
        day,
      )
    : null;
  if (same) {
    changeMeasurement(db, same.id, taken);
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

export function changeMeasurement(db: Db, id: string, { value, second, unit }: Omit<Taken, 'kind'>) {
  db.runSync('UPDATE measurement SET value = ?, second = ?, unit = ? WHERE id = ?', value, second, unit, id);
}

export function removeMeasurement(db: Db, id: string) {
  db.runSync('UPDATE measurement SET deleted_at = ? WHERE id = ?', now(), id);
}

export function restoreMeasurement(db: Db, id: string) {
  db.runSync('UPDATE measurement SET deleted_at = NULL WHERE id = ?', id);
}

/** What someone added to measure, besides what's in the app. */
export const ownMeasures = (db: Db): OwnMeasure[] =>
  db.getAllSync<OwnMeasure>(
    'SELECT id, name, unit FROM measure_kind WHERE deleted_at IS NULL ORDER BY position, created_at, rowid',
  );

/** Adds a kind, which then shows on the page with the others. */
export function addMeasure(db: Db, name: string, unit: string): string {
  const id = newId(db);
  db.runSync(
    `INSERT INTO measure_kind (id, name, unit, position)
     VALUES (?, ?, ?, (SELECT coalesce(max(position), 0) + 1 FROM measure_kind))`,
    id,
    name,
    unit,
  );
  const { measures: chosen } = getSettings(db);
  changeSettings(db, { measures: [chosen ?? 'body_fat,waist', id].filter(Boolean).join() });
  return id;
}

/** What it was before stays the same number: someone who corrects "hour" to "hours" doesn't mean other amounts. */
export function changeMeasure(db: Db, id: string, name: string, unit: string) {
  db.runSync('UPDATE measure_kind SET name = ?, unit = ? WHERE id = ?', name, unit, id);
  db.runSync('UPDATE measurement SET unit = ? WHERE kind = ?', unit, id);
}

/** Takes a kind off the list, with everything that was measured of it. Gives back what puts it all back. */
export function removeMeasure(db: Db, id: string): () => void {
  const at = now();
  db.runSync('UPDATE measure_kind SET deleted_at = ? WHERE id = ?', at, id);
  db.runSync('UPDATE measurement SET deleted_at = ? WHERE kind = ? AND deleted_at IS NULL', at, id);
  return () => {
    db.runSync('UPDATE measure_kind SET deleted_at = NULL WHERE id = ?', id);
    db.runSync('UPDATE measurement SET deleted_at = NULL WHERE kind = ? AND deleted_at = ?', id, at);
  };
}

import type { Day } from '../lib/dates.ts';
import type { Db } from './types.ts';

/** A few words of your own about a day. */
export const getNote = (db: Db, day: Day): string | null =>
  db.getFirstSync<{ note: string | null }>(
    'SELECT notes AS note FROM day WHERE log_date = ? AND deleted_at IS NULL',
    day,
  )?.note ?? null;

/** Null takes it away. */
export function saveNote(db: Db, day: Day, note: string | null) {
  db.runSync(
    `INSERT INTO day (log_date, notes) VALUES (?, ?)
     ON CONFLICT (log_date) DO UPDATE SET notes = excluded.notes, deleted_at = NULL`,
    day,
    note,
  );
}

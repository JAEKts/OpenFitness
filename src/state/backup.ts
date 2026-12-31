import { backupDatabaseAsync, deserializeDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { countPhotos, packPhotos, unpackPhotos } from '@/db/photos';
import { migrations } from '@/db/schema';
import type { Db } from '@/db/types';
import type { Day } from '@/lib/dates';
import { settings } from '@/state/settings';

type Own = { db: SQLiteDatabase; photos: SQLiteDatabase };

/** Everything you've logged, as one SQLite file that any computer can open. */
export async function makeCopy({ db, photos }: Own): Promise<Uint8Array> {
  const bytes = await db.serializeAsync();
  // These two say whether changes sit in a second file next to this one. In a copy they never do.
  bytes[18] = 1;
  bytes[19] = 1;
  if (!settings().copyPhotos || countPhotos(photos) === 0) return bytes;
  const copy = await deserializeDatabaseAsync(bytes);
  try {
    packPhotos(photos, copy);
    return await copy.serializeAsync();
  } finally {
    await copy.closeAsync();
  }
}

export type Contents = { workouts: number; foods: number; weighIns: number; lastDay: Day | null };

export function getContents(db: Db): Contents {
  return db.getFirstSync<Contents>(
    `SELECT (SELECT count(*) FROM workout WHERE deleted_at IS NULL) AS workouts,
            (SELECT count(*) FROM diary_entry WHERE deleted_at IS NULL) AS foods,
            (SELECT count(*) FROM body_entry WHERE deleted_at IS NULL) AS weighIns,
            (SELECT max(log_date) FROM v_day) AS lastDay`,
  )!;
}

/** Opens a copy to look inside. Throws when the file is something else, or damaged. */
export async function openCopy(bytes: Uint8Array): Promise<SQLiteDatabase> {
  const heading = String.fromCharCode(...bytes.slice(0, 15));
  if (heading !== 'SQLite format 3') throw new Error('This file isn’t a copy made by OpenFitness.');
  const copy = await deserializeDatabaseAsync(bytes);
  const tables = copy.getFirstSync<{ n: number }>(
    "SELECT count(*) AS n FROM sqlite_schema WHERE name IN ('workout_set', 'diary_entry', 'template', 'v_day')",
  )!.n;
  const { user_version: version } = copy.getFirstSync<{ user_version: number }>('PRAGMA user_version')!;
  if (tables < 4 || version < 1) throw new Error('This file isn’t a copy made by OpenFitness.');
  if (version > migrations.length) {
    throw new Error('This copy was made by a newer version of the app. Update the app, then try again.');
  }
  const { quick_check: health } = copy.getFirstSync<{ quick_check: string }>('PRAGMA quick_check(1)')!;
  if (health !== 'ok') throw new Error('This copy is damaged, so nothing was changed.');
  return copy;
}

/** Replaces everything on the phone with what's in the copy. Photos only make way for other photos. */
export async function putBack({ db, photos }: Own, copy: SQLiteDatabase) {
  unpackPhotos(copy, photos);
  await backupDatabaseAsync({ sourceDatabase: copy, destDatabase: db });
}

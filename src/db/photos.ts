import type { Day } from '../lib/dates.ts';
import { allPoses, type Pose } from '../lib/poses.ts';
import { type Db, newId, now } from './types.ts';

export type Photo = { id: string; day: Day; pose: Pose };
/** Both are JPEGs: one to look at, and a small one for the lists. */
export type Picture = { image: Uint8Array; small: Uint8Array };

/**
 * The photos are in a database of their own. A phone's own backup has room for 25 MB of each app, and with the
 * photos in it, it would leave out everything else as well. A copy that the app makes has all of it: see backup.ts.
 */
const versions = [
  `CREATE TABLE photo (
     id         TEXT PRIMARY KEY,
     log_date   TEXT NOT NULL CHECK (log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
     pose       TEXT NOT NULL CHECK (pose IN ('front','side','back')),
     image      BLOB NOT NULL,           -- both are JPEGs
     small      BLOB NOT NULL,
     created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
     updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
   ) STRICT;
   CREATE INDEX photo_date ON photo(log_date);`,
];

/** Makes the table when there's none yet. A deleted photo gets written over, so nothing of it stays in the file. */
export function setUpPhotos(photos: Db) {
  photos.execSync('PRAGMA secure_delete = ON');
  const { user_version: done } = photos.getFirstSync<{ user_version: number }>('PRAGMA user_version')!;
  if (done > versions.length) throw new Error('These photos were saved by a newer version of the app.');
  for (let version = done; version < versions.length; version++) {
    photos.withTransactionSync(() => {
      photos.execSync(versions[version]!);
      photos.execSync(`PRAGMA user_version = ${version + 1}`);
    });
  }
}

const hasPhotos = (copy: Db) => copy.getFirstSync("SELECT 1 FROM sqlite_schema WHERE name = 'photo'") !== null;
/** How many photos there are, also in a copy from before there were any. */
export const countPhotos = (db: Db): number =>
  hasPhotos(db) ? db.getFirstSync<{ n: number }>('SELECT count(*) AS n FROM photo')!.n : 0;

const all = 'id, log_date, pose, image, small, created_at, updated_at';
/** One at a time, since they're too big to have all of them in memory. */
function move(from: Db, to: Db) {
  for (const { id } of from.getAllSync<{ id: string }>('SELECT id FROM photo')) {
    const photo = from.getFirstSync<Record<string, string | Uint8Array>>(`SELECT ${all} FROM photo WHERE id = ?`, id)!;
    to.runSync(`INSERT INTO photo (${all}) VALUES (?, ?, ?, ?, ?, ?, ?)`, ...Object.values(photo));
  }
}

/** Puts the photos in a copy of the other database. */
export function packPhotos(photos: Db, copy: Db) {
  copy.execSync(versions[0]!);
  move(photos, copy);
}

/** Takes them out of a copy again, in place of the ones on the phone. Without any in the copy, those stay. */
export function unpackPhotos(copy: Db, photos: Db) {
  if (countPhotos(copy) > 0) {
    photos.withTransactionSync(() => {
      photos.runSync('DELETE FROM photo');
      move(copy, photos);
    });
  }
  if (hasPhotos(copy)) copy.execSync('DROP TABLE photo; VACUUM;');
}

const columns = 'SELECT id, log_date AS day, pose FROM photo';
const inOrder = `ORDER BY log_date DESC, instr('front,side,back', pose), created_at`;

/** Every photo, without the pictures themselves: the latest day first, and each day from front to back. */
export const getPhotos = (db: Db): Photo[] => db.getAllSync<Photo>(`${columns} ${inOrder}`);

export const getPhoto = (db: Db, id: string): Photo | null => db.getFirstSync<Photo>(`${columns} WHERE id = ?`, id);

export const getPicture = (db: Db, id: string, size: keyof Picture): Uint8Array | null =>
  db.getFirstSync<{ picture: Uint8Array }>(`SELECT ${size} AS picture FROM photo WHERE id = ?`, id)?.picture ?? null;

export function addPhoto(db: Db, { day, pose }: Omit<Photo, 'id'>, { image, small }: Picture): string {
  const id = newId(db);
  db.runSync(
    'INSERT INTO photo (id, log_date, pose, image, small) VALUES (?, ?, ?, ?, ?)',
    id,
    day,
    pose,
    image,
    small,
  );
  return id;
}

export function changePhoto(db: Db, { id, day, pose }: Photo) {
  db.runSync('UPDATE photo SET log_date = ?, pose = ?, updated_at = ? WHERE id = ?', day, pose, now(), id);
}

/** Deletes a photo for good. */
export const deletePhoto = (db: Db, id: string) => db.runSync('DELETE FROM photo WHERE id = ?', id);

/** The one to take next: from the last day with photos, the first pose that today doesn't have yet. */
export function nextPose(photos: Photo[], today: Day): Pose {
  const done = photos.flatMap(({ day, pose }) => (day === today ? pose : []));
  const last = photos.find(({ day }) => day < today)?.day;
  const usual = photos.flatMap(({ day, pose }) => (day === last ? pose : []));
  return (usual.length > 0 ? usual : allPoses).find((pose) => !done.includes(pose)) ?? 'front';
}

/** The poses with photos from two days or more, and those photos, the oldest first and one for each day. */
export function comparable(photos: Photo[]): Map<Pose, Photo[]> {
  const found = new Map<Pose, Photo[]>();
  for (const pose of allPoses) {
    // Of two on one day, the later one.
    const perDay = new Map(photos.flatMap((photo) => (photo.pose === pose ? [[photo.day, photo] as const] : [])));
    const own = [...perDay.values()].reverse();
    if (own.length > 1) found.set(pose, own);
  }
  return found;
}

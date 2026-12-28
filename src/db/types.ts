import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * The few database calls the app uses. On the phone this is Expo's database. In the tests it's
 * Node's own, so the very same queries run in both places.
 *
 * They're the synchronous calls on purpose. Every query here takes a few milliseconds at most, and
 * without waiting there are no half-loaded screens and no two writes can get tangled together.
 */
export type Db = Pick<
  SQLiteDatabase,
  'execSync' | 'getAllSync' | 'getFirstSync' | 'runSync' | 'withTransactionSync'
>;

/** A random UUID (version 4). SQLite makes it, so no extra package is needed. */
export function newId(db: Db): string {
  const hex = db.getFirstSync<{ hex: string }>('SELECT lower(hex(randomblob(16))) AS hex')!.hex;
  const variant = '89ab'.charAt(parseInt(hex.charAt(16), 16) & 3);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    '4' + hex.slice(13, 16),
    variant + hex.slice(17, 20),
    hex.slice(20),
  ].join('-');
}

export const now = () => new Date().toISOString();

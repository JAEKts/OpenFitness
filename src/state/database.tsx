import { Asset } from 'expo-asset';
import { getLocales } from 'expo-localization';
import { useIsFocused } from 'expo-router';
import { importDatabaseFromAssetAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Platform, ScrollView, StyleSheet, Text } from 'react-native';

import { endSetup, needsSetup } from '@/db/profile';
import { setUpPhotos } from '@/db/photos';
import { changeSettings, getSettings } from '@/db/settings';
import { setUp, startEmpty } from '@/db/setup';
import type { Db } from '@/db/types';
import { listFolder, photoFolder, removeLeftovers } from '@/lib/files';
import { clearAll } from '@/lib/health-link';
import { unitForRegion } from '@/lib/units';
import { makeCopy, putBack } from '@/state/backup';
import { refreshSettings } from '@/state/settings';

/** `db` is everything the user logs. `ref` is the built-in list of foods and exercises. `photos` only has those. */
export type Databases = { db: SQLiteDatabase; ref: Db; photos: SQLiteDatabase };

/** Opens one of the built-in lists, unpacking it again whenever the app brings a new one. */
async function openList(name: string, asset: number): Promise<SQLiteDatabase> {
  const { hash } = Asset.fromModule(asset);
  const current = await openDatabaseAsync(name, undefined, listFolder);
  if (unpackedFrom(current) === hash) return current;

  await current.closeAsync();
  await importDatabaseFromAssetAsync(name, { assetId: asset, forceOverwrite: true }, listFolder);
  const fresh = await openDatabaseAsync(name, undefined, listFolder);
  fresh.execSync('CREATE TABLE app_copy (hash TEXT)');
  fresh.runSync('INSERT INTO app_copy (hash) VALUES (?)', hash);
  removeLeftovers();
  return fresh;
}

function unpackedFrom(list: SQLiteDatabase): string | null | undefined {
  try {
    return list.getFirstSync<{ hash: string | null }>('SELECT hash FROM app_copy')?.hash;
  } catch {
    return undefined; // nothing there yet
  }
}

/** The list of packaged food. It's big, so it's only opened once someone scans or searches. */
let products: Promise<SQLiteDatabase> | null = null;
export function openProducts(): Promise<SQLiteDatabase> {
  products ??= openList('products.db', require('../../assets/products.db')).catch((error) => {
    products = null; // so the next scan tries again
    throw error;
  });
  return products;
}

/**
 * Browser preview only. SQLite there needs two response headers, and Expo's development server leaves
 * them off the home page, though not off any other. So come in through a page that doesn't exist, and
 * +not-found.tsx brings you straight back.
 */
function needsAnotherWayIn(): boolean {
  if (Platform.OS !== 'web' || globalThis.crossOriginIsolated || location.pathname !== '/') return false;
  location.replace('/start');
  return true;
}

async function openAll(): Promise<Databases> {
  if (needsAnotherWayIn()) return new Promise(() => {}); // the page is already reloading

  const ref = await openList('reference.db', require('../../assets/reference.db'));
  const db = await openDatabaseAsync('user.db'); // not named after the app, so renaming the app can't lose it
  const photos = await openDatabaseAsync('photos.db', undefined, photoFolder);
  const data = { db, ref, photos };
  prepare(data);
  return data;
}

function prepare({ db, ref, photos }: Databases) {
  setUpPhotos(photos);
  db.execSync('PRAGMA journal_mode = WAL');
  const locale = getLocales()[0];
  setUp(db, ref, unitForRegion(locale?.measurementSystem, locale?.regionCode));
  refreshSettings(getSettings(db)); // before the first page shows, so it has the right colours at once
}

const DatabaseContext = createContext<Databases | null>(null);

export function DatabaseProvider({ children, onReady }: { children: ReactNode; onReady: () => void }) {
  const [data, setData] = useState<Databases | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    openAll()
      .then(setData, (error: Error) => setProblem(error.message))
      .finally(onReady);
  }, [onReady]);

  if (problem !== null) {
    return (
      <ScrollView contentContainerStyle={styles.problem}>
        <Text style={styles.title}>The app couldn’t open its database</Text>
        <Text selectable>{problem}</Text>
      </ScrollView>
    );
  }
  return data && <DatabaseContext.Provider value={data}>{children}</DatabaseContext.Provider>;
}

export function useDatabases(): Databases {
  const data = useContext(DatabaseContext);
  if (!data) throw new Error('This screen needs to be inside DatabaseProvider');
  return data;
}

let changes = 0;
const watchers = new Set<() => void>();

function watch(watcher: () => void) {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
}

/** A number that goes up whenever something is saved. */
export const useChange = (): number => useSyncExternalStore(watch, () => changes);

/** Reads from the database, and reads again after anything is saved or `inputs` change. */
export function useQuery<T>(read: (data: Databases) => T, inputs: readonly unknown[]): T {
  const data = useDatabases();
  const change = useChange();
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo
  return useMemo(() => read(data), [data, change, ...inputs]);
}

/**
 * The same, for long lists that sit under another screen: they catch up when you come back to them,
 * and not on every number you type on top.
 */
export function useListQuery<T>(read: (data: Databases) => T, inputs: readonly unknown[]): T {
  const data = useDatabases();
  const change = useChange();
  const focused = useIsFocused();
  const [seen, setSeen] = useState(change);
  if (focused && seen !== change) setSeen(change);
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo
  return useMemo(() => read(data), [data, seen, ...inputs]);
}

/** Saves something, all of it or none of it, and refreshes every screen that shows it. */
export function useSave() {
  const data = useDatabases();
  return function save<T>(change: (data: Databases) => T): T {
    let result!: T;
    data.db.withTransactionSync(() => {
      result = change(data);
    });
    refresh(data);
    return result;
  };
}

function refresh({ db }: Databases) {
  refreshSettings(getSettings(db));
  changes++;
  watchers.forEach((watcher) => watcher());
}

/** Making a copy of everything, and going back to one. */
export function useBackup() {
  const data = useDatabases();
  return {
    make: () => makeCopy(data),
    restore: async (copy: SQLiteDatabase) => {
      await putBack(data, copy);
      prepare(data); // the copy can be from an older version of the app
      if (needsSetup(data.db)) endSetup(data.db); // whoever made it has started already
      changeSettings(data.db, { healthUpTo: null }); // Health Connect gets everything anew, if it's shared
      await clearAll();
      refresh(data);
    },
    /** Starts over, as on a new phone. */
    erase: async () => {
      const blank = await openDatabaseAsync(':memory:', { useNewConnection: true });
      startEmpty(blank);
      await putBack(data, blank).finally(() => blank.closeAsync());
      await clearAll();
      prepare(data);
      refresh(data);
      // What was there would otherwise stay in the file until something is written over it.
      data.db.execSync('VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
      data.photos.execSync('DELETE FROM photo; VACUUM;');
    },
  };
}

const styles = StyleSheet.create({
  problem: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 8, backgroundColor: '#F4F5F3' },
  title: { fontSize: 20, fontWeight: '700' },
});

import { Asset } from 'expo-asset';
import { getLocales } from 'expo-localization';
import { importDatabaseFromAssetAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { Platform, ScrollView, StyleSheet, Text } from 'react-native';

import { setUp } from '@/db/setup';
import type { Db } from '@/db/types';
import { unitForRegion } from '@/lib/units';

/** `db` is everything the user logs. `ref` is the built-in list of foods and exercises. */
export type Databases = { db: Db; ref: Db };

const list: number = require('../../assets/reference.db');

/** Opens the built-in list, copying it out of the app again whenever the app brings a new one. */
async function openReference(): Promise<SQLiteDatabase> {
  const name = 'reference.db';
  const { hash } = Asset.fromModule(list);
  const current = await openDatabaseAsync(name);
  if (copiedFrom(current) === hash) return current;

  await current.closeAsync();
  await importDatabaseFromAssetAsync(name, { assetId: list, forceOverwrite: true });
  const fresh = await openDatabaseAsync(name);
  fresh.execSync('CREATE TABLE app_copy (hash TEXT)');
  fresh.runSync('INSERT INTO app_copy (hash) VALUES (?)', hash);
  return fresh;
}

function copiedFrom(ref: SQLiteDatabase): string | null | undefined {
  try {
    return ref.getFirstSync<{ hash: string | null }>('SELECT hash FROM app_copy')?.hash;
  } catch {
    return undefined; // no copy yet
  }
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

  const ref = await openReference();
  const db = await openDatabaseAsync('user.db'); // not named after the app, so renaming the app can't lose it
  db.execSync('PRAGMA journal_mode = WAL');
  const locale = getLocales()[0];
  setUp(db, ref, unitForRegion(locale?.measurementSystem, locale?.regionCode));
  return { db, ref };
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

function useDatabases(): Databases {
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

/** Reads from the database, and reads again after anything is saved or `inputs` change. */
export function useQuery<T>(read: (data: Databases) => T, inputs: readonly unknown[]): T {
  const data = useDatabases();
  const change = useSyncExternalStore(watch, () => changes);
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo
  return useMemo(() => read(data), [data, change, ...inputs]);
}

/** Saves something, all of it or none of it, and refreshes every screen that shows it. */
export function useSave() {
  const data = useDatabases();
  return function save<T>(change: (data: Databases) => T): T {
    let result!: T;
    data.db.withTransactionSync(() => {
      result = change(data);
    });
    changes++;
    watchers.forEach((watcher) => watcher());
    return result;
  };
}

const styles = StyleSheet.create({
  problem: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 8, backgroundColor: '#F4F5F3' },
  title: { fontSize: 20, fontWeight: '700' },
});

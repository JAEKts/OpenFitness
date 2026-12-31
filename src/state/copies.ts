import type { SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { changeSettings } from '@/db/settings';
import { today } from '@/lib/dates';
import { saveAndTidy } from '@/lib/files';
import { isCopyDue } from '@/lib/settings';
import { makeCopy } from '@/state/backup';
import { useDatabases, useSave } from '@/state/database';
import { settings } from '@/state/settings';
import { say } from '@/state/toast';

/** How many of its own copies the app keeps. The ones you save yourself have another name, and stay. */
export const kept = 5;
const isOwn = /^openfitness-auto-\d{4}-\d\d-\d\d.*\.db$/;

/** What went wrong with the last one, or null. */
let problem: string | null = null;
const watchers = new Set<() => void>();
function setProblem(next: string | null) {
  problem = next;
  watchers.forEach((watcher) => watcher());
}
export const useCopyProblem = (): string | null =>
  useSyncExternalStore(
    (watcher) => {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
    () => problem,
  );

let isSaving = false;
/** Saves a copy in the folder you picked. */
export async function saveOwnCopy(db: SQLiteDatabase, save: ReturnType<typeof useSave>) {
  const { copyFolder } = settings();
  if (isSaving || copyFolder === null) return;
  isSaving = true;
  try {
    const data = await makeCopy(db);
    saveAndTidy(copyFolder, `openfitness-auto-${today()}.db`, 'application/octet-stream', data, isOwn, kept);
    save(({ db }) => changeSettings(db, { lastCopy: today() }));
    setProblem(null);
  } catch (error) {
    if (problem === null) say('Your copy couldn’t be saved. See Settings, Your data.');
    setProblem((error as Error).message);
  } finally {
    isSaving = false;
  }
}

/** Saves a copy when it's time for one: a moment after the app opens, or when you come back to it. */
export function AutoCopies() {
  const { db } = useDatabases();
  const save = useSave();
  useEffect(() => {
    const check = () => {
      if (isCopyDue(settings(), today())) saveOwnCopy(db, save);
    };
    const timer = setTimeout(check, 3000);
    const listener = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- "save" is another one each time, and does the same
  }, [db]);
  return null;
}

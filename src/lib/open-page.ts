import { type Href, router } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { AppState, Keyboard, Platform } from 'react-native';

import { keepSpot } from '@/lib/screen-reader';

let sheets = 0;
let waiting: (() => void)[] = [];
const watchers = new Set<() => void>();

function watch(watcher: () => void) {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
}
function count(change: number) {
  sheets += change;
  watchers.forEach((watcher) => watcher());
}
/** Whether there's a sheet over the page. */
export const useHasSheet = () => useSyncExternalStore(watch, () => sheets > 0);

/** Whether the keyboard would open for the app's own window. On Android, a sheet is another window. */
let isInFront = true;
if (Platform.OS === 'android') {
  AppState.addEventListener('blur', () => {
    isInFront = false;
  });
  AppState.addEventListener('focus', () => {
    isInFront = true;
    goOn();
  });
}

const isFree = () => sheets === 0 && isInFront;

function goOn() {
  if (!isFree()) return;
  const next = waiting;
  waiting = [];
  for (const run of next) run();
}

/** Every sheet that's on the screen says so here, and calls what this gives back once it's completely gone. */
export function sheetOpened(): () => void {
  count(1);
  return () => {
    count(-1);
    setTimeout(goOn, 50); // when Android takes longer to close its window, it says so itself
  };
}

/** Runs something once no sheet is on the screen anymore, and after two seconds in any case. */
export function afterSheets(run: () => void) {
  if (isFree()) return run();
  waiting.push(run);
  setTimeout(() => {
    if (!waiting.includes(run)) return;
    waiting = waiting.filter((other) => other !== run);
    isInFront = true; // Android must have missed saying so, and the next one shouldn't wait for it as well
    run();
  }, 2000);
}

/**
 * Opens a page. An iPhone remembers that you were typing on the page before, and opens the keyboard again
 * when you go back to it. So this puts it away first.
 */
export function openPage(page: Href) {
  keepSpot();
  Keyboard.dismiss();
  // Behind a sheet, Android wouldn't open the keyboard for a page that needs it, so the sheet goes away first.
  afterSheets(() => router.push(page));
}

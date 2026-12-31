import { useSyncExternalStore } from 'react';

import { defaults, type Settings } from '@/lib/settings';
import { phonesFirstWeekday } from '@/lib/weekdays';

/** The settings as they are now. The database has them too, but not everything that needs them can reach it. */
let current = defaults;
const watchers = new Set<() => void>();

function watch(watcher: () => void) {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
}

export const settings = () => current;
export const useSettings = (): Settings => useSyncExternalStore(watch, settings);
/** The day a week starts on, 0 for Sunday. */
export const useFirstWeekday = (): number => useSettings().weekStart ?? phonesFirstWeekday;

/** Only database.tsx calls this, after anything was saved. To change a setting, save it with `changeSettings`. */
export function refreshSettings(next: Settings) {
  if (JSON.stringify(next) === JSON.stringify(current)) return;
  current = next;
  watchers.forEach((watcher) => watcher());
}

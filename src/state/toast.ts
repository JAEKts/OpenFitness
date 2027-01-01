import { useSyncExternalStore } from 'react';

import type { Picture } from '@/lib/art';

/** Every line has a number of its own, also when it says the same as the one before. */
export type Toast = { id: number; text: string; undo?: () => void; art?: Picture };

let toast: Toast | null = null;
let count = 0;
const watchers = new Set<() => void>();

function watch(watcher: () => void) {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
}

function change(next: Toast | null) {
  toast = next;
  watchers.forEach((watcher) => watcher());
}

/** Says in a line what just happened, on whichever page is open. With `undo`, there's a way to take it back. */
export const say = (text: string, undo?: () => void) => change({ id: ++count, text, undo });

/** The same with a picture in front, for what's worth a moment. */
export const cheer = (text: string, art: Picture) => change({ id: ++count, text, art });

/** Takes a line away, unless there's a newer one by now. */
export const hush = (old: Toast) => {
  if (toast === old) change(null);
};

export const useToast = () => useSyncExternalStore(watch, () => toast);

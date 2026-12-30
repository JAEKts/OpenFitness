import { useSyncExternalStore } from 'react';

export type Toast = { text: string; undo?: () => void };

let toast: Toast | null = null;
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
export const say = (text: string, undo?: () => void) => change({ text, undo });

/** Takes a line away, unless there's a newer one by now. */
export const hush = (old: Toast) => {
  if (toast === old) change(null);
};

export const useToast = () => useSyncExternalStore(watch, () => toast);

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Vibration } from 'react-native';

import { settings } from '@/state/settings';

/** Times one set at a time. It keeps going while you look at other pages, but not with the app closed. */
let watch: { setId: string; startedAt: number } | null = null;
let alarm: ReturnType<typeof setTimeout> | undefined;
const watchers = new Set<() => void>();

function change(next: typeof watch) {
  watch = next;
  clearTimeout(alarm);
  watchers.forEach((watcher) => watcher());
}

/** With a `target` in seconds, the phone vibrates when you get there. The clock goes on. */
export function startStopwatch(setId: string, target: number | null) {
  change({ setId, startedAt: Date.now() });
  if (target) alarm = setTimeout(() => settings().restBuzz && Vibration.vibrate([0, 400, 200, 400]), target * 1000);
}

/** Stops it, and gives back the seconds. */
export function stopStopwatch(): number {
  const seconds = watch ? Math.round((Date.now() - watch.startedAt) / 1000) : 0;
  change(null);
  return seconds;
}

/** The seconds so far for this set, or null when it isn't being timed. */
export function useStopwatch(setId: string): number | null {
  const current = useSyncExternalStore(
    (watcher) => {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
    () => watch,
  );
  const isMine = current?.setId === setId;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!isMine) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [isMine]);
  return isMine ? Math.max(0, Math.floor((now - current.startedAt) / 1000)) : null;
}

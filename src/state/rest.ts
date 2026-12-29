import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, PermissionsAndroid, Platform, Vibration } from 'react-native';

import type { RestPlan } from '@/lib/rest';
import { type Rest, restTimer as android } from '../../modules/rest-timer';

/** How long "Rest over" stays on the workout page. */
const lingers = 5000;

let rest: Rest | null = android?.current() ?? null;
const watchers = new Set<() => void>();

function watch(watcher: () => void) {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
}

function change(next: Rest | null) {
  rest = next;
  watchers.forEach((watcher) => watcher());
}

/** Catches up with the buttons on Android's notification. A rest that just ended stays for a moment. */
function catchUp() {
  const isOver = rest !== null && rest.endsAt <= Date.now();
  change(android?.current() ?? (isOver ? rest : null));
}
if (android) {
  android.addListener('onChange', catchUp);
  AppState.addEventListener('change', (state) => state === 'active' && catchUp());
}

/** On an iPhone and in the browser, the app has to stay open for the buzz at the end. */
let buzzer: ReturnType<typeof setTimeout> | undefined;
function buzzAtTheEnd() {
  clearTimeout(buzzer);
  if (rest) buzzer = setTimeout(() => Vibration.vibrate([0, 300, 150, 300, 150, 500]), rest.endsAt - Date.now());
}

export function startRest({ seconds, title, text }: RestPlan) {
  if (android) {
    android.start(seconds, title, text);
    change(android.current());
    askToNotify();
  } else {
    const startedAt = Date.now();
    change({ startedAt, endsAt: startedAt + seconds * 1000, title, text });
    buzzAtTheEnd();
  }
}

export function addRest(seconds: number) {
  if (android) {
    android.add(seconds);
    catchUp();
  } else if (rest) {
    change({ ...rest, endsAt: rest.endsAt + seconds * 1000 });
    buzzAtTheEnd();
  }
}

export function stopRest() {
  android?.stop();
  clearTimeout(buzzer);
  if (rest) change(null);
}

/** Android asks once whether the app may show notifications. Without them, the phone still vibrates. */
let asked = false;
async function askToNotify() {
  if (asked || Platform.OS !== 'android' || Platform.Version < 33) return;
  asked = true;
  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  if (await PermissionsAndroid.check(permission)) return;
  if ((await PermissionsAndroid.request(permission)) === 'granted') android?.add(0); // shows the one that's running
}

/** The rest that's running and its seconds left, or null. At the end it stays at 0 for a moment. */
export function useRest(): (Rest & { left: number }) | null {
  const current = useSyncExternalStore(watch, () => rest);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!current) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() > current.endsAt + lingers) change(null);
    }, 250);
    return () => clearInterval(timer);
  }, [current]);

  if (!current) return null;
  const { startedAt, endsAt } = current;
  const left = Math.ceil((endsAt - Math.max(now, startedAt)) / 1000);
  return { ...current, left: Math.max(0, left) };
}

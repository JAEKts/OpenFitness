import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, PermissionsAndroid, Platform, Vibration } from 'react-native';

import type { RestPlan } from '@/lib/rest';
import { settings } from '@/state/settings';
import { type Rest, restTimer as phone } from '../../modules/rest-timer';

/** How long "Rest over" stays on the workout page. */
const lingers = 5000;

let rest: Rest | null = phone?.current() ?? null;
const watchers = new Set<() => void>();

function watch(watcher: () => void) {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
}

function change(next: Rest | null) {
  rest = next;
  buzzAtTheEnd();
  watchers.forEach((watcher) => watcher());
}

/** Catches up with the buttons on the lock screen. A rest that just ended stays for a moment. */
function catchUp() {
  const isOver = rest !== null && rest.endsAt <= Date.now();
  change(phone?.current() ?? (isOver ? rest : null));
}
if (phone) {
  phone.addListener('onChange', catchUp);
  AppState.addEventListener('change', (state) => state === 'active' && catchUp());
}

/**
 * Android vibrates by itself. An iPhone only does with the app closed or the phone locked, and a browser
 * never, so there the app does it while it's open.
 */
let buzzer: ReturnType<typeof setTimeout> | undefined;
function buzzAtTheEnd() {
  if (Platform.OS === 'android') return;
  clearTimeout(buzzer);
  const left = (rest?.endsAt ?? 0) - Date.now();
  if (left <= 0) return;
  buzzer = setTimeout(() => {
    // Back in the app after the end, this comes late, and the phone has vibrated already.
    if (rest && Date.now() < rest.endsAt + 1000) Vibration.vibrate([0, 600, 600]); // three times, that far apart
  }, left);
}

export function startRest({ seconds, title, text }: RestPlan) {
  if (phone) {
    const { restBuzz, restSound } = settings();
    phone.start(seconds, title, text, restBuzz, restSound);
    change(phone.current());
    askToNotify();
  } else {
    const startedAt = Date.now();
    change({ startedAt, endsAt: startedAt + seconds * 1000, title, text });
  }
}

export function addRest(seconds: number) {
  if (phone) {
    phone.add(seconds);
    catchUp();
  } else if (rest) {
    change({ ...rest, endsAt: rest.endsAt + seconds * 1000 });
  }
}

export function stopRest() {
  phone?.stop();
  if (rest) change(null);
}

/** The phone asks once whether the app may show notifications. Without them, Android still vibrates. */
let asked = false;
async function askToNotify() {
  if (asked) return;
  asked = true;
  if (Platform.OS === 'ios') return phone?.askToNotify?.();
  if (Platform.OS !== 'android' || Platform.Version < 33) return;
  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  if (await PermissionsAndroid.check(permission)) return;
  if ((await PermissionsAndroid.request(permission)) === 'granted') phone?.add(0); // shows the one that's running
}

let barHeight = 0;
export function setRestBarHeight(height: number) {
  if (height === barHeight) return;
  barHeight = height;
  watchers.forEach((watcher) => watcher());
}
/** The room its bar takes at the bottom of the workout, or 0 when there's no rest. */
export const useRestBarHeight = () => useSyncExternalStore(watch, () => (rest ? barHeight : 0));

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

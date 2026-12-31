import { type Permission, PermissionsAndroid } from 'react-native';

import { healthConnect } from '../../modules/health-connect';
import type { HealthKind } from '@/db/health';
import { stepOut } from '@/state/lock';

/** Android's permissions, by what they're for. */
export const toWrite: Record<HealthKind, string> = {
  workout: 'WRITE_EXERCISE',
  food: 'WRITE_NUTRITION',
  weight: 'WRITE_WEIGHT',
  fat: 'WRITE_BODY_FAT',
  water: 'WRITE_HYDRATION',
};
export const toRead = { weight: 'READ_WEIGHT', fat: 'READ_BODY_FAT' };
const full = (name: string) => `android.permission.health.${name}` as Permission;

export const isAllowed = (name: string): Promise<boolean> => PermissionsAndroid.check(full(name));

/** Asks Android for these, and says whether all of them are allowed now. */
export async function ask(names: string[]): Promise<boolean> {
  const answers: Record<string, string> = await stepOut(() => PermissionsAndroid.requestMultiple(names.map(full)));
  return names.every((name) => answers[full(name)] === 'granted');
}

let last: Promise<unknown> = Promise.resolve();
/** One thing at a time, so that nothing goes to Health Connect twice or in the wrong order. */
export function inTurn<T>(task: () => Promise<T>): Promise<T> {
  const next = last.then(task, task);
  last = next.catch(() => {});
  return next;
}

/** Takes out what this app put in. */
export async function clear(kinds: readonly HealthKind[]) {
  for (const kind of kinds) if (await isAllowed(toWrite[kind])) await healthConnect?.clear(kind);
}

/** Takes out everything, for when what's in the app becomes something else altogether. */
export async function clearAll() {
  if (!healthConnect) return;
  // Should this fail, it can still be done in Health Connect itself.
  await inTurn(() => clear(Object.keys(toWrite) as HealthKind[])).catch(() => {});
}

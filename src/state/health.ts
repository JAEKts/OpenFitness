import { useEffect } from 'react';
import { AppState } from 'react-native';

import { healthConnect } from '../../modules/health-connect';
import { healthChanges, type HealthKind, healthRecords, takeReadings } from '@/db/health';
import { changeSettings, getSettings } from '@/db/settings';
import type { Db } from '@/db/types';
import { ask, clear, inTurn, isAllowed, toRead, toWrite } from '@/lib/health-link';
import { type Share, shares, sharesOf } from '@/lib/health-shares';
import { useChange, useDatabases, useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

/** Few enough at a time to fit in what Android takes, and for the app to stay quick. */
const atOnce = 200;
const parts = <T>(list: T[]): T[][] =>
  Array.from({ length: Math.ceil(list.length / atOnce) }, (_, i) => list.slice(i * atOnce, (i + 1) * atOnce));

/** Sends what changed since a moment, and everything there is when that's null. */
async function send(db: Db, kind: HealthKind, since: number | null, now: number, onPart?: (done: number) => void) {
  if (!healthConnect) return;
  const { save, remove } = healthChanges(db, kind, since, now);
  for (const ids of parts(remove)) await healthConnect.remove(kind, ids);
  for (const [i, ids] of parts(save).entries()) {
    await healthConnect.save(healthRecords(db, kind, ids, now));
    onPart?.(Math.min(1, ((i + 1) * atOnce) / save.length));
  }
}

const list = (chosen: Share[]) => (chosen.length > 0 ? chosen.join(',') : null);

/** The ones that Android still allows. Someone can change that in its settings at any time. */
async function stillAllowed(chosen: Share[]): Promise<Share[]> {
  const answers = await Promise.all(
    chosen.map(async (share) =>
      (await Promise.all(shares[share].kinds.map((kind) => isAllowed(toWrite[kind])))).every(Boolean),
    ),
  );
  return chosen.filter((_, i) => answers[i]);
}

/** Brings Health Connect up to date with everything that's shared. */
const update = (db: Db) =>
  inTurn(async () => {
    const { healthShares, healthUpTo } = getSettings(db);
    const now = Date.now();
    const since = healthUpTo === null ? null : Date.parse(healthUpTo);
    const allowed = await stillAllowed(sharesOf(healthShares));
    for (const share of allowed) for (const kind of shares[share].kinds) await send(db, kind, since, now);
    changeSettings(db, { healthShares: list(allowed), healthUpTo: new Date(now).toISOString() });
  });

/** A month back is all that Android lets an app see of others. */
const monthAgo = () => Date.now() - 30 * 86_400_000;

/** Fetches what other apps put in, such as this morning's weigh-in on a smart scale. */
async function take(save: ReturnType<typeof useSave>) {
  if (!healthConnect || !(await isAllowed(toRead.weight))) return;
  const weights = await healthConnect.read('weight', monthAgo());
  const fats = (await isAllowed(toRead.fat)) ? await healthConnect.read('fat', monthAgo()) : [];
  if (weights.length + fats.length === 0) return;
  save(({ db }) => takeReadings(db, 'weight', weights) + takeReadings(db, 'fat', fats));
}

/** What the page in Settings does. Each says what went wrong, or null. */
export function useHealthShares() {
  const { db } = useDatabases();
  const save = useSave();
  return {
    /** Null when it's done, "no" when someone said no, or what Android says is wrong. */
    async start(share: Share, onPart: (done: number) => void): Promise<string | null> {
      const { kinds } = shares[share];
      if (!(await ask(kinds.map((kind) => toWrite[kind])))) return 'no';
      try {
        await inTurn(async () => {
          const now = Date.now();
          for (const kind of kinds) await send(db, kind, null, now, onPart);
          const { healthShares, healthUpTo } = getSettings(db);
          const chosen = sharesOf(healthShares).filter((other) => other !== share);
          save(() =>
            changeSettings(db, {
              healthShares: list([...chosen, share]),
              healthUpTo: chosen.length > 0 ? healthUpTo : new Date(now).toISOString(),
            }),
          );
        });
        return null;
      } catch (error) {
        return (error as Error).message;
      }
    },
    /** Turning something off also takes it out again. */
    async stop(share: Share): Promise<string | null> {
      const { healthShares } = getSettings(db);
      save(() => changeSettings(db, { healthShares: list(sharesOf(healthShares).filter((other) => other !== share)) }));
      try {
        await inTurn(() => clear(shares[share].kinds));
        return null;
      } catch (error) {
        return (error as Error).message;
      }
    },
    async startTaking(): Promise<boolean> {
      if (!(await ask(Object.values(toRead)))) return false;
      save(() => changeSettings(db, { healthTakes: true }));
      return true;
    },
    stopTaking: () => save(() => changeSettings(db, { healthTakes: false })),
    /** Unticks what Android doesn't allow anymore. */
    async look() {
      const { healthShares, healthTakes } = getSettings(db);
      const chosen = sharesOf(healthShares);
      const allowed = await stillAllowed(chosen);
      const canTake = healthTakes && (await isAllowed(toRead.weight));
      if (allowed.length === chosen.length && canTake === healthTakes) return;
      save(() => changeSettings(db, { healthShares: list(allowed), healthTakes: canTake }));
    },
  };
}

/** Keeps Health Connect up to date: a few seconds after a change, and when you leave the app. */
export function HealthSync() {
  const { db } = useDatabases();
  const save = useSave();
  const change = useChange();
  const { healthShares, healthTakes } = useSettings();

  useEffect(() => {
    if (!healthConnect || healthShares === null) return;
    const go = () => update(db).catch(() => {}); // what didn't work stays for the next time
    const timer = setTimeout(go, 5000);
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'background') return;
      clearTimeout(timer);
      go();
    });
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [db, change, healthShares]);

  useEffect(() => {
    if (!healthConnect || !healthTakes) return;
    const go = () => take(save).catch(() => {});
    go();
    const listener = AppState.addEventListener('change', (state) => state === 'active' && go());
    return () => listener.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- "save" is another one each time, and does the same
  }, [healthTakes]);
  return null;
}

import { useEffect } from 'react';

import { fillRepeats, isRepeatDue } from '@/db/repeats';
import type { Day } from '@/lib/dates';
import { useQuery, useSave } from '@/state/database';

/** Logs the foods that repeat, as soon as there's a new day. */
export function useRepeats(today: Day) {
  const save = useSave();
  const isDue = useQuery(({ db }) => isRepeatDue(db, today), [today]);
  useEffect(() => {
    if (isDue) save(({ db }) => fillRepeats(db, today));
  }, [isDue, save, today]);
}

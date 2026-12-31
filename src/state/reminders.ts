import { useEffect } from 'react';

import { reminders as phone } from '../../modules/reminders';
import { remindersForPhone } from '@/db/reminders';
import { today } from '@/lib/dates';
import { readReminders } from '@/lib/reminders';
import { useChange, useDatabases } from '@/state/database';
import { useSettings } from '@/state/settings';

/** What the phone was told last. It keeps that itself, also when the app is closed. */
let told: string | null = null;

/** Tells the phone what to remind you of. Once you've logged something, there's no need for it anymore that day. */
export function ReminderSync() {
  const { db } = useDatabases();
  const change = useChange();
  const { reminders } = useSettings();
  useEffect(() => {
    if (!phone) return;
    const next = JSON.stringify(remindersForPhone(db, readReminders(reminders), today()));
    if (next === told) return;
    told = next;
    phone.set(next);
  }, [db, change, reminders]);
  return null;
}

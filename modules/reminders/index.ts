import { requireOptionalNativeModule } from 'expo';

type RemindersModule = {
  /** Hands over all of them, as JSON: see `toPhone` in src/lib/reminders.ts. They take the place of what was there. */
  set(list: string): void;
};

/** Notifications at a time of the day, also with the app closed. Null in the browser. */
export const reminders = requireOptionalNativeModule<RemindersModule>('Reminders');

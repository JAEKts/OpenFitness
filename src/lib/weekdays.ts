import { getCalendars } from 'expo-localization';

/** The day a week starts on for this phone, 0 for Sunday. Phones count weekdays from 1. */
export const firstWeekday = ((getCalendars()[0]?.firstWeekday ?? 1) - 1) % 7;

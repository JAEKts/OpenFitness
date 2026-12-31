import { getCalendars } from 'expo-localization';

/** The day a week starts on for this phone, 0 for Sunday. Phones count weekdays from 1. */
export const phonesFirstWeekday = ((getCalendars()[0]?.firstWeekday ?? 1) - 1) % 7;

/** The name of a weekday, 0 for Sunday, in the phone's language. */
export const weekdayName = (weekday: number, style: 'narrow' | 'long') =>
  new Date(2023, 0, 1 + weekday, 12).toLocaleDateString(undefined, { weekday: style }); // 1 January 2023 was a Sunday

/** All seven of them, from the one that the week starts on. */
export const weekFrom = (first: number): number[] => Array.from({ length: 7 }, (_, i) => (first + i) % 7);

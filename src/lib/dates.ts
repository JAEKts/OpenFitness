import { unbroken } from './text.ts';

/** A calendar day in the phone's own time zone, as YYYY-MM-DD. Everything logged is filed under one. */
export type Day = string;

const two = (n: number) => String(n).padStart(2, '0');

export function toDay(date: Date): Day {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export const today = () => toDay(new Date());

/** Midday, so a clock change can never push a day into its neighbour. */
function midday(day: Day): Date {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return new Date(year, month - 1, date, 12);
}

export function addDays(day: Day, days: number): Day {
  const date = midday(day);
  date.setDate(date.getDate() + days);
  return toDay(date);
}

/** The first of the last so many days, but never from before `first`, the first day with anything on it. */
export function startOfLast(days: number, to: Day, first: Day | null): Day {
  const wanted = Number.isFinite(days) ? addDays(to, 1 - days) : (first ?? to);
  return first !== null && first > wanted && first <= to ? first : wanted;
}

/** Days since 1970, for counting days and for placing them on a chart. */
export function dayNumber(day: Day): number {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return Math.round(Date.UTC(year, month - 1, date) / 86_400_000);
}
export const fromDayNumber = (number: number): Day => new Date(number * 86_400_000).toISOString().slice(0, 10);

/** Whether a day needs its year. In January, everyone knows which December you mean. */
const needsYear = (day: Day, now: Day) =>
  day.slice(0, 4) !== now.slice(0, 4) && Math.abs(dayNumber(day) - dayNumber(now)) > 183;

/** "Today", "Yesterday", or a short date such as "Fri 25 Dec" in the phone's own style. */
export function dayLabel(day: Day, now: Day = today()): string {
  if (day === now) return 'Today';
  if (day === addDays(now, -1)) return 'Yesterday';
  if (day === addDays(now, 1)) return 'Tomorrow';
  return midday(day).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(needsYear(day, now) && { year: 'numeric' }),
  });
}

/** The same, for the middle of a sentence: "yesterday", but still "Fri, Dec 25". */
export function dayInText(day: Day, now: Day = today()): string {
  const label = dayLabel(day, now);
  return /\d/.test(label) ? label : label.toLowerCase();
}

/** "today", "tomorrow", "yesterday" or "Wednesday", for a day that's less than a week away. */
export const nearDay = (day: Day, now: Day = today()): string =>
  Math.abs(dayNumber(day) - dayNumber(now)) <= 1
    ? dayInText(day, now)
    : midday(day).toLocaleDateString(undefined, { weekday: 'long' });

/** "M" for a Monday, in the phone's language. */
export const dayLetter = (day: Day): string => midday(day).toLocaleDateString(undefined, { weekday: 'narrow' });

/** "Dec 25", with the year when that isn't clear. */
export const shortDate = (day: Day, now: Day = today()): string =>
  midday(day).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(needsYear(day, now) && { year: 'numeric' }),
  });

const english = {
  full: { day: 'numeric', month: 'long', year: 'numeric' },
  short: { day: 'numeric', month: 'short', year: 'numeric' },
  day: { day: 'numeric', month: 'short' },
  month: { month: 'short' },
} as const;
/** "December 25, 2026", "Dec 25, 2026", "Dec 25" or "Dec", for text that's in English on every phone. The UK puts the day first. */
export const englishDate = (day: Day, style: keyof typeof english, isUs: boolean): string =>
  midday(day).toLocaleDateString(isUs ? 'en-US' : 'en-GB', english[style]);

/** "Morning workout" and so on, from the hour it started. */
export function workoutName(start: Date): string {
  const hour = start.getHours();
  if (hour >= 4 && hour < 12) return 'Morning workout';
  if (hour >= 12 && hour < 17) return 'Afternoon workout';
  if (hour >= 17 && hour < 22) return 'Evening workout';
  return 'Night workout';
}

/** The meal you're most likely logging at this hour. Matches the ids of the built-in meals. */
export function mealForHour(hour: number): 'breakfast' | 'lunch' | 'dinner' | 'snacks' {
  if (hour >= 4 && hour < 11) return 'breakfast';
  if (hour >= 11 && hour < 15) return 'lunch';
  if (hour >= 17 && hour < 22) return 'dinner';
  return 'snacks';
}

/** "6:30 PM" or "18:30", the way the phone shows it. */
export const clockTime = (at: string) =>
  new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** A likely time on a day gone by: the same as the other one, or else five in the afternoon. Never still to come. */
export function startOn(day: Day, other: string | null): Date {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  const like = other === null ? null : new Date(other);
  const start = new Date(year, month - 1, date, like?.getHours() ?? 17, like?.getMinutes() ?? 0);
  return new Date(Math.min(start.getTime(), Date.now() - 60 * 60_000));
}

/** Whether times have AM and PM here, going by how the phone writes five in the afternoon. */
export const isTwelveHour = () => !clockTime(new Date(2026, 0, 1, 17).toISOString()).includes('17');

/** How long a workout took: "43 min" or "1 h 6 min". Null when that was never recorded. */
export function duration(startedAt: string, finishedAt: string): string | null {
  const minutes = Math.floor((Date.parse(finishedAt) - Date.parse(startedAt)) / 60_000);
  if (finishedAt === startedAt || minutes < 0) return null;
  if (minutes < 1) return 'Under a minute';
  if (minutes < 60) return unbroken(`${minutes} min`);
  return unbroken(`${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`);
}

/** A month as YYYY-MM. */
export type Month = string;
export const toMonth = (day: Day): Month => day.slice(0, 7);

export function addMonths(month: Month, months: number): Month {
  const [year = 0, number = 1] = month.split('-').map(Number);
  return toMonth(toDay(new Date(year, number - 1 + months, 1, 12)));
}

/** "December", with the year when it isn't this one. */
export function monthLabel(month: Month, now: Day = today()): string {
  const sameYear = month.slice(0, 4) === now.slice(0, 4);
  return midday(`${month}-01`).toLocaleDateString(undefined, {
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/** Whole weeks covering a month. Days outside it are null. `firstWeekday` is 0 for Sunday. */
export function weeksOf(month: Month, firstWeekday: number): (Day | null)[][] {
  const first = midday(`${month}-01`);
  const lead = (first.getDay() - firstWeekday + 7) % 7;
  const length = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, i) => {
    const date = i - lead + 1;
    return date < 1 || date > length ? null : `${month}-${two(date)}`;
  });
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

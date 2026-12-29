import { addDays, addMonths, type Day, dayNumber, fromDayNumber, toMonth } from './dates.ts';

/** Round numbers to mark on an axis, from just under the lowest value to just over the highest. */
export function ticks(low: number, high: number, about = 3): number[] {
  if (!(high > low)) high = low + 1;
  const rough = (high - low) / about;
  const size = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * size).find((n) => n >= rough * 0.999)!;
  const from = Math.floor(low / step + 1e-9);
  const to = Math.ceil(high / step - 1e-9);
  return Array.from({ length: to - from + 1 }, (_, i) => Number(((from + i) * step).toPrecision(12)));
}

/** What one bar stands for. */
export type Step = 'day' | 'week' | 'month';

/** Days while they fit, then weeks, and months for years of data. */
export const stepFor = (days: number): Step => (days <= 35 ? 'day' : days <= 366 * 2 ? 'week' : 'month');

/** The first day of the bar a day falls in. `firstWeekday` is 0 for Sunday. */
export function startOf(day: Day, step: Step, firstWeekday: number): Day {
  if (step === 'day') return day;
  if (step === 'month') return `${toMonth(day)}-01`;
  const weekday = (dayNumber(day) + 4) % 7; // 1 January 1970 was a Thursday
  return addDays(day, -((weekday - firstWeekday + 7) % 7));
}

/** How many days the bar that starts on a day covers. */
export function daysIn(start: Day, step: Step): number {
  if (step === 'month') return dayNumber(`${addMonths(toMonth(start), 1)}-01`) - dayNumber(start);
  return step === 'week' ? 7 : 1;
}

/** Every bar from one day to another, including those without anything in them. */
export function stepsBetween(from: Day, to: Day, step: Step, firstWeekday: number): Day[] {
  const starts: Day[] = [];
  for (let day = startOf(from, step, firstWeekday); day <= to;) {
    starts.push(day);
    day = fromDayNumber(dayNumber(day) + daysIn(day, step));
  }
  return starts;
}

export const average = (values: number[]): number | null =>
  values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

export function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(key(item));
    if (group) group.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
}

import type { Span } from '@/components/charts';
import { Segments } from '@/components/ui';
import type { LoggedDay } from '@/db/logged-days';
import { getNetCarbs } from '@/db/profile';
import { firstDay, foodDays } from '@/db/progress';
import { targetHistory } from '@/db/targets';
import { targetsByDay } from '@/db/training-plan';
import type { Db } from '@/db/types';
import { addDays, type Day, dayNumber } from '@/lib/dates';
import { startOf, stepFor } from '@/lib/scale';

const ranges = [
  { value: 'month', label: '4 weeks', days: 28 },
  { value: 'quarter', label: '3 months', days: 91 },
  { value: 'year', label: 'A year', days: 365 },
  { value: 'all', label: 'All', days: Infinity },
] as const;
export type Range = (typeof ranges)[number]['value'];
export const isRange = (value: unknown): value is Range => ranges.some((range) => range.value === value);

/** How far back the charts go. */
export function RangeTabs({ value, onChange }: { value: Range; onChange: (range: Range) => void }) {
  return <Segments options={ranges.map(({ value, label }) => ({ value, label }))} value={value} onChange={onChange} />;
}

/** The dates for a range: from your first day on, but never less than four weeks, so a new chart isn't one wide bar. */
export function spanFor(db: Db, range: Range, to: Day, weekStart: number): Span {
  const first = firstDay(db) ?? to;
  const wanted = range === 'all' ? first : addDays(to, 1 - ranges.find(({ value }) => value === range)!.days);
  const shortest = addDays(to, 1 - ranges[0].days);
  const from = [[wanted, first].reduce((a, b) => (a > b ? a : b)), shortest].reduce((a, b) => (a < b ? a : b));
  return { from, to, step: stepFor(dayNumber(to) - dayNumber(from) + 1), weekStart };
}

/** What was eaten on each day of a span, and the targets to draw next to it. */
export function readFood(db: Db, { from, to, step }: Span, logged: LoggedDay[]) {
  const net = getNetCarbs(db);
  const counting = new Set(logged.flatMap(({ day, counts }) => (counts ? day : [])));
  return {
    // From the start of the month, so the first bar is a whole one.
    food: foodDays(db, startOf(from, 'month', 0), to, net, counting),
    /** The days that are far from what someone usually eats. */
    odd: logged.filter(({ day, isOdd }) => isOdd && day >= from),
    // A bar for a week or a month is an average, and so is the target then.
    targets: step === 'day' ? targetsByDay(db, from, to) : targetHistory(db),
    carbsName: net ? 'Net carbs' : 'Carbs',
  };
}

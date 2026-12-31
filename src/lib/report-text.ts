import type { Period, Report } from '../db/report.ts';
import { monthLabel, type Month } from './dates.ts';
import { showNumber } from './numbers.ts';
import { showSet } from './set-summary.ts';
import { convertWeight, showWeight, type Units } from './units.ts';

/** "November", "November 2025" or "2025". */
export const periodName = (period: Period) => (period.length === 4 ? period : monthLabel(period as Month));

const plural = (n: number, one: string) => `${showNumber(n)} ${n === 1 ? one : `${one}s`}`;

/** "7 h 40 min", or "40 min". */
export function hoursText(minutes: number): string {
  const [hours, rest] = [Math.floor(Math.round(minutes) / 60), Math.round(minutes) % 60];
  return [hours > 0 && `${showNumber(hours)} h`, (rest > 0 || hours === 0) && `${rest} min`].filter(Boolean).join(' ');
}

/** "+1.2 lb" or "−0.4 kg". */
export function changeText({ from, to }: { from: number; to: number }, unit: Units['weight']): string {
  const change = convertWeight(to - from, 'kg', unit);
  const rounded = Math.round(Math.abs(change) * 10) / 10;
  return `${rounded === 0 ? '' : change > 0 ? '+' : '−'}${showNumber(rounded, 1)} ${unit}`;
}

/** "3 more than in November", or null when there's nothing to compare with. */
export function comparedText(now: number, before: number | undefined, when: string): string | null {
  if (before === undefined) return null;
  const more = now - before;
  if (more === 0) return `The same as in ${when}`;
  return `${showNumber(Math.abs(more))} ${more > 0 ? 'more' : 'fewer'} than in ${when}`;
}

/** The report as text, to send to someone. */
export function reportText(title: string, { training, records, food, weight }: Report, units: Units): string {
  const lines = [
    title,
    '',
    ...(training.workouts > 0
      ? [
          `${plural(training.workouts, 'workout')} on ${plural(training.days, 'day')}, ${hoursText(training.minutes)}`,
          `${showWeight(training.volumeKg, 'kg', units.weight, 0)} lifted in ${plural(training.sets, 'set')}`,
        ]
      : []),
    ...(records.length > 0
      ? [
          `${plural(records.length, 'record')}:`,
          ...records.map(({ name, tracking, set }) => `${name}, ${showSet(tracking, set, units)}`),
        ]
      : []),
    ...(food ? [`${showNumber(food.kcal)} kcal and ${showNumber(food.protein)} g of protein a day`] : []),
    ...(weight ? [`Body weight ${changeText(weight, units.weight)}`] : []),
  ];
  return lines.join('\n');
}

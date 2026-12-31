import { type Day, dayNumber } from './dates.ts';
import { showNumber } from './numbers.ts';
import { convertWeight, type WeightUnit } from './units.ts';

/** "9 days", "12 weeks", "11 months" or "2 years": as exact as it matters for how long ago it was. */
export function timeBetween(from: Day, to: Day): string {
  const days = dayNumber(to) - dayNumber(from);
  const [n, one] =
    days < 14
      ? [days, 'day']
      : days < 120
        ? [Math.round(days / 7), 'week']
        : days < 700
          ? [Math.round(days / 30.44), 'month']
          : [Math.round(days / 365.25), 'year'];
  return `${n} ${one}${n === 1 ? '' : 's'}`;
}

/** What's between two photos: "12 weeks and 4.2 lb more". The weights are in kilograms, or null when unknown. */
export function apartText(from: Day, to: Day, before: number | null, after: number | null, unit: WeightUnit): string {
  const time = `${timeBetween(from, to)} later`;
  if (before === null || after === null) return time;
  const change = Math.round(convertWeight(after - before, 'kg', unit) * 10) / 10;
  if (change === 0) return `${time}, at the same weight`;
  return `${time}, ${showNumber(Math.abs(change), 1)} ${unit} ${change > 0 ? 'heavier' : 'lighter'}`;
}

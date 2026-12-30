/**
 * Finds the days whose food can't be right: a dinner that was forgotten, or 4,000 grams of rice where it
 * should say 400. They're left out of what you burn. Every other day counts, so nobody has to say which
 * ones are complete.
 */
import { type Day, dayNumber } from './dates.ts';

/** Further above or below your usual day than this, a day is left out. */
export const tooFar = 0.3;
/** Your usual day goes by the days this close to it, before and after. */
const nearby = 14;
/** With fewer days than this to go by, there's no telling what's usual. */
const fewest = 7;

export type EatenDay = { day: Day; kcal: number; target: number | null };

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
}

/**
 * What was usual around each day, in the same order, or null with too few days to tell. It compares days by
 * how they did against their targets, so a new target or a training day isn't odd by itself.
 */
export function usualDays(days: EatenDay[]): (number | null)[] {
  const numbers = days.map(({ day }) => dayNumber(day));
  let [first, end] = [0, 0];
  return days.map(({ target }, i) => {
    while (numbers[first]! < numbers[i]! - nearby) first++;
    while (end < days.length && numbers[end]! <= numbers[i]! + nearby) end++;
    const around = days.slice(first, end);
    if (around.length < fewest) return null;
    if (target === null || around.some((other) => other.target === null)) return median(around.map(({ kcal }) => kcal));
    return target * median(around.map((other) => other.kcal / other.target!));
  });
}

export const isTooFar = (kcal: number, usual: number | null) =>
  usual !== null && Math.abs(kcal - usual) > tooFar * usual;

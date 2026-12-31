import { isTwelveHour } from './dates.ts';

/**
 * A time as it's typed: `typed` is hours and minutes the way a box for minutes and seconds has them, so 5:30 is 330.
 * `half` only counts where people write 5:30 PM and not 17:30.
 */
export type Clock = { typed: number | null; half: 'am' | 'pm' };

/** From minutes since midnight. */
export function toClock(minutes: number | null, twelve = isTwelveHour()): Clock {
  if (minutes === null) return { typed: null, half: 'am' };
  const hour = Math.floor(minutes / 60);
  return { typed: (twelve ? hour % 12 || 12 : hour) * 60 + (minutes % 60), half: hour < 12 ? 'am' : 'pm' };
}

/** Back to minutes since midnight. Null when the box is empty or has something in it that isn't a time. */
export function fromClock({ typed, half }: Clock, twelve = isTwelveHour()): number | null {
  if (typed === null) return null;
  const hour = Math.floor(typed / 60);
  if (!twelve) return hour < 24 ? typed : null;
  return hour >= 1 && hour <= 12 ? (hour % 12) * 60 + (typed % 60) + (half === 'pm' ? 720 : 0) : null;
}

const two = (n: number) => String(n).padStart(2, '0');
/** How the diary keeps a time: "17:30". */
export const toTime = (minutes: number) => `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
export const fromTime = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export const minutesOf = (date: Date) => date.getHours() * 60 + date.getMinutes();

/** "5:30 PM" or "17:30", the way the phone shows it. */
export const showTime = (time: string) =>
  new Date(2026, 0, 1, Number(time.slice(0, 2)), Number(time.slice(3))).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });

import { addDays, type Day } from './dates.ts';

/** Close enough to have made it, out of 1. Body weight goes up and down more than this from day to day. */
const near = 0.005;

type Way = {
  /** The trend now and the weight to get to, in the same unit. */
  from: number;
  to: number;
  today: Day;
};

/** How many weeks a weight takes at a pace in percent a week, or null when it goes the other way or stands still. */
function weeksFor({ from, to }: Way, rate: number): number | null {
  const weeks = Math.log(to / from) / Math.log(1 + rate / 100);
  return Number.isFinite(weeks) && weeks > 0 ? weeks : null;
}

export type Arrival =
  | { kind: 'reached' }
  /** `planned` is at the pace of your goal, `real` at how it went lately. Null when that never gets there. */
  | { kind: 'on the way'; planned: Day | null; real: Day | null };

/** When you'd get to a weight. Further than two years away is only a guess, so then there's no date. */
export function arrival(way: Way, goalRate: number, realRate: number | null): Arrival {
  if (Math.abs(way.to / way.from - 1) <= near) return { kind: 'reached' };
  const day = (rate: number | null) => {
    const weeks = rate === null ? null : weeksFor(way, rate);
    return weeks === null || weeks > 104 ? null : addDays(way.today, Math.round(weeks * 7));
  };
  return { kind: 'on the way', planned: day(goalRate), real: day(realRate) };
}

/** Whether a goal goes the other way from the weight someone wants: gaining toward a lower one. */
export const isOpposite = ({ from, to }: Pick<Way, 'from' | 'to'>, goalRate: number): boolean =>
  Math.abs(to / from - 1) > near && Math.sign(to - from) !== Math.sign(goalRate);

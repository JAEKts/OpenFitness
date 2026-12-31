import type { Day } from './dates.ts';
import { dayNumber, fromDayNumber } from './dates.ts';

export type Point = { day: Day; value: number };

type Spot = { x: number; y: number };

/**
 * A straight line fitted to the points from one place in the list up to another: its height at `at`, and its slope a
 * day. `weigh` says how much a point counts, by how far away it is.
 */
function fit(points: Spot[], from: number, end: number, at: number, weigh = (_away: number) => 1) {
  let [w, wx, wy, wxx, wxy] = [0, 0, 0, 0, 0];
  for (let i = from; i < end; i++) {
    const x = points[i]!.x - at;
    const y = points[i]!.y;
    const weight = weigh(Math.abs(x));
    w += weight;
    wx += weight * x;
    wy += weight * y;
    wxx += weight * x * x;
    wxy += weight * x * y;
  }
  const spread = wxx - (wx * wx) / w;
  const slope = spread > 1e-9 ? (wxy - (wx * wy) / w) / spread : 0;
  return { height: (wy - slope * wx) / w, slope };
}

/**
 * The line through a run of weigh-ins, one point a day. Each point is a straight line fitted to the
 * weigh-ins around it, and the near ones count most, so daily swings level out.
 */
export function smooth(points: Point[], reach = 11): Point[] {
  if (points.length < 2) return points;
  const all = points.map(({ day, value }) => ({ x: dayNumber(day), y: value }));
  const line: Point[] = [];
  let next = 0; // the first weigh-in after the day it's working on
  for (let at = all[0]!.x; at <= all.at(-1)!.x; at++) {
    while (next < all.length && all[next]!.x <= at) next++;
    const away = (i: number) => (all[i] ? Math.abs(all[i]!.x - at) : Infinity);

    // Where weigh-ins are few, look further until there are three to go by.
    let [before, after, width] = [next - 1, next, reach];
    for (let found = 0; found < Math.min(3, all.length); found++) {
      width = Math.max(width, Math.min(away(before), away(after)) + 1);
      if (away(before) <= away(after)) before--;
      else after++;
    }
    while (away(before) < width) before--;
    while (away(after) < width) after++;

    const { height } = fit(all, before + 1, after, at, (away) => (1 - (away / width) ** 3) ** 3);
    line.push({ day: fromDayNumber(at), value: height });
  }
  return line;
}

/** How much a week it goes up, from a straight line through all the points. Null with too few to tell. */
export function weeklyChange(points: Point[], atLeast = 8): number | null {
  if (points.length < atLeast) return null;
  const all = points.map(({ day, value }) => ({ x: dayNumber(day), y: value }));
  if (all.at(-1)!.x - all[0]!.x < 13) return null;
  return fit(all, 0, all.length, all[0]!.x).slope * 7;
}

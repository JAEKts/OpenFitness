import type { Day } from './dates.ts';
import { dayNumber, fromDayNumber } from './dates.ts';

export type Point = { day: Day; value: number };

/** A straight line fitted to points, each with a weight: its height at `at`, and its slope a day. */
function fit(points: { x: number; y: number; w: number }[], at: number): { height: number; slope: number } {
  const total = points.reduce((sum, { w }) => sum + w, 0);
  const x = points.reduce((sum, p) => sum + p.w * p.x, 0) / total;
  const y = points.reduce((sum, p) => sum + p.w * p.y, 0) / total;
  const spread = points.reduce((sum, p) => sum + p.w * (p.x - x) ** 2, 0);
  const slope = spread > 0 ? points.reduce((sum, p) => sum + p.w * (p.x - x) * (p.y - y), 0) / spread : 0;
  return { height: y + slope * (at - x), slope };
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

    const near = all.slice(before + 1, after).map((p) => ({ ...p, w: (1 - (Math.abs(p.x - at) / width) ** 3) ** 3 }));
    line.push({ day: fromDayNumber(at), value: fit(near, at).height });
  }
  return line;
}

/** How much a week it goes up, from a straight line through all the points. Null with too few to tell. */
export function weeklyChange(points: Point[], atLeast = 8): number | null {
  if (points.length < atLeast) return null;
  const all = points.map(({ day, value }) => ({ x: dayNumber(day), y: value, w: 1 }));
  if (all.at(-1)!.x - all[0]!.x < 13) return null;
  return fit(all, 0).slope * 7;
}

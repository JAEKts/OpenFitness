import { type Day, dayNumber } from './dates.ts';
import type { Point } from './trend.ts';

/** The best estimated one-rep max for a key lift on one day. */
export type Lift = { exerciseId: string; day: Day; kg: number };

/** A lift you haven't done for this many weeks no longer counts. */
const forgotten = 8;

/**
 * One line for all your key lifts. The first week is 100, and each week moves it by how much the lifts
 * went up or down on average. A lift you add later joins at the line's height, so it can't make it jump.
 */
export function strengthLine(lifts: Lift[], weekOf: (day: Day) => Day): Point[] {
  const weeks = new Map<Day, Map<string, number>>();
  for (const { exerciseId, day, kg } of lifts) {
    const week = weekOf(day);
    const best = weeks.get(week) ?? new Map<string, number>();
    best.set(exerciseId, Math.max(kg, best.get(exerciseId) ?? 0));
    weeks.set(week, best);
  }

  const last = new Map<string, { kg: number; week: number }>();
  const line: Point[] = [];
  let height = 100;
  for (const [week, best] of [...weeks].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const number = dayNumber(week) / 7;
    const changes = [...last]
      .filter(([, before]) => number - before.week <= forgotten)
      .map(([id, before]) => (best.get(id) ?? before.kg) / before.kg);
    if (changes.length > 0) height *= changes.reduce((sum, change) => sum + change, 0) / changes.length;
    best.forEach((kg, id) => last.set(id, { kg, week: number }));
    line.push({ day: week, value: height });
  }
  return line;
}

import { type Day, dayNumber } from './dates.ts';
import { type Grams, shiftMacros } from './macros.ts';

/** The days of the week you train, 0 for Sunday, and how much more you eat on them. */
export type TrainingPlan = { weekdays: number[]; extra: number };

export const weekdayOf = (day: Day): number => (dayNumber(day) + 4) % 7; // 1 January 1970 was a Thursday

const tens = (kcal: number) => Math.round(kcal / 10) * 10;

/** What a day adds to the usual target or takes off it. Over a week it comes to nothing. */
export function changeFor({ weekdays, extra }: TrainingPlan, trains: boolean): number {
  if (weekdays.length === 0 || weekdays.length === 7) return 0;
  return trains ? extra : -tens((extra * weekdays.length) / (7 - weekdays.length));
}

/** A day's own targets. The difference is carbs, because protein and fat are needed on every day. */
export function targetsFor<T extends Grams & { kcal: number }>(targets: T, plan: TrainingPlan, trains: boolean): T {
  const change = changeFor(plan, trains);
  return change === 0 ? targets : shiftMacros(targets, targets.kcal + change);
}

/** Taking more than this share of the calories off a rest day leaves too little on it. */
const mostOff = 0.25;
export const isTooMuch = (kcal: number, plan: TrainingPlan): boolean => -changeFor(plan, false) > kcal * mostOff;
/** Whether a plan can be saved: at least one training day and one rest day, and enough left to eat. */
export const planFits = (plan: TrainingPlan, kcal: number): boolean =>
  plan.weekdays.length > 0 && plan.weekdays.length < 7 && !isTooMuch(kcal, plan);

/** Days to start from, spread over the week: 0 for Sunday. */
const spread: Record<number, number[]> = {
  1: [3],
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 4, 5],
  6: [1, 2, 3, 4, 5, 6],
};
/** The weekdays you trained on most lately, or else as many as you said you do, spread out. */
export function guessWeekdays(trained: Day[], perWeek: number | null): number[] {
  const counts = new Map<number, number>();
  for (const day of trained) counts.set(weekdayOf(day), (counts.get(weekdayOf(day)) ?? 0) + 1);
  const often = [...counts].filter(([, times]) => times >= 2).map(([weekday]) => weekday);
  if (often.length > 0 && often.length < 7) return often.sort();
  return spread[Math.min(6, Math.max(1, Math.round(perWeek ?? 3)))]!;
}

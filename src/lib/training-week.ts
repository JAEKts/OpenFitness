import { addDays, type Day, dayNumber, nearDay } from './dates.ts';
import { turnOf } from './next-up.ts';
import { startOf } from './scale.ts';
import { capital } from './text.ts';

/**
 * What goes on a day of the week: one workout, or whichever is next in a folder. With neither, that's whichever is next
 * of the ones outside of folders.
 */
export type PlannedDay = { weekday: number; templateId: string | null; folderId: string | null };

type Plan = { id: string; name: string; folderId: string | null; lastDay: Day | null };
/** A finished workout. Ones from another app only have a name. */
export type DoneWorkout = { day: Day; templateId: string | null; name: string };

/** A day of this week: whether you trained, or else whether something is still planned for it. */
export type WeekDay = { day: Day; isDone: boolean; isPlanned: boolean };

export type Week<T> = {
  days: WeekDay[];
  /** What to do first, and the day it's for. That day can be over, when it didn't work out. */
  next: { plan: T; day: Day } | null;
};

/** The template a workout was done with, or one with its name. */
const templateOf = <T extends Plan>(workout: DoneWorkout, templates: T[]) =>
  templates.find(({ id }) => id === workout.templateId) ??
  templates.find(({ name }) => name.toLowerCase() === workout.name.toLowerCase());

/** The templates that a day is about. */
export const plansFor = <T extends Plan>({ templateId, folderId }: PlannedDay, templates: T[]): T[] =>
  templates.filter((template) => (templateId === null ? template.folderId === folderId : template.id === templateId));

/**
 * This week, going by the plan and by what you did so far. It only says what comes first, so it goes along with
 * whatever you do:
 * - A workout done on another day is done. If it took the place of another one, the two have changed places.
 * - One without a template counts as what was planned that day.
 * - One you didn't get to comes up on the free days after it, for as long as its day is nearer than its next one.
 *   When they go by turns there's no need for that, because it's still that one's turn.
 */
export function weekOf<T extends Plan>(
  planned: PlannedDay[],
  templates: T[],
  done: DoneWorkout[],
  today: Day,
  weekStart: number,
): Week<T> {
  const first = startOf(today, 'week', weekStart);
  const week = Array.from({ length: 7 }, (_, i) => addDays(first, i));
  const dayOf = ({ weekday }: PlannedDay) => week[(weekday - weekStart + 7) % 7]!;
  const slots = planned
    .filter((one) => plansFor(one, templates).length > 0)
    .map((one) => ({ one, day: dayOf(one) }))
    .sort((a, b) => (a.day < b.day ? -1 : 1));
  const workouts = done.filter(({ day }) => day >= first && day <= today);

  const open = new Set(slots);
  for (const workout of workouts) {
    const template = templateOf(workout, templates);
    const left = [...open];
    /** The one on that same day, or else the first. */
    const pick = (ones: typeof left) => ones.find(({ day }) => day === workout.day) ?? ones[0];
    const slot = template
      ? (pick(left.filter(({ one }) => one.templateId === template.id)) ??
        pick(left.filter(({ one }) => one.templateId === null && one.folderId === template.folderId)))
      : left.find(({ day }) => day === workout.day);
    if (!slot) continue;
    open.delete(slot);
    const other = [...open].find(({ day }) => day === workout.day);
    if (other && slot.day > workout.day) other.day = slot.day;
  }

  const left = [...open].sort((a, b) => (a.day < b.day ? -1 : 1));
  const until = (day: Day) => dayNumber(day) - dayNumber(today);
  /** How many days until this workout is planned again. */
  const nextTime = (templateId: string) =>
    Math.min(
      ...slots
        .filter(({ one }) => one.templateId === templateId)
        .map(({ day }) => (day > today ? until(day) : until(day) + 7)),
    );
  const [isOver, isComing] = [
    left.filter(({ one, day }) => day < today && one.templateId !== null && -until(day) < nextTime(one.templateId)),
    left.filter(({ day }) => day >= today),
  ];
  const slot =
    isComing.find(({ day }) => day === today) ??
    isOver[0] ??
    isComing[0] ??
    // Everything is done, so it's on to next week.
    [...slots].map(({ one }) => ({ one, day: addDays(dayOf(one), 7) })).sort((a, b) => (a.day < b.day ? -1 : 1))[0];

  return {
    days: week.map((day) => {
      const isDone = workouts.some((workout) => workout.day === day);
      return { day, isDone, isPlanned: !isDone && isComing.some((other) => other.day === day) };
    }),
    next: slot ? { plan: turnOf(plansFor(slot.one, templates), today)!, day: slot.day } : null,
  };
}

/** What stands above the workout that comes first. Without a plan, or once its day is over, it's just the next one. */
export const nextText = (plannedFor: Day | null, today: Day): string =>
  plannedFor === null || plannedFor < today ? 'Next up' : `Planned for ${nearDay(plannedFor, today)}`;

/** The same for the widget, which only has room for the day itself. */
export const nextTextShort = (plannedFor: Day | null, today: Day): string =>
  plannedFor === null || plannedFor < today ? 'Next up' : capital(nearDay(plannedFor, today));

/** The marks in words, for screen readers: "Monday done, today planned". */
export const weekText = (days: WeekDay[], today: Day): string =>
  days
    .filter(({ isDone, isPlanned }) => isDone || isPlanned)
    .map(({ day, isDone }) => `${nearDay(day, today)} ${isDone ? 'done' : 'planned'}`)
    .join(', ');

/**
 * For how many weeks in a row you trained. This week counts once you did, and until then it doesn't end anything.
 * It takes the days with a workout, the latest first.
 */
export function weeksInARow(days: Day[], today: Day, weekStart: number): number {
  // Weeks counted from 1970, which started on a Thursday.
  const weekOf = (day: Day) => Math.floor((dayNumber(day) + 4 - weekStart) / 7);
  let week = weekOf(today) + 1;
  let count = 0;
  for (const day of days) {
    const its = weekOf(day);
    if (its >= week) continue;
    if (its < week - 1 && !(count === 0 && its === week - 2)) break;
    week = its;
    count++;
  }
  return count;
}

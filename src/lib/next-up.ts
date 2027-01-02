import { addDays, type Day, toDay } from './dates.ts';

/** A template, with the moment it was made and the last day someone did it. */
export type Plan = { id: string; name: string; folderId: string | null; madeAt: string; lastDay: Day | null };
/** A finished workout. Ones from another app only have a name. */
export type DoneWorkout = { day: Day; templateId: string | null; name: string };

/** How many days back a workout still counts as one you do these days. */
export const lately = 28;
const isRecent = ({ lastDay }: { lastDay: Day | null }, today: Day) =>
  lastDay !== null && lastDay > addDays(today, -lately);

/** When another one has been done this often since, you're not waiting for your turn to do it. By turns, that's once. */
const passedOver = 3;

/** The template a workout was done with, or one with its name. */
export const templateOf = <T extends Plan>(workout: DoneWorkout, templates: T[]) =>
  templates.find(({ id }) => id === workout.templateId) ??
  templates.find(({ name }) => name.toLowerCase() === workout.name.toLowerCase());

/**
 * Whose turn it is, out of workouts you do by turns: the first you haven't done lately, or the one you did longest ago.
 * One that you keep passing over is left out until you do it again. `done` has the workouts of the last four weeks.
 */
export function turnOf<T extends Plan>(templates: T[], done: DoneWorkout[], today: Day): T | null {
  const workouts = done
    .filter(({ day }) => day > addDays(today, -lately))
    .map((workout) => ({ day: workout.day, id: templateOf(workout, templates)?.id }));
  const left = templates.filter((template) => {
    const from = template.lastDay ?? toDay(new Date(template.madeAt));
    const since = workouts.filter(({ day }) => day > from);
    return !templates.some(({ id }) => since.filter((workout) => workout.id === id).length >= passedOver);
  });
  const fresh = left.find((template) => !isRecent(template, today));
  if (fresh || left.length === 0) return fresh ?? null;
  return left.reduce((first, one) => (one.lastDay! < first.lastDay! ? one : first));
}

/**
 * Which workout comes next, out of the templates in the order of the list. In a program that's the day you haven't
 * done yet, or else the one you did longest ago. Null when nothing was done lately, since then it's anyone's guess.
 */
export function nextUp<T extends Plan>(templates: T[], done: DoneWorkout[], today: Day): T | null {
  const recent = templates.filter((template) => isRecent(template, today));
  const [last] = [...recent].sort((a, b) => (a.lastDay! < b.lastDay! ? 1 : -1));
  if (!last) return null;
  const inFolder = last.folderId === null ? [] : templates.filter(({ folderId }) => folderId === last.folderId);
  return turnOf(inFolder.length > 0 ? inFolder : recent, done, today);
}

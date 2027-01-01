import { addDays, type Day } from './dates.ts';

type Plan = { folderId: string | null; lastDay: Day | null };

/** How long ago a workout still counts as one you do these days. */
const lately = -28;
const isRecent = ({ lastDay }: { lastDay: Day | null }, today: Day) =>
  lastDay !== null && lastDay > addDays(today, lately);

/** Whose turn it is, out of workouts you do by turns: the first you haven't done lately, or the one you did longest ago. */
export function turnOf<T extends { lastDay: Day | null }>(templates: T[], today: Day): T | null {
  const fresh = templates.find((template) => !isRecent(template, today));
  if (fresh || templates.length === 0) return fresh ?? null;
  return templates.reduce((first, one) => (one.lastDay! < first.lastDay! ? one : first));
}

/**
 * Which workout comes next, out of the templates in the order of the list. In a program that's the day you haven't
 * done yet, or else the one you did longest ago. Null when nothing was done lately, since then it's anyone's guess.
 */
export function nextUp<T extends Plan>(templates: T[], today: Day): T | null {
  const recent = templates.filter((template) => isRecent(template, today));
  const [last] = [...recent].sort((a, b) => (a.lastDay! < b.lastDay! ? 1 : -1));
  if (!last) return null;
  const inFolder = last.folderId === null ? [] : templates.filter(({ folderId }) => folderId === last.folderId);
  return turnOf(inFolder.length > 0 ? inFolder : recent, today);
}

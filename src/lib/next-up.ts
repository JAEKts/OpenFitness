import { addDays, type Day } from './dates.ts';

type Plan = { folderId: string | null; lastDay: Day | null };

/** How long ago a workout still counts as one you do these days. */
const lately = -28;

/**
 * Which workout comes next, out of the templates in the order of the list. In a program that's the day you haven't
 * done yet, or else the one you did longest ago. Null when nothing was done lately, since then it's anyone's guess.
 */
export function nextUp<T extends Plan>(templates: T[], today: Day): T | null {
  const from = addDays(today, lately);
  const isRecent = ({ lastDay }: T) => lastDay !== null && lastDay > from;
  const [last] = templates.filter(isRecent).sort((a, b) => (a.lastDay! < b.lastDay! ? 1 : -1));
  if (!last) return null;
  const inFolder = last.folderId === null ? [] : templates.filter(({ folderId }) => folderId === last.folderId);
  const fresh = inFolder.find((template) => !isRecent(template));
  if (fresh) return fresh;
  const turns = inFolder.length > 0 ? inFolder : templates.filter(isRecent);
  return turns.reduce((first, one) => (one.lastDay! < first.lastDay! ? one : first));
}

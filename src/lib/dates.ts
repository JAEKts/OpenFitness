/** A calendar day in the phone's own time zone, as YYYY-MM-DD. Everything logged is filed under one. */
export type Day = string;

const two = (n: number) => String(n).padStart(2, '0');

export function toDay(date: Date): Day {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export const today = () => toDay(new Date());

/** Midday, so a clock change can never push a day into its neighbour. */
function midday(day: Day): Date {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return new Date(year, month - 1, date, 12);
}

export function addDays(day: Day, days: number): Day {
  const date = midday(day);
  date.setDate(date.getDate() + days);
  return toDay(date);
}

/** "Today", "Yesterday", or a short date such as "Fri 25 Dec" in the phone's own style. */
export function dayLabel(day: Day, now: Day = today()): string {
  if (day === now) return 'Today';
  if (day === addDays(now, -1)) return 'Yesterday';
  if (day === addDays(now, 1)) return 'Tomorrow';
  const sameYear = day.slice(0, 4) === now.slice(0, 4);
  return midday(day).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/** "Morning workout" and so on, from the hour it started. */
export function workoutName(start: Date): string {
  const hour = start.getHours();
  if (hour >= 4 && hour < 12) return 'Morning workout';
  if (hour >= 12 && hour < 17) return 'Afternoon workout';
  if (hour >= 17 && hour < 22) return 'Evening workout';
  return 'Night workout';
}

/** The meal you're most likely logging at this hour. Matches the ids of the built-in meals. */
export function mealForHour(hour: number): 'breakfast' | 'lunch' | 'dinner' | 'snacks' {
  if (hour >= 4 && hour < 11) return 'breakfast';
  if (hour >= 11 && hour < 15) return 'lunch';
  if (hour >= 17 && hour < 22) return 'dinner';
  return 'snacks';
}

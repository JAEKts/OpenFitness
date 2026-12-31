/** What someone can be reminded of: a weigh-in, a workout, or one of their meals by its id. */
export type Reminder = {
  about: 'weight' | 'workout' | `meal:${string}`;
  /** Minutes since midnight. */
  at: number;
  /** 0 for Sunday. */
  weekdays: number[];
};

const everyDay = [0, 1, 2, 3, 4, 5, 6];
const usualTimes: Record<string, number> = {
  weight: 7 * 60,
  workout: 17 * 60,
  'meal:breakfast': 9 * 60,
  'meal:lunch': 13 * 60,
  'meal:dinner': 20 * 60,
  'meal:snacks': 16 * 60,
};

/** What a new one starts as. */
export const newReminder = (about: Reminder['about'], weekdays = everyDay): Reminder => ({
  about,
  at: usualTimes[about] ?? 12 * 60,
  weekdays,
});

/** The ones in the setting, which has them as JSON. */
export const readReminders = (saved: string | null): Reminder[] => (saved === null ? [] : JSON.parse(saved));

/** The setting with one of them added or changed, or taken out when it's null. */
export function withReminder(saved: string | null, about: Reminder['about'], next: Reminder | null): string | null {
  const others = readReminders(saved).filter((one) => one.about !== about);
  const all = next === null ? others : [...others, next];
  return all.length > 0 ? JSON.stringify(all) : null;
}

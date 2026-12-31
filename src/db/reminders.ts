import type { Day } from '../lib/dates.ts';
import type { Reminder } from '../lib/reminders.ts';
import { getWeighIn } from './body.ts';
import { getMeals, mealInText } from './meals.ts';
import type { Db } from './types.ts';

/** A reminder the way modules/reminders takes it, which can't look anything up by itself. */
export type PhoneReminder = {
  id: string;
  title: string;
  text: string;
  /** The page it opens. */
  page: string;
  at: number;
  /** One bit for every day of the week, the first for Sunday. */
  weekdays: number;
  /** Today, once it's been done. Then there's nothing to remind you of until tomorrow. */
  doneOn: Day | null;
};

/** Everything to remind someone of, with what's been done today left out for today. */
export function remindersForPhone(db: Db, reminders: Reminder[], today: Day): PhoneReminder[] {
  const meals = getMeals(db);
  const has = (sql: string, ...values: string[]) => db.getFirstSync(sql, ...values) !== null;

  /** What it says, where it goes and whether it's done. Null for a meal that's gone by now. */
  function describe(about: Reminder['about']) {
    if (about === 'weight') {
      const isDone = getWeighIn(db, today) !== null;
      return { title: 'Time to weigh in', text: 'Nothing for today yet', page: 'weigh-in', isDone };
    }
    if (about === 'workout') {
      const isDone = has('SELECT 1 FROM workout WHERE log_date = ? AND deleted_at IS NULL LIMIT 1', today);
      return { title: 'Time for your workout', text: 'None yet today', page: 'workouts', isDone };
    }
    const meal = meals.find(({ id }) => about === `meal:${id}`);
    if (!meal) return null;
    return {
      title: `What did you have for ${mealInText(meal.name)}?`,
      text: 'Nothing logged yet',
      page: `add-food?meal=${encodeURIComponent(meal.id)}`,
      isDone: has(
        'SELECT 1 FROM diary_entry WHERE log_date = ? AND meal_id = ? AND deleted_at IS NULL LIMIT 1',
        today,
        meal.id,
      ),
    };
  }

  return reminders.flatMap(({ about, at, weekdays }) => {
    const described = describe(about);
    if (described === null) return [];
    const { isDone, ...words } = described;
    const bits = weekdays.reduce((sum, weekday) => sum | (1 << weekday), 0);
    return { id: about, ...words, at, weekdays: bits, doneOn: isDone ? today : null };
  });
}

import { addDays, type Day } from '../lib/dates.ts';
import type { Reminder } from '../lib/reminders.ts';
import { weekdayOf } from '../lib/training-days.ts';
import { getWeighIn } from './body.ts';
import { getMeals, mealInText } from './meals.ts';
import { plannedWeekdays } from './planned-days.ts';
import { trainingWeek } from './training-week.ts';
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
export function remindersForPhone(db: Db, reminders: Reminder[], today: Day, weekStart: number): PhoneReminder[] {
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

  const week = trainingWeek(db, today, weekStart);
  const planned = plannedWeekdays(db);

  return reminders.flatMap(({ about, at, weekdays }) => {
    const described = describe(about);
    if (described === null) return [];
    const { isDone, ...words } = described;
    const bits = weekdays.reduce((sum, weekday) => sum | (1 << weekday), 0);
    const doneOn = isDone ? today : null;
    if (about !== 'workout' || !week) return { id: about, ...words, at, weekdays: bits, doneOn };

    // With a training week, each day has its own workout.
    return Array.from({ length: 7 }, (_, i) => addDays(today, isDone ? i + 1 : i))
      .filter((day) => weekdays.includes(weekdayOf(day)))
      .map((day): PhoneReminder => {
        const weekday = weekdayOf(day);
        // When it's been done before its day came, the next one is a week later.
        const isEarly = planned.includes(weekday) && week(day).next?.day !== day;
        const on = isEarly ? addDays(day, 7) : day;
        const { next } = week(on);
        return {
          id: `workout:${weekday}`,
          ...words,
          ...(next?.day === on && { title: `Time for ${next.plan.name}`, text: 'Planned for today' }),
          at,
          weekdays: 1 << weekday,
          doneOn: isEarly ? day : doneOn,
        };
      });
  });
}

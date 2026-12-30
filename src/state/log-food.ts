import { addEntry, removeEntry } from '@/db/diary';
import type { Amount } from '@/db/foods';
import { getMeals, later, mealInText } from '@/db/meals';
import { dayInText } from '@/lib/dates';
import { buzz } from '@/lib/feedback';
import { useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';
import { say } from '@/state/toast';

/** "lunch", "lunch, yesterday", or just the day for food that gets its meal later. */
export function useWhere(): (meal: { id: string; name: string } | undefined) => string {
  const { day, isToday } = useLogTarget();
  return (meal) => {
    if (!meal || meal.id === later.id) return dayInText(day);
    return mealInText(meal.name) + (isToday ? '' : `, ${dayInText(day)}`);
  };
}

/** Puts food in the diary, says so, and offers to take it back. */
export function useLogFood() {
  const { day } = useLogTarget();
  const save = useSave();
  const where = useWhere();
  return function logFood(food: { id: string; name: string }, amount: Amount, mealId: string) {
    const { entry, meal } = save(({ db, ref }) => ({
      entry: addEntry(db, ref, day, mealId, food.id, amount),
      meal: getMeals(db, day).find(({ id }) => id === mealId),
    }));
    buzz();
    say(`Added to ${where(meal)}: ${food.name}`, () => save(({ db }) => removeEntry(db, entry)));
  };
}

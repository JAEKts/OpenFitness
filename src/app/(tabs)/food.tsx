import { FoodPage } from '@/components/food-page';
import { getMeals } from '@/db/meals';
import { dayInText } from '@/lib/dates';
import { useQuery } from '@/state/database';
import { useLogTarget } from '@/state/log-target';

export default function Food() {
  const { day, isToday, mealId } = useLogTarget();
  const meal = useQuery(({ db }) => getMeals(db).find(({ id }) => id === mealId)?.name, [mealId]);
  return <FoodPage title="Add food" note={isToday ? meal : `${meal}, ${dayInText(day)}`} />;
}

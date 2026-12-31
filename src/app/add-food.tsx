import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { FoodPage } from '@/components/food-page';
import { MealTitle } from '@/components/meal-title';
import { today } from '@/lib/dates';
import { useLogTarget } from '@/state/log-target';

/**
 * Where the plus goes to log food, and it goes back to where you were. `typing` starts in the search box. With
 * `meal`, which is how reminders open it, the food goes in that meal, today.
 */
export default function AddFood() {
  const { typing, meal } = useLocalSearchParams<{ typing?: string; meal?: string }>();
  const { setDay, setMealId } = useLogTarget();
  useEffect(() => {
    if (meal === undefined) return;
    setDay(today());
    setMealId(meal);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, or changing the meal on the page would do nothing
  }, [meal]);
  return <FoodPage header={<MealTitle />} typing={typing !== undefined} />;
}

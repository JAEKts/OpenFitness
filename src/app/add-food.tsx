import { useLocalSearchParams } from 'expo-router';

import { FoodPage } from '@/components/food-page';

/** The same as the Food tab, opened from Today, and that's where it goes back to. `typing` starts in the search box. */
export default function AddFood() {
  const { typing } = useLocalSearchParams<{ typing?: string }>();
  return <FoodPage title="Add food" back typing={typing !== undefined} />;
}

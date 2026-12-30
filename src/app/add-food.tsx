import { FoodPage } from '@/components/food-page';

/** The same as the Food tab, opened from Today, and that's where it goes back to. */
export default function AddFood() {
  return <FoodPage title="Add food" back />;
}

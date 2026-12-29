import { useLocalSearchParams } from 'expo-router';

import { FoodPage } from '@/components/food-page';

export default function AddIngredient() {
  const { recipe } = useLocalSearchParams<{ recipe: string }>();
  return <FoodPage back title="Add an ingredient" recipe={recipe} />;
}

import { useLocalSearchParams } from 'expo-router';

import { FoodPage } from '@/components/food-page';
import { Header } from '@/components/ui';

export default function AddIngredient() {
  const { recipe } = useLocalSearchParams<{ recipe: string }>();
  return <FoodPage header={<Header back title="Add an ingredient" />} recipe={recipe} />;
}

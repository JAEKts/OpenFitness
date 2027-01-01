import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Empty } from '@/components/art';
import { Rows } from '@/components/card';
import { FoodRow } from '@/components/food-row';
import { SearchBox } from '@/components/search-box';
import { Button, Header, Page, Txt } from '@/components/ui';
import { favoriteFoods, type FoodResult, ownFoods } from '@/db/foods';
import { type Picture } from '@/lib/art';
import { openPage } from '@/lib/open-page';
import { plain } from '@/lib/text';
import { useQuery } from '@/state/database';
import { useLogFood } from '@/state/log-food';
import { useLogTarget } from '@/state/log-target';

type List = 'recipe' | 'custom' | 'favorite';
const titles: Record<List, string> = { recipe: 'Recipes', custom: 'My foods', favorite: 'Favorites' };
const empty: Record<List, { art: Picture; title: string; text: string }> = {
  recipe: {
    art: 'pot',
    title: 'No recipes yet',
    text: 'Add up the ingredients once, weigh the finished dish, and log your plate in grams. To save foods you often have together, hold one on Today, tap the others and then Save.',
  },
  custom: {
    art: 'jar',
    title: 'No foods of your own yet',
    text: 'Type in a label once, and the food is here from then on. Scanning its barcode finds it too.',
  },
  favorite: {
    art: 'apple',
    title: 'No favorites yet',
    text: 'Tap the star where you pick an amount, and the food is always here.',
  },
};
/** From here on, a search is quicker than looking. */
const many = 8;

/** One list of the foods someone keeps. A tap opens a food, and the plus logs it the way it was last time. */
export default function Foods() {
  const { of } = useLocalSearchParams<{ of: List }>();
  const { mealId } = useLogTarget();
  const logFood = useLogFood();
  const [text, setText] = useState('');
  const foods = useQuery(({ db }) => (of === 'favorite' ? favoriteFoods(db) : ownFoods(db, of)), [of]);
  if (!(of in titles)) return <Redirect href="/food" />;

  const words = plain(text).split(' ').filter(Boolean);
  const shown = foods.filter(({ name, detail }) => {
    const all = ` ${plain(`${name} ${detail ?? ''}`)}`;
    return words.every((word) => all.includes(` ${word}`));
  });

  function open({ id }: FoodResult) {
    if (of === 'recipe') openPage({ pathname: '/recipe/[id]', params: { id } });
    else openPage({ pathname: '/amount', params: { food: id } });
  }

  return (
    <Page header={<Header back title={titles[of]} />}>
      {foods.length === 0 && <Empty {...empty[of]} />}
      {of === 'recipe' && (
        <>
          <Button
            look={foods.length === 0 ? 'filled' : 'plain'}
            icon="add"
            label="New recipe"
            onPress={() => openPage({ pathname: '/name', params: { of: 'new-recipe' } })}
          />
          <Button
            look={foods.length === 0 ? 'tonal' : 'plain'}
            icon="globe-outline"
            label="Recipe from the web"
            onPress={() => openPage('/import-recipe')}
          />
        </>
      )}
      {of === 'custom' && (
        <Button
          look={foods.length === 0 ? 'filled' : 'plain'}
          icon="add"
          label="Type in a label"
          onPress={() => openPage('/food-form')}
        />
      )}
      {foods.length > many && (
        <SearchBox label={`Search ${titles[of].toLowerCase()}`} value={text} onChange={setText} />
      )}
      <Rows>
        {shown.map((food) => (
          <FoodRow
            key={food.id}
            // Which list it's from is in the title already.
            food={food.detail === 'Recipe' || food.detail === 'Your own food' ? { ...food, detail: null } : food}
            onPress={() => open(food)}
            onAdd={food.usual && (() => logFood(food, food.usual!, mealId))}
          />
        ))}
      </Rows>
      {foods.length > 0 && shown.length === 0 && <Txt quiet>Nothing here is called “{text.trim()}”.</Txt>}
    </Page>
  );
}

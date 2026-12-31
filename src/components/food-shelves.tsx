import { Fragment } from 'react';

import { type IconName, LinkRow, Rule } from '@/components/ui';
import { favoriteFoods, ownFoods } from '@/db/foods';
import { getRepeats } from '@/db/repeats';
import { openPage } from '@/lib/open-page';
import { useListQuery } from '@/state/database';

type Shelf = { icon: IconName; label: string; count: number; empty: string; open: () => void };

/** The lists of food that someone keeps, each with how many are in it, or what it's for when there are none. */
export function FoodShelves() {
  const { recipes, own, favorites, repeats } = useListQuery(
    ({ db }) => ({
      recipes: ownFoods(db, 'recipe').length,
      own: ownFoods(db, 'custom').length,
      favorites: favoriteFoods(db).length,
      repeats: getRepeats(db).length,
    }),
    [],
  );
  const openList = (of: string) => () => openPage({ pathname: '/foods', params: { of } });
  const shelves: Shelf[] = [
    {
      icon: 'restaurant-outline',
      label: 'Recipes',
      count: recipes,
      empty: 'Add up the ingredients once, then log your plate',
      open: openList('recipe'),
    },
    {
      icon: 'pricetag-outline',
      label: 'My foods',
      count: own,
      empty: 'Type in a label once',
      open: openList('custom'),
    },
    {
      icon: 'star-outline',
      label: 'Favorites',
      count: favorites,
      empty: 'Tap the star on a food',
      open: openList('favorite'),
    },
    {
      icon: 'repeat',
      label: 'Foods that repeat',
      count: repeats,
      empty: 'They log themselves, such as a vitamin',
      open: () => openPage('/repeats'),
    },
  ];
  return (
    <>
      {shelves.map(({ icon, label, count, empty, open }) => (
        <Fragment key={label}>
          <LinkRow
            icon={icon}
            label={label}
            detail={count === 0 ? empty : undefined}
            value={count === 0 ? undefined : String(count)}
            onPress={open}
          />
          <Rule />
        </Fragment>
      ))}
      <LinkRow icon="leaf-outline" label="High in a nutrient" onPress={() => openPage('/rich')} />
    </>
  );
}

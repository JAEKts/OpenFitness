import { router } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { SearchBox } from '@/components/search-box';
import { Header, Page, Rule, Txt } from '@/components/ui';
import { getMeals } from '@/db/diary';
import { foodCount, type FoodResult, recentFoods, searchFoods } from '@/db/foods';
import { dayLabel } from '@/lib/dates';
import { showNumber } from '@/lib/numbers';
import { useQuery } from '@/state/database';
import { useLogTarget } from '@/state/log-target';
import { gutter } from '@/theme';

export default function Food() {
  const { day, isToday, mealId } = useLogTarget();
  const [text, setText] = useState('');
  const search = useDeferredValue(text.trim());

  const { meal, count } = useQuery(
    ({ db, ref }) => ({ meal: getMeals(db).find(({ id }) => id === mealId)?.name, count: foodCount(ref) }),
    [mealId],
  );
  const foods = useQuery(({ db, ref }) => (search ? searchFoods(ref, search) : recentFoods(db)), [search]);

  let empty = `Search ${showNumber(count)} foods. The ones you log will show up here.`;
  if (search) empty = `Nothing matches “${search}”. Try one plain word, such as “bread” or “yogurt”.`;
  if (count === 0) {
    empty = 'The food list isn’t built yet. On your computer, run “npm run foods” in the project folder, then reload the app.';
  }

  return (
    <Page
      scroll={false}
      header={
        <>
          <Header title="Add food">
            <Txt quiet>{isToday ? meal : `${meal}, ${dayLabel(day).toLowerCase()}`}</Txt>
          </Header>
          <SearchBox label="Search foods" value={text} onChange={setText} />
        </>
      }>
      <FlatList
        data={foods}
        keyExtractor={(food) => food.id}
        renderItem={({ item }) => <FoodRow food={item} />}
        ItemSeparatorComponent={Rule}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.heading}>
            <Txt kind="small" quiet style={styles.grow}>
              {foods.length === 0 ? '' : search ? 'Best matches' : 'Recent'}
            </Txt>
            <Txt kind="small" quiet>
              {foods.length === 0 ? '' : 'kcal per 100 g'}
            </Txt>
          </View>
        }
        ListEmptyComponent={<Txt quiet>{empty}</Txt>}
      />
    </Page>
  );
}

function FoodRow({ food }: { food: FoodResult }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/amount', params: { food: food.id } })}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.grow}>
        <Txt>{food.name}</Txt>
        {food.detail && (
          <Txt kind="small" quiet>
            {food.detail}
          </Txt>
        )}
      </View>
      <Txt style={styles.number}>{food.kcal === null ? '–' : showNumber(food.kcal)}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: gutter, paddingBottom: 32 },
  heading: { flexDirection: 'row', paddingVertical: 8 },
  grow: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  number: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.6 },
});

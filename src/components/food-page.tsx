import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { Pressable, SectionList, StyleSheet, View } from 'react-native';

import { MealButton } from '@/components/meal-button';
import { SearchBox } from '@/components/search-box';
import { Button, Header, IconButton, Page, Rule, Segments, Txt } from '@/components/ui';
import {
  favoriteFoods,
  foodCount,
  type FoodResult,
  ownFoods,
  recentFoods,
  searchFoods,
  searchOwnFoods,
} from '@/db/foods';
import { canGoIn } from '@/db/recipes';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { useQuery } from '@/state/database';
import { useLogFood } from '@/state/log-food';
import { useLogTarget } from '@/state/log-target';
import { useKeepProduct, useProductSearch } from '@/state/products';
import { gutter, isLarge, useTheme, useZoom } from '@/theme';

type Kind = 'recent' | 'favorite' | 'custom' | 'recipe';
const kinds: { value: Kind; label: string }[] = [
  { value: 'recent', label: 'Recent' },
  { value: 'favorite', label: 'Favorites' },
  { value: 'custom', label: 'My foods' },
  { value: 'recipe', label: 'Recipes' },
];

type Section = {
  key: string;
  title: string;
  /** What the numbers on the right are. */
  unit: string;
  data: FoodResult[];
  /** How many more there are. */
  hidden: number;
};
/** While searching, each kind of food shows its best matches first, so all of them are in view. */
const first = 6;
/** The most that one search finds of each kind. */
const most = 60;

/**
 * Logging a food makes it the most recent one, but it doesn't jump to the top while you're on the page:
 * the next one you want to tap would move away from under your finger.
 */
function useSteadyOrder(foods: FoodResult[], list: string): FoodResult[] {
  const focused = useIsFocused();
  const [seen, setSeen] = useState({ list: '', ids: [] as string[] });
  if (focused && seen.list !== list) setSeen({ list, ids: foods.map(({ id }) => id) });
  if (!focused && seen.list !== '') setSeen({ list: '', ids: [] });
  if (seen.list !== list) return foods;
  const place = new Map(seen.ids.map((id, i) => [id, i]));
  return [...foods].sort((a, b) => (place.get(a.id) ?? -1) - (place.get(b.id) ?? -1));
}

type Props = {
  title: string;
  back?: boolean;
  /** The recipe that gets it. Without one, it goes in the diary. */
  recipe?: string;
};

/** Every way to a food: search, a barcode, what you had before, your own foods and your recipes. */
export function FoodPage({ title, back, recipe }: Props) {
  const theme = useTheme();
  // With large text, the title and the meal don't fit next to each other.
  const isTall = isLarge(useZoom());
  const keep = useKeepProduct();
  const logFood = useLogFood();
  const { mealId, logged } = useLogTarget();
  const [text, setText] = useState('');
  const [kind, setKind] = useState<Kind>('recent');
  const [expanded, setExpanded] = useState<string[]>([]);
  // After a food from the search is logged, the next one starts with an empty box.
  const [seen, setSeen] = useState(logged);
  if (seen !== logged) {
    setSeen(logged);
    setText('');
  }
  const search = useDeferredValue(text.trim());
  const into = recipe === undefined ? {} : { recipe };

  const { count, all, foods } = useQuery(
    ({ db, ref }) => {
      // A dish can't be an ingredient of itself.
      const fits = ({ id }: FoodResult) => recipe === undefined || canGoIn(db, id, recipe);
      return {
        count: foodCount(ref),
        all: (search
          ? searchOwnFoods(db, search)
          : kind === 'recent'
            ? recentFoods(db)
            : kind === 'favorite'
              ? favoriteFoods(db)
              : ownFoods(db, kind)
        ).filter(fits),
        foods: search ? searchFoods(ref, search, most) : [],
      };
    },
    [search, kind, recipe],
  );
  const own = useSteadyOrder(all, search || kind);
  const found = useProductSearch(search, most);
  const products = found?.filter(({ barcode }) => !own.some((food) => food.barcode === barcode)) ?? [];
  const isLooking = found === null && search.length >= 3;

  let sections: Section[] = [{ key: 'own', title: '', unit: 'kcal', data: own, hidden: 0 }];
  if (search) {
    const groups = [
      { key: 'own', title: 'Yours', unit: 'kcal', all: own },
      { key: 'foods', title: 'Foods', unit: 'kcal per 100 g', all: foods },
      { key: 'products', title: 'Packaged food', unit: 'kcal', all: products },
    ].filter(({ all }) => all.length > 0);
    sections = groups.map(({ all, ...group }) => {
      const showAll = (groups.length === 1 && !isLooking) || expanded.includes(`${group.key} ${search}`);
      const data = showAll ? all : all.slice(0, first);
      return { ...group, data, hidden: all.length - data.length };
    });
  }
  const isEmpty = sections.every(({ data }) => data.length === 0);
  const canEdit = search === '' && (kind === 'custom' || kind === 'recipe');
  /** One tap logs what you had last time. In a recipe, that isn't how much goes in. */
  const canAdd = recipe === undefined && !canEdit;

  async function pick(food: FoodResult) {
    // Packaged food is copied from the list first, like any food that gets logged.
    const id = food.id.startsWith('product:') ? await keep(food.barcode!) : food.id;
    openPage({ pathname: '/amount', params: { food: id, ...into } });
  }
  const typeIn = () => openPage({ pathname: '/food-form', params: { ...(search && { name: search }), ...into } });

  let empty = {
    recent: `Search ${showNumber(count)} foods, or scan a barcode. What you log will show up here.`,
    favorite: 'Tap the star where you pick an amount, and the food is always here.',
    custom: 'Type in a label once, and the food is here from then on. Scanning its barcode finds it too.',
    recipe: 'Add up the ingredients once, weigh the finished dish, and log your plate in grams.',
  }[kind];
  if (search) empty = `Nothing matches “${search}”. Try one plain word, such as “bread” or “yogurt”.`;
  if (count === 0) {
    empty =
      'The food list isn’t built yet. On your computer, run “npm run foods” in the project folder, then reload the app.';
  }

  return (
    <Page
      scroll={false}
      header={
        <>
          <Header title={title} back={back}>
            {recipe === undefined && !isTall && <MealButton />}
          </Header>
          {recipe === undefined && isTall && <MealButton />}
          <View style={styles.top}>
            <View style={styles.grow}>
              <SearchBox label="Search foods" value={text} onChange={setText} />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Scan a barcode"
              onPress={() => openPage({ pathname: '/scan', params: into })}
              style={({ pressed }) => [styles.scan, { backgroundColor: theme.ink }, pressed && styles.pressed]}>
              <Ionicons name="barcode-outline" size={28} color={theme.ground} />
            </Pressable>
          </View>
          {search === '' && <Segments options={kinds} value={kind} onChange={setKind} />}
        </>
      }>
      <SectionList
        sections={sections}
        keyExtractor={(food) => food.id}
        renderItem={({ item, section }) => (
          <FoodRow
            food={item}
            // USDA's plain foods are all for 100 g, which their heading says already.
            showPer={section.key !== 'foods'}
            onPress={() => pick(item)}
            onAdd={canAdd && item.usual ? () => logFood(item, item.usual!, mealId) : undefined}
            onEdit={
              !canEdit
                ? undefined
                : () =>
                    kind === 'recipe'
                      ? openPage({ pathname: '/recipe/[id]', params: { id: item.id } })
                      : openPage({ pathname: '/food-form', params: { food: item.id } })
            }
          />
        )}
        ItemSeparatorComponent={Rule}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          !canEdit ? undefined : (
            <Button
              look="plain"
              icon="add"
              label={kind === 'recipe' ? 'New recipe' : 'Type in a label'}
              onPress={kind === 'recipe' ? () => openPage({ pathname: '/name', params: { of: 'new-recipe' } }) : typeIn}
            />
          )
        }
        renderSectionHeader={({ section }) =>
          section.data.length === 0 ? null : (
            <View style={[styles.heading, (canEdit || (canAdd && section.key === 'own')) && styles.besideButton]}>
              <Txt kind="small" quiet style={styles.grow}>
                {section.title}
              </Txt>
              <Txt kind="small" quiet>
                {section.unit}
              </Txt>
            </View>
          )
        }
        renderSectionFooter={({ section }) =>
          section.hidden > 0 ? (
            <Button
              look="plain"
              label={`Show ${section.hidden} more`}
              accessibilityHint={section.title}
              onPress={() => setExpanded([...expanded, `${section.key} ${search}`])}
            />
          ) : search !== '' && section.data.length >= most ? (
            <Txt kind="small" quiet style={styles.end}>
              These are the best {most} matches. Another word narrows it down.
            </Txt>
          ) : null
        }
        ListFooterComponent={
          <View style={styles.footer}>
            {isLooking ? (
              <Txt quiet>Looking through packaged food…</Txt>
            ) : (
              <>
                {isEmpty && <Txt quiet>{empty}</Txt>}
                {search !== '' && (
                  <Button look="plain" icon="create-outline" label="Type in a label" onPress={typeIn} />
                )}
              </>
            )}
          </View>
        }
      />
    </Page>
  );
}

type RowProps = {
  food: FoodResult;
  showPer: boolean;
  onPress: () => void;
  onAdd?: () => void;
  onEdit?: () => void;
};

function FoodRow({ food, showPer, onPress, onAdd, onEdit }: RowProps) {
  const detail = [food.detail, showPer && food.per].filter(Boolean).join(', ');
  const kcal = food.kcal === null ? 'calories unknown' : `${showNumber(food.kcal)} calories`;
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[food.name, detail, showPer ? kcal : `${kcal} in 100 g`].filter(Boolean).join(', ')}
        accessibilityHint={onAdd && 'Opens it, so you can change how much'}
        onPress={onPress}
        style={({ pressed }) => [styles.food, pressed && styles.pressed]}>
        <View style={styles.grow}>
          <Txt>{food.name}</Txt>
          {detail !== '' && (
            <Txt kind="small" quiet>
              {detail}
            </Txt>
          )}
        </View>
        <Txt style={styles.number}>{food.kcal === null ? '–' : showNumber(food.kcal)}</Txt>
      </Pressable>
      {onAdd && <IconButton label={`Add ${food.per} of ${food.name}`} icon="add" onPress={onAdd} />}
      {onEdit && <IconButton label={`Change ${food.name}`} icon="create-outline" onPress={onEdit} />}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  scan: {
    width: 48,
    height: 48,
    marginTop: 4,
    marginBottom: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Room to scroll the last food clear of the line that says what was just added.
  list: { paddingHorizontal: gutter, paddingBottom: 96 },
  heading: { flexDirection: 'row', paddingTop: 12, paddingBottom: 6 },
  // Keeps the heading above the numbers, which have a plus or a pencil next to them.
  besideButton: { paddingRight: 48 },
  end: { paddingVertical: 10 },
  footer: { paddingTop: 12, gap: 8 },
  grow: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  food: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  number: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.6 },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { Pressable, SectionList, StyleSheet, View } from 'react-native';

import { FoodRow } from '@/components/food-row';
import { MealButton } from '@/components/meal-button';
import { SearchBox, useTopOfList } from '@/components/search-box';
import { Button, Header, Page, Rule, Segments, Txt } from '@/components/ui';
import { findFoods } from '@/db/food-search';
import { favoriteFoods, foodCount, type FoodResult, ownFoods, recentFoods, searchOwnFoods } from '@/db/foods';
import { canGoIn } from '@/db/recipes';
import { isRow } from '@/lib/is-row';
import { showNumber } from '@/lib/numbers';
import { barcodeOf } from '@/lib/open-food-facts';
import { openPage } from '@/lib/open-page';
import { useListQuery } from '@/state/database';
import { useLogFood } from '@/state/log-food';
import { useLogTarget } from '@/state/log-target';
import { useKeepOnline, useKeepProduct, useOnlineSearch, useProductSearch } from '@/state/products';
import { say } from '@/state/toast';
import { gutter, isLarge, useTheme, useZoom } from '@/theme';

type Kind = 'recent' | 'favorite' | 'custom' | 'recipe';
const kinds: { value: Kind; label: string }[] = [
  { value: 'recent', label: 'Recent' },
  { value: 'favorite', label: 'Favorites' },
  { value: 'custom', label: 'My foods' },
  { value: 'recipe', label: 'Recipes' },
];

type Section = {
  key: 'own' | 'foods' | 'kinds' | 'products' | 'online';
  /** Says where the food is from. */
  title: string;
  /** What the numbers on the right are. */
  unit: string;
  data: FoodResult[];
  /** How many more there are. */
  hidden: number;
};
/** While searching, each kind of food shows its best matches first, so all of them are in view. */
const first = 6;
/** Fewer when it's a guess, so brands and restaurants aren't far down. */
const firstOfGuess = 3;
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
  /** Opens with the keyboard up, ready to search. */
  typing?: boolean;
};

/** Every way to a food: search, a barcode, what you had before, your own foods and your recipes. */
export function FoodPage({ title, back, recipe, typing }: Props) {
  const theme = useTheme();
  // With large text, the title and the meal don't fit next to each other.
  const isTall = isLarge(useZoom());
  const keep = useKeepProduct();
  const keepOnline = useKeepOnline();
  const logFood = useLogFood();
  const { mealId, logged } = useLogTarget();
  const [text, setText] = useState('');
  const [kind, setKind] = useState<Kind>('recent');
  /** Which lists were opened, each for one search. */
  const [expanded, setExpanded] = useState<string[]>([]);
  // After a food from the search is logged, the next one starts with an empty box.
  const [seen, setSeen] = useState(logged);
  if (seen !== logged) {
    setSeen(logged);
    setText('');
  }
  const search = useDeferredValue(text.trim());
  const into = recipe === undefined ? {} : { recipe };
  const list = useTopOfList(search || kind);

  const { count, all, found } = useListQuery(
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
        found: findFoods(db, ref, search, most),
      };
    },
    [search, kind, recipe],
  );
  const own = useSteadyOrder(all, search || kind);
  const isOpen = (list: string) => expanded.includes(`${list} ${search}`);
  const open = (list: string) => setExpanded([...expanded, `${list} ${search}`]);

  // Your own food by that name beats a guess at what was meant.
  const { foods, kinds: others, guess } = own.length > 0 && found.guess ? { foods: [], kinds: [], guess: null } : found;
  // An everyday food that fits is the answer. Brands and the rest of USDA's list are for when there's none,
  // or when someone asks for them.
  const isCovered = foods.length > 0 && guess === null;
  const brandsFor = search !== '' && (!isCovered || isOpen('brands')) ? search : '';
  const packaged = useProductSearch(brandsFor, most);
  const products = packaged?.filter(({ code }) => !own.some((food) => food.code === code)) ?? [];
  const { answer, isOn, tryAgain } = useOnlineSearch(brandsFor, found.guess, isOpen('brands'));
  const matches = answer?.status === 'found' ? answer.matches : [];
  const online = matches
    .filter(({ code }) => ![...own, ...products].some((food) => food.code === code))
    .map(({ code, name, brand, kcal, per }): FoodResult => ({ id: `online:${code}`, name, detail: brand, kcal, per }));
  const isLooking = packaged === null && brandsFor.length >= 3;

  let sections: Section[] = [{ key: 'own', title: '', unit: 'kcal', data: own, hidden: 0 }];
  if (search) {
    const per100 = 'kcal per 100 g';
    const groups = (
      [
        { key: 'own', title: 'Yours', unit: 'kcal', all: own },
        { key: 'foods', title: 'From USDA', unit: per100, all: foods.length > 0 ? foods : others },
        {
          key: 'kinds',
          title: 'More kinds from USDA',
          unit: per100,
          all: foods.length > 0 && isOpen('kinds') ? others : [],
        },
        { key: 'products', title: 'Packaged food from USDA', unit: 'kcal', all: products },
        { key: 'online', title: 'From Open Food Facts', unit: 'kcal', all: online },
      ] as const
    ).filter(({ all }) => all.length > 0);
    sections = groups.map(({ all, ...group }) => {
      const isAll = group.key === 'kinds' || (groups.length === 1 && !isLooking) || isOpen(group.key);
      const data = isAll ? all : all.slice(0, group.key === 'foods' && guess?.brand ? firstOfGuess : first);
      return { ...group, data, hidden: all.length - data.length };
    });
  }
  const isEmpty = sections.every(({ data }) => data.length === 0);
  const canEdit = search === '' && (kind === 'custom' || kind === 'recipe');
  /** One tap logs what you had last time. In a recipe, that isn't how much goes in. */
  const canAdd = (food: FoodResult) => recipe === undefined && (!canEdit || food.isApart);

  async function pick(food: FoodResult) {
    const match = matches.find(({ code }) => food.id === `online:${code}`);
    if (match?.food === null) {
      // Someone added it without its calories, so they have to come from the label.
      say('Open Food Facts has no calories for it. Type them in once.');
      const { name, brand, code } = match;
      const label = { name, brand: brand ?? '', barcode: barcodeOf(code) ?? '' };
      return openPage({ pathname: '/food-form', params: { ...label, ...into } });
    }
    // What's logged one by one has a page to pick from. In a recipe, it's an ingredient like any other.
    if (food.isApart && recipe === undefined) {
      return openPage({ pathname: '/pick-foods', params: { recipe: food.id } });
    }
    // Food from a list is copied first, like any food that gets logged.
    const id = match?.food ? keepOnline(match.food) : food.id.startsWith('product:') ? await keep(food.code!) : food.id;
    openPage({ pathname: '/amount', params: { food: id, ...into } });
  }
  const typeIn = () => openPage({ pathname: '/food-form', params: { ...(search && { name: search }), ...into } });

  let empty = {
    recent: `Search ${showNumber(count)} foods, or scan a barcode. What you log will show up here.`,
    favorite: 'Tap the star where you pick an amount, and the food is always here.',
    custom: 'Type in a label once, and the food is here from then on. Scanning its barcode finds it too.',
    recipe:
      'Add up the ingredients once, weigh the finished dish, and log your plate in grams. Or save foods you often have together, and log them with one tap.',
  }[kind];
  if (search) empty = `Nothing matches “${search}”. You can type in its label, and it’s here from then on.`;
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
              <SearchBox label="Search foods" value={text} onChange={setText} autoFocus={typing} />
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
        ref={list}
        sections={sections}
        keyExtractor={(food) => food.id}
        renderItem={({ item, section }) =>
          isRow(item) ? (
            <FoodRow
              food={item}
              // USDA's plain foods are all for 100 g, which their heading says already.
              showPer={section.key !== 'foods' && section.key !== 'kinds'}
              // The other headings name one source. Yours can be from any of them.
              showSource={search !== '' && section.key === 'own'}
              onPress={() => pick(item)}
              onAdd={canAdd(item) && item.usual ? () => logFood(item, item.usual!, mealId) : undefined}
              onEdit={
                !canEdit || canAdd(item)
                  ? undefined
                  : () =>
                      kind === 'recipe'
                        ? openPage({ pathname: '/recipe/[id]', params: { id: item.id } })
                        : openPage({ pathname: '/food-form', params: { food: item.id } })
              }
            />
          ) : null
        }
        ItemSeparatorComponent={Rule}
        // Stays in view, so it's always clear where a food is from.
        stickySectionHeadersEnabled={search !== ''}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          !canEdit ? (
            guess === null || foods.length + others.length === 0 ? undefined : (
              <Txt quiet style={styles.end}>
                Nothing here is called “{search}”, so this is “{guess.food}”.
              </Txt>
            )
          ) : (
            <View>
              <Button
                look="plain"
                icon="add"
                label={kind === 'recipe' ? 'New recipe' : 'Type in a label'}
                onPress={
                  kind === 'recipe' ? () => openPage({ pathname: '/name', params: { of: 'new-recipe' } }) : typeIn
                }
              />
              {kind === 'recipe' && (
                <Button
                  look="plain"
                  icon="globe-outline"
                  label="Recipe from the web"
                  onPress={() => openPage('/import-recipe')}
                />
              )}
            </View>
          )
        }
        renderSectionHeader={({ section }) =>
          section.data.length === 0 ? null : (
            <View
              style={[
                styles.heading,
                { backgroundColor: theme.ground },
                (canEdit || (recipe === undefined && section.key === 'own')) && styles.besideButton,
              ]}>
              <Txt kind="small" heading={section.title !== ''} style={styles.source}>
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
              onPress={() => open(section.key)}
            />
          ) : section.key === 'foods' && foods.length > 0 && others.length > 0 && !isOpen('kinds') ? (
            <Button
              look="plain"
              label={
                others.length < most
                  ? `Show ${others.length} more ${others.length === 1 ? 'kind' : 'kinds'}`
                  : 'Show more kinds'
              }
              onPress={() => open('kinds')}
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
            ) : answer?.status === 'asking' ? (
              <Txt quiet>Searching Open Food Facts…</Txt>
            ) : (
              <>
                {isEmpty && <Txt quiet>{empty}</Txt>}
                {isEmpty && search === '' && kind === 'recent' && recipe === undefined && (
                  <Button look="outlined" label="Import from Cronometer" onPress={() => openPage('/import-food')} />
                )}
                {answer !== null && answer.status !== 'found' && (
                  <>
                    <Txt quiet>
                      {answer.status === 'offline'
                        ? 'There’s no connection, so Open Food Facts wasn’t searched.'
                        : 'Open Food Facts didn’t answer. Try again in a minute.'}
                    </Txt>
                    <Button look="plain" icon="refresh" label="Try again" onPress={tryAgain} />
                  </>
                )}
              </>
            )}
            {search !== '' && brandsFor === '' && (
              <Button
                look="plain"
                icon="search"
                label={isOn ? 'Search brands and restaurants' : 'Search packaged food'}
                onPress={() => open('brands')}
              />
            )}
            {search !== '' && <Button look="plain" icon="create-outline" label="Type in a label" onPress={typeIn} />}
          </View>
        }
      />
    </Page>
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
  source: { flex: 1, fontWeight: '700' },
  // Keeps the heading above the numbers, which have a plus or a pencil next to them.
  besideButton: { paddingRight: 48 },
  end: { paddingVertical: 10 },
  footer: { paddingTop: 12, gap: 8 },
  grow: { flex: 1 },
  pressed: { opacity: 0.6 },
});

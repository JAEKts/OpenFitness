import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { Pressable, SectionList, StyleSheet, View } from 'react-native';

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
import { useQuery } from '@/state/database';
import { useKeepProduct, useProductSearch } from '@/state/products';
import { gutter, useTheme } from '@/theme';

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

type Props = {
  title: string;
  /** Where the food goes, such as "Lunch". */
  note?: string;
  back?: boolean;
  /** The recipe that gets it. Without one, it goes in the diary. */
  recipe?: string;
};

/** Every way to a food: search, a barcode, what you had before, your own foods and your recipes. */
export function FoodPage({ title, note, back, recipe }: Props) {
  const theme = useTheme();
  const keep = useKeepProduct();
  const [text, setText] = useState('');
  const [kind, setKind] = useState<Kind>('recent');
  const [expanded, setExpanded] = useState<string[]>([]);
  const search = useDeferredValue(text.trim());
  const into = recipe === undefined ? {} : { recipe };

  const { count, own, foods } = useQuery(
    ({ db, ref }) => {
      // A dish can't be an ingredient of itself.
      const fits = ({ id }: FoodResult) => recipe === undefined || canGoIn(db, id, recipe);
      return {
        count: foodCount(ref),
        own: (search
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

  async function pick(food: FoodResult) {
    // Packaged food is copied from the list first, like any food that gets logged.
    const id = food.id.startsWith('product:') ? await keep(food.barcode!) : food.id;
    router.push({ pathname: '/amount', params: { food: id, ...into } });
  }
  const typeIn = () => router.push({ pathname: '/food-form', params: { ...(search && { name: search }), ...into } });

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
            {note !== undefined && <Txt quiet>{note}</Txt>}
          </Header>
          <View style={styles.top}>
            <View style={styles.grow}>
              <SearchBox label="Search foods" value={text} onChange={setText} />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Scan a barcode"
              onPress={() => router.push({ pathname: '/scan', params: into })}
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
            onEdit={
              !canEdit
                ? undefined
                : () =>
                    kind === 'recipe'
                      ? router.push({ pathname: '/recipe/[id]', params: { id: item.id } })
                      : router.push({ pathname: '/food-form', params: { food: item.id } })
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
              onPress={
                kind === 'recipe' ? () => router.push({ pathname: '/name', params: { of: 'new-recipe' } }) : typeIn
              }
            />
          )
        }
        renderSectionHeader={({ section }) =>
          section.data.length === 0 ? null : (
            <View style={[styles.heading, canEdit && styles.besideEdit]}>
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

type RowProps = { food: FoodResult; showPer: boolean; onPress: () => void; onEdit?: () => void };

function FoodRow({ food, showPer, onPress, onEdit }: RowProps) {
  const detail = [food.detail, showPer && food.per].filter(Boolean).join(', ');
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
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
  list: { paddingHorizontal: gutter, paddingBottom: 32 },
  heading: { flexDirection: 'row', paddingTop: 12, paddingBottom: 6 },
  // Keeps the heading above the numbers, which have a pencil next to them.
  besideEdit: { paddingRight: 44 },
  end: { paddingVertical: 10 },
  footer: { paddingTop: 12, gap: 8 },
  grow: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  food: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  number: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.6 },
});

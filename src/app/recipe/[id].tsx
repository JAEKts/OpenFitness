import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, type TextInputInstance, View } from 'react-native';

import { MacroRow } from '@/components/macro-row';
import { MenuRow } from '@/components/menu-row';
import { NumberBox } from '@/components/number-box';
import { Sheet } from '@/components/sheet';
import { Big, Button, CheckRow, Header, IconButton, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { addTotals } from '@/db/diary';
import { getFood, scaleMacros } from '@/db/foods';
import { removeFood } from '@/db/own-foods';
import { getNetCarbs } from '@/db/profile';
import { getRecipe, type Ingredient, setApart, setCookedWeight, setServings } from '@/db/recipes';
import { today } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { amountText } from '@/lib/portions';
import { useQuery, useSave } from '@/state/database';

/** What goes in a dish, and what it weighs when it's done. Everything saves as you type. */
export default function RecipePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const save = useSave();
  const [asking, setAsking] = useState<'options' | 'delete' | null>(null);
  const weightBox = useRef<TextInputInstance>(null);
  const { recipe, food, net } = useQuery(
    ({ db, ref }) => {
      const recipe = getRecipe(db, id); // its newest version, whichever one this page was opened with
      return { recipe, food: recipe && getFood(db, ref, recipe.id), net: getNetCarbs(db) };
    },
    [id],
  );
  const close = () => setAsking(null);

  if (!recipe || !food) {
    return (
      <Page header={<Header back title="Recipe" />}>
        <Txt>This recipe was deleted.</Txt>
      </Page>
    );
  }

  const { ingredients, servings, cookedWeight, rawWeight, isApart, address } = recipe;
  const serving = food.portions[0]!;
  const macros = scaleMacros(food.per100, serving.amount);
  const totals = addTotals([macros], net);
  const weight = (grams: number) => `${showNumber(grams)} g`;

  return (
    <Page
      header={
        <Header back title={recipe.name}>
          <IconButton label="Recipe options" icon="ellipsis-horizontal" onPress={() => setAsking('options')} />
        </Header>
      }>
      {ingredients.length === 0 ? (
        <Txt quiet>
          Add everything that goes in, with how much of it. Weigh it raw or dry, the way you pick it from the list.
        </Txt>
      ) : (
        <>
          <View accessible style={styles.energy}>
            <Big size={40}>
              {macros.kcal === null ? '–' : showNumber(macros.kcal)}
              {totals.kcal.atLeast && '+'}
            </Big>
            <Txt quiet>
              {isApart
                ? 'kcal together'
                : `kcal in a serving${food.unit === 'g' ? ` of ${weight(serving.amount)}` : ''}`}
            </Txt>
          </View>
          <MacroRow totals={totals} net={net} />
        </>
      )}

      <View style={styles.section}>
        {ingredients.map((ingredient) => (
          <IngredientRow key={ingredient.id} ingredient={ingredient} />
        ))}
        <Button
          icon="add"
          label={isApart ? 'Add a food' : 'Add an ingredient'}
          look={ingredients.length === 0 ? 'filled' : 'outlined'}
          onPress={() => openPage({ pathname: '/add-ingredient', params: { recipe: recipe.id } })}
        />
      </View>

      {address && (
        <>
          <Rule />
          <LinkRow
            label="How it’s made"
            detail={/^https:\/\/(?:www\.)?([^/?#]+)/.exec(address)?.[1]}
            onPress={() => Linking.openURL(address)}
          />
        </>
      )}
      <Rule />
      <CheckRow
        label="Log each food by itself"
        detail="For what you often have together, but don’t mix into one dish"
        checked={isApart}
        onChange={(on) => save(({ db }) => setApart(db, id, on, today()))}
      />
      {ingredients.length > 0 && isApart && (
        <Button
          label="Log these foods"
          onPress={() => openPage({ pathname: '/pick-foods', params: { recipe: recipe.id } })}
        />
      )}
      {ingredients.length > 0 && !isApart && (
        <>
          <Rule />
          <View style={styles.section}>
            <View style={styles.line}>
              <Txt style={styles.grow}>Servings it makes</Txt>
              <NumberBox
                label="Servings it makes"
                value={servings}
                onChange={(value) =>
                  value !== null && value > 0 && save(({ db }) => setServings(db, id, value, today()))
                }
                onNext={() => weightBox.current?.focus()}
                style={styles.box}
              />
              <View style={styles.unit} />
            </View>
            <View style={styles.line}>
              <Txt style={styles.grow}>Weight when it’s done</Txt>
              <NumberBox
                ref={weightBox}
                label="Weight when it’s done, in grams"
                value={cookedWeight}
                hint={rawWeight}
                onChange={(value) =>
                  value !== null && value > 0 && save(({ db }) => setCookedWeight(db, id, value, today()))
                }
                onLeftEmpty={() => save(({ db }) => setCookedWeight(db, id, null, today()))}
                style={styles.box}
              />
              <Txt aria-hidden quiet style={styles.unit}>
                g
              </Txt>
            </View>
            <Txt quiet>
              {cookedWeight === null
                ? rawWeight === null
                  ? 'Weigh the finished dish without its pan, and you can log a portion in grams. Not everything in it has a known weight.'
                  : `Everything in it weighs ${weight(rawWeight)}. Cooking changes that, so weigh the finished dish without its pan. Then a portion in grams comes out right.`
                : `100 g of it has ${showNumber(food.per100.kcal ?? 0)} kcal.${rawWeight === null ? '' : ` What went in weighed ${weight(rawWeight)}.`}`}
            </Txt>
          </View>
          <Button
            label="Log a portion"
            onPress={() => openPage({ pathname: '/amount', params: { food: recipe.id } })}
          />
        </>
      )}

      <Sheet open={asking === 'options'} onClose={close} title={recipe.name}>
        <MenuRow
          icon="create-outline"
          label="Rename"
          onPress={() => {
            close();
            openPage({ pathname: '/name', params: { of: 'recipe', id: recipe.id } });
          }}
        />
        <MenuRow icon="trash-outline" label="Delete recipe" onPress={() => setAsking('delete')} />
      </Sheet>
      <Sheet
        open={asking === 'delete'}
        onClose={close}
        title={`Delete ${recipe.name}?`}
        text="Days you’ve already logged it on keep it.">
        <Button
          icon="trash-outline"
          label="Delete recipe"
          onPress={() => {
            close();
            goBack();
            save(({ db }) => removeFood(db, recipe.id));
          }}
        />
        <Button look="outlined" label="Keep it" onPress={close} />
      </Sheet>
    </Page>
  );
}

function IngredientRow({ ingredient }: { ingredient: Ingredient }) {
  const { id, name, brand, portion, quantity, amount, unit, kcal } = ingredient;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => openPage({ pathname: '/amount', params: { item: id } })}
      style={({ pressed }) => [styles.line, styles.ingredient, pressed && styles.pressed]}>
      <View style={styles.grow}>
        <Txt>{name}</Txt>
        <Txt kind="small" quiet>
          {[brand, amountText(portion, quantity, amount, unit)].filter(Boolean).join(', ')}
        </Txt>
      </View>
      <Txt style={styles.number}>{kcal === null ? '–' : showNumber(kcal)}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  energy: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8, marginBottom: 8 },
  section: { gap: 10, paddingVertical: 18 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ingredient: { minHeight: 48, paddingVertical: 4 },
  grow: { flex: 1 },
  number: { fontVariant: ['tabular-nums'] },
  box: { width: 110 },
  unit: { minWidth: 20 },
  pressed: { opacity: 0.6 },
});

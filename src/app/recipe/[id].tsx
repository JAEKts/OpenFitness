import { unbroken } from '@/lib/text';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, StyleSheet, type TextInputInstance, View } from 'react-native';

import { Empty } from '@/components/art';
import { Card, Rows } from '@/components/card';
import { Tap, wide } from '@/components/tap';
import { MacroRow } from '@/components/macro-row';
import { MenuRow } from '@/components/menu-row';
import { NumberBox } from '@/components/number-box';
import { Sheet } from '@/components/sheet';
import { Big, big, Button, FieldRow, Header, IconButton, LinkRow, Page, SwitchRow, Txt } from '@/components/ui';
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
import { between } from '@/theme';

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
        <Empty
          art="pot"
          title="Nothing in it yet"
          text="Add everything that goes in, with how much of it. Weigh it raw or dry, the way you pick it from the list."
        />
      ) : (
        <>
          <View accessible style={styles.energy}>
            <Big size={big.number}>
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

      <View style={styles.list}>
        <Rows>
          {ingredients.map((ingredient) => (
            <IngredientRow key={ingredient.id} ingredient={ingredient} />
          ))}
        </Rows>
        <Button
          icon="add"
          label={isApart ? 'Add a food' : 'Add an ingredient'}
          look={ingredients.length === 0 ? 'filled' : 'tonal'}
          onPress={() => openPage({ pathname: '/add-ingredient', params: { recipe: recipe.id } })}
        />
      </View>

      <Rows>
        {address && (
          <LinkRow
            leaves
            label="How it’s made"
            detail={/^https:\/\/(?:www\.)?([^/?#]+)/.exec(address)?.[1]}
            onPress={() => Linking.openURL(address)}
          />
        )}
        <SwitchRow
          label="Log each food by itself"
          detail="For what you often have together, but don’t mix into one dish"
          checked={isApart}
          onChange={(on) => save(({ db }) => setApart(db, id, on, today()))}
        />
      </Rows>
      {ingredients.length > 0 && isApart && (
        <Button
          label="Log these foods"
          onPress={() => openPage({ pathname: '/pick-foods', params: { recipe: recipe.id } })}
        />
      )}
      {ingredients.length > 0 && !isApart && (
        <>
          <Card>
            <FieldRow label="Servings it makes">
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
            </FieldRow>
            <FieldRow label="Weight when it’s done">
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
            </FieldRow>
            <Txt kind="small" quiet>
              {cookedWeight === null
                ? rawWeight === null
                  ? 'Weigh the finished dish without its pan, and you can log a portion in grams. Not everything in it has a known weight.'
                  : `Everything in it weighs ${weight(rawWeight)}. Cooking changes that, so weigh the finished dish without its pan. Then a portion in grams comes out right.`
                : `100 g of it has ${showNumber(food.per100.kcal ?? 0)} kcal.${rawWeight === null ? '' : ` What went in weighed ${unbroken(weight(rawWeight))}.`}`}
            </Txt>
          </Card>
          <Button
            label="Log a portion"
            onPress={() => openPage({ pathname: '/amount', params: { food: recipe.id } })}
          />
        </>
      )}

      <Sheet open={asking === 'options'} onClose={close} title={recipe.name}>
        <View>
          <MenuRow
            icon="create-outline"
            label="Rename"
            onPress={() => {
              close();
              openPage({ pathname: '/name', params: { of: 'recipe', id: recipe.id } });
            }}
          />
          <MenuRow icon="trash-outline" label="Delete recipe" onPress={() => setAsking('delete')} />
        </View>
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
        <Button look="tonal" label="Keep it" onPress={close} />
      </Sheet>
    </Page>
  );
}

function IngredientRow({ ingredient }: { ingredient: Ingredient }) {
  const { id, name, brand, portion, quantity, amount, unit, kcal } = ingredient;
  return (
    <Tap
      accessibilityRole="button"
      onPress={() => openPage({ pathname: '/amount', params: { item: id } })}
      style={[wide, styles.ingredient]}>
      <View style={styles.grow}>
        <Txt>{name}</Txt>
        <Txt kind="small" quiet>
          {[brand, amountText(portion, quantity, amount, unit)].filter(Boolean).join(', ')}
        </Txt>
      </View>
      <Txt style={styles.number}>{kcal === null ? '–' : showNumber(kcal)}</Txt>
    </Tap>
  );
}

const styles = StyleSheet.create({
  energy: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  list: { gap: between, paddingVertical: 16 },
  ingredient: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, paddingVertical: 8 },
  grow: { flex: 1 },
  number: { fontVariant: ['tabular-nums'] },
  box: { width: 96 },
  unit: { minWidth: 16 },
});

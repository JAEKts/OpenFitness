import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { NutrientRow, showNutrient } from '@/components/nutrient-row';
import { RichRow } from '@/components/rich-row';
import { Sheet } from '@/components/sheet';
import { CheckRow, Header, Page, Rule, Txt } from '@/components/ui';
import { allNutrients, dayNeeds, daysToAverage, foodsRichIn, nutrientsOn } from '@/db/nutrients';
import { today } from '@/lib/dates';
import { nutrientParts } from '@/lib/nutrient-names';
import { useQuery } from '@/state/database';

const protein = 203;
/** Calories, carbs and fat are in everything, and nobody looks for more sugar or salt. */
const leftOut = [208, 205, 204];

/** Everyday foods with a lot of a nutrient. It starts with the one that you got the least of in the last week. */
export default function Rich() {
  const params = useLocalSearchParams<{ code?: string }>();
  const [picked, setPicked] = useState(params.code === undefined ? null : Number(params.code));
  const [isPicking, setPicking] = useState(false);
  const { choices, nutrient, total, need, foods } = useQuery(
    ({ db, ref }) => {
      const needs = dayNeeds(db, today());
      const names = new Map(allNutrients(db).map((one) => [one.code, one]));
      const choices = nutrientParts
        .flatMap(({ codes }) => codes)
        .filter((code) => (needs.get(code)?.min || code === protein) && !leftOut.includes(code) && names.has(code))
        .map((code) => names.get(code)!);
      const days = daysToAverage(db, today(), 7);
      const totals = days.length === 0 ? new Map<number, never>() : nutrientsOn(db, days);
      // One that some foods don't list could be fine, so it isn't what to start with.
      const share = (code: number) => {
        const total = totals.get(code);
        return total && !total.atLeast ? total.amount / needs.get(code)!.min! : 1;
      };
      const short = choices
        .map(({ code }) => code)
        .filter((code) => share(code) < 0.9)
        .sort((a, b) => share(a) - share(b))[0];
      const code = picked ?? short ?? protein;
      return {
        choices,
        nutrient: names.get(code),
        total: totals.get(code),
        need: needs.get(code),
        // A tenth of what you need is worth mentioning.
        foods: foodsRichIn(ref, code, (needs.get(code)?.min ?? 10) / 10, 40),
      };
    },
    [picked],
  );
  if (!nutrient) return <Page header={<Header back title="High in a nutrient" />}>{null}</Page>;

  const { name, unit, code } = nutrient;
  return (
    <Page
      header={
        <Header
          back
          title={`High in ${name.charAt(0).toLowerCase()}${name.slice(1)}`}
          titleHint="Picks another nutrient"
          onTitle={() => setPicking(true)}
        />
      }>
      {total && need && (
        <NutrientRow nutrient={{ ...nutrient, name: 'You, a day this week' }} total={total} need={need} />
      )}
      <Txt quiet style={styles.about}>
        Everyday foods with the most for their calories:
      </Txt>
      {foods.map((food, i) => (
        <View key={food.id}>
          {i > 0 && <Rule />}
          <RichRow food={food} amount={showNutrient(food.amount, unit)} />
        </View>
      ))}
      {foods.length === 0 && <Txt>No everyday food has much of it.</Txt>}
      <Sheet open={isPicking} onClose={() => setPicking(false)} title="High in what?">
        <View accessibilityRole="radiogroup">
          {choices.map((one) => (
            <CheckRow
              key={one.code}
              oneOf
              label={one.name}
              checked={one.code === code}
              onChange={() => {
                setPicked(one.code);
                setPicking(false);
              }}
            />
          ))}
        </View>
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({ about: { paddingTop: 8, paddingBottom: 4 } });

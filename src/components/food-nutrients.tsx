import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { showNutrient, spokenAmount } from '@/components/nutrient-row';
import { Section } from '@/components/section';
import { Button, Txt } from '@/components/ui';
import { allNutrients, dayNeeds, foodNutrients, type Nutrient } from '@/db/nutrients';
import type { Day } from '@/lib/dates';
import { placeOf } from '@/lib/nutrient-names';
import type { Need } from '@/lib/nutrient-needs';
import { pinned } from '@/lib/settings';
import { useQuery } from '@/state/database';
import { useSettings } from '@/state/settings';
import { useFits } from '@/theme';

/** Calories, protein, carbs and fat, which the top of the page has already. */
const onTop = [208, 203, 205, 204];
/** Fiber, sugars, added sugars, saturated fat and sodium, which are on every label. */
const first = [291, 269, 539, 606, 307];

/** What else is in an amount of a food, and how much of a day's need that is. */
export function FoodNutrients({ id, amount, day }: { id: string; amount: number; day: Day }) {
  const { onToday } = useSettings();
  const [showAll, setShowAll] = useState(false);
  const { all, per100, needs } = useQuery(
    ({ db, ref }) => ({ all: allNutrients(db), per100: foodNutrients(db, ref, id), needs: dayNeeds(db, day) }),
    [id, day],
  );
  /** Traces that would only say 0 are left out. */
  const listed = all.filter(({ code }) => !onTop.includes(code) && (per100.get(code)?.amount ?? 0) * amount >= 0.5);
  if (listed.length === 0) return null;

  const isShort = listed.length <= 6;
  const shown = listed
    .filter(({ code }) => showAll || isShort || first.includes(code) || pinned(onToday).includes(code))
    .sort((a, b) => placeOf(a.code) - placeOf(b.code));
  const hasShare = shown.some(({ code }) => needs.has(code));

  return (
    <Section title="What else is in it">
      <Card style={styles.list}>
        {shown.map((nutrient) => (
          <Line
            key={nutrient.code}
            nutrient={nutrient}
            amount={(per100.get(nutrient.code)!.amount * amount) / 100}
            atLeast={per100.get(nutrient.code)!.atLeast}
            need={needs.get(nutrient.code)}
          />
        ))}
      </Card>
      {hasShare && (
        <Txt kind="small" quiet>
          The percentages are of your target or limit for a day.
        </Txt>
      )}
      {shown.length < listed.length && (
        <Button look="plain" label={`Show all ${listed.length}`} onPress={() => setShowAll(true)} />
      )}
    </Section>
  );
}

type LineProps = { nutrient: Nutrient; amount: number; atLeast: boolean; need: Need | undefined };

function Line({ nutrient: { name, unit }, amount, atLeast, need }: LineProps) {
  const target = need?.min ?? need?.max;
  const share = target ? `${Math.round((100 * amount) / target)}%` : '';
  const has = `${showNutrient(amount, unit)}${atLeast ? '+' : ''}`;
  const isBeside = useFits(name, `${has} 1000%`);
  return (
    <View
      accessible
      accessibilityLabel={`${name}, ${spokenAmount(amount, unit)}${share && `, ${share} of a day`}`}
      style={styles.nutrient}>
      {!isBeside && <Txt>{name}</Txt>}
      <View style={styles.line}>
        {isBeside ? <Txt style={styles.grow}>{name}</Txt> : <View style={styles.grow} />}
        <Txt style={styles.number}>{has}</Txt>
        <Txt quiet style={styles.share}>
          {share}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 0 },
  nutrient: { paddingVertical: 8 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 16 },
  grow: { flex: 1 },
  number: { fontVariant: ['tabular-nums'], textAlign: 'right' },
  share: { fontVariant: ['tabular-nums'], textAlign: 'right', minWidth: 52 },
});

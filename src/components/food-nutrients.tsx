import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { showNutrient, spokenAmount } from '@/components/nutrient-row';
import { Button, Txt } from '@/components/ui';
import { allNutrients, dayNeeds, foodNutrients } from '@/db/nutrients';
import type { Day } from '@/lib/dates';
import { placeOf } from '@/lib/nutrient-names';
import { pinned } from '@/lib/settings';
import { useQuery } from '@/state/database';
import { useSettings } from '@/state/settings';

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
    <View style={styles.all}>
      <Txt kind="section" heading>
        What else is in it
      </Txt>
      <View>
        {shown.map(({ code, name, unit }) => {
          const has = per100.get(code)!;
          const value = (has.amount * amount) / 100;
          const need = needs.get(code);
          const target = need?.min ?? need?.max;
          const share = target ? `${Math.round((100 * value) / target)}%` : '';
          return (
            <View
              key={code}
              accessible
              accessibilityLabel={`${name}, ${spokenAmount(value, unit)}${share && `, ${share} of a day`}`}
              style={styles.line}>
              <Txt style={styles.grow}>{name}</Txt>
              <Txt style={styles.number}>
                {showNutrient(value, unit)}
                {has.atLeast && '+'}
              </Txt>
              <Txt quiet style={styles.share}>
                {share}
              </Txt>
            </View>
          );
        })}
      </View>
      {hasShare && <Txt quiet>The percentages are of your target or limit for a day.</Txt>}
      {shown.length < listed.length && (
        <Button look="plain" label={`Show all ${listed.length}`} onPress={() => setShowAll(true)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: 8, paddingTop: 24 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 7 },
  grow: { flex: 1 },
  number: { fontVariant: ['tabular-nums'], textAlign: 'right' },
  share: { fontVariant: ['tabular-nums'], textAlign: 'right', minWidth: 52 },
});

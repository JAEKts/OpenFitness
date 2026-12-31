import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { NutrientChart } from '@/components/charts';
import { NeedForm } from '@/components/need-form';
import { NutrientRow, showNutrient } from '@/components/nutrient-row';
import { Section } from '@/components/section';
import { Button, CheckRow, Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import {
  allNutrients,
  dayNeeds,
  foodsRichIn,
  nutrientByDay,
  nutrientSources,
  nutrientsOn,
  type RichFood,
} from '@/db/nutrients';
import { changeSettings } from '@/db/settings';
import { addDays, type Day, dayLabel, today } from '@/lib/dates';
import { usualNeed } from '@/lib/nutrient-needs';
import { showNumber } from '@/lib/numbers';
import { openPage } from '@/lib/open-page';
import { pinned } from '@/lib/settings';
import { useQuery, useSave } from '@/state/database';
import { useFirstWeekday, useSettings } from '@/state/settings';

const weeks = 4;
const energy = 208;
/** They have their targets on a page of their own, and are on Today anyway. */
const main = [energy, 203, 204, 205];

/** One nutrient: what it came from on a day, the weeks before, your target, and foods that have a lot of it. */
export default function NutrientPage() {
  const { code: param, day = today() } = useLocalSearchParams<{ code: string; day?: Day }>();
  const code = Number(param);
  const save = useSave();
  const weekStart = useFirstWeekday();
  const { onToday } = useSettings();
  const [showAll, setShowAll] = useState(false);
  const from = addDays(day, 1 - weeks * 7);
  const { nutrient, total, need, sources, days, rich } = useQuery(
    ({ db, ref }) => {
      const need = dayNeeds(db, day).get(code);
      return {
        nutrient: allNutrients(db).find((one) => one.code === code),
        total: nutrientsOn(db, [day]).get(code),
        need,
        sources: nutrientSources(db, day, code),
        days: nutrientByDay(db, code, from, day),
        // A tenth of what you need is worth mentioning. Nobody looks for more of what only has a limit.
        rich: need?.min && code !== energy ? foodsRichIn(ref, code, need.min / 10) : [],
      };
    },
    [code, day],
  );
  if (!nutrient) return <Redirect href="/nutrients" />;

  const { name, unit } = nutrient;
  const known = sources.filter(({ amount }) => amount !== null && amount > 0);
  const unknown = sources.filter(({ amount }) => amount === null);
  const shown = showAll ? known : known.slice(0, 5);
  const others = pinned(onToday).filter((one) => one !== code);
  const isPinned = others.length < pinned(onToday).length;

  return (
    <Page header={<Header back title={name} />}>
      <NutrientRow nutrient={{ ...nutrient, name: dayLabel(day) }} total={total} need={need} />

      {(known.length > 0 || unknown.length > 0) && (
        <Section title="Where it’s from">
          <View>
            {shown.map((source) => (
              <View key={source.id} accessible style={styles.line}>
                <Txt style={styles.grow}>{source.name}</Txt>
                <Txt style={styles.number}>
                  {showNutrient(source.amount!, unit)}
                  {source.atLeast && '+'}
                </Txt>
              </View>
            ))}
          </View>
          {known.length > shown.length && (
            <Button look="plain" label={`Show all ${known.length}`} onPress={() => setShowAll(true)} />
          )}
          {unknown.length > 0 && (
            <Txt quiet>
              Not known for {[...new Set(unknown.map((source) => source.name))].join(', ').replace(/\.$/, '')}.
            </Txt>
          )}
        </Section>
      )}

      {days.length > 1 && (
        <>
          <Rule />
          <Section title={`The last ${weeks} weeks`}>
            <NutrientChart
              title="Each day"
              span={{ from, to: day, step: 'day', weekStart }}
              days={days}
              target={need?.min ?? need?.max ?? null}
              show={(value) => showNutrient(value, unit)}
            />
          </Section>
        </>
      )}

      <Rule />
      {main.includes(code) ? (
        <LinkRow label="Your daily targets" onPress={() => openPage('/targets')} />
      ) : (
        <>
          <Section title="Your target">
            <NeedForm
              key={`${need?.min} ${need?.max}`}
              nutrient={nutrient}
              need={need}
              usual={usualNeed(code)}
              day={day}
            />
          </Section>
          <Rule />
          <CheckRow
            label="Show it on Today"
            detail="Under your calories and macros"
            checked={isPinned}
            onChange={(on) =>
              save(({ db }) => changeSettings(db, { onToday: (on ? [...others, code] : others).join(',') || null }))
            }
          />
        </>
      )}

      {rich.length > 0 && (
        <>
          <Rule />
          <Section title="Foods with a lot of it">
            <Txt quiet>The most for their calories, out of the everyday foods in the app.</Txt>
            <View>
              {rich.map((food) => (
                <RichRow key={food.id} food={food} amount={showNutrient(food.amount, unit)} />
              ))}
            </View>
          </Section>
        </>
      )}
    </Page>
  );
}

function RichRow({ food, amount }: { food: RichFood; amount: string }) {
  const name = food.way === null ? food.name : `${food.name}, ${food.way}`;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => openPage({ pathname: '/amount', params: { food: food.id, portion: String(food.grams) } })}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
      <View style={styles.grow}>
        <Txt>{name}</Txt>
        <Txt kind="small" quiet>
          {food.portion}, {showNumber(food.kcal)} kcal
        </Txt>
      </View>
      <Txt style={styles.number}>{amount}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 6 },
  grow: { flex: 1 },
  number: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.6 },
});

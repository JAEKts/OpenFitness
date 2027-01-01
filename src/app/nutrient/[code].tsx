import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Rows } from '@/components/card';
import { NutrientChart } from '@/components/charts';
import { NeedForm } from '@/components/need-form';
import { NutrientRow, showNutrient } from '@/components/nutrient-row';
import { RichRow } from '@/components/rich-row';
import { Section } from '@/components/section';
import { Button, Header, LinkRow, Page, SwitchRow, Txt } from '@/components/ui';
import { allNutrients, dayNeeds, foodsRichIn, nutrientByDay, nutrientSources, nutrientsOn } from '@/db/nutrients';
import { changeSettings } from '@/db/settings';
import { addDays, type Day, dayLabel, today } from '@/lib/dates';
import { usualNeed } from '@/lib/nutrient-needs';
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
        rich: need?.min && code !== energy ? foodsRichIn(ref, code, need.min / 10, 5) : [],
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
      <Rows>
        <NutrientRow nutrient={{ ...nutrient, name: dayLabel(day) }} total={total} need={need} />
      </Rows>

      {(known.length > 0 || unknown.length > 0) && (
        <Section title="Where it’s from">
          <Rows>
            {shown.map((source) => (
              <View key={source.id} accessible style={styles.line}>
                <Txt style={styles.grow}>{source.name}</Txt>
                <Txt style={styles.number}>
                  {showNutrient(source.amount!, unit)}
                  {source.atLeast && '+'}
                </Txt>
              </View>
            ))}
          </Rows>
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
        <Section title={`The last ${weeks} weeks`}>
          <Card>
            <NutrientChart
              title="Each day"
              span={{ from, to: day, step: 'day', weekStart }}
              days={days}
              target={need?.min ?? need?.max ?? null}
              show={(value) => showNutrient(value, unit)}
            />
          </Card>
        </Section>
      )}

      {main.includes(code) ? (
        <View style={styles.apart}>
          <Rows>
            <LinkRow label="Your daily targets" onPress={() => openPage('/targets')} />
          </Rows>
        </View>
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
          <Rows>
            <SwitchRow
              label="Show it on Today"
              detail="Under your calories and macros"
              checked={isPinned}
              onChange={(on) =>
                save(({ db }) => changeSettings(db, { onToday: (on ? [...others, code] : others).join(',') || null }))
              }
            />
          </Rows>
        </>
      )}

      {rich.length > 0 && (
        <Section title="Foods with a lot of it">
          <Rows>
            {rich.map((food) => (
              <RichRow key={food.id} food={food} amount={showNutrient(food.amount, unit)} />
            ))}
          </Rows>
          <Txt kind="small" quiet>
            The most for their calories, out of the everyday foods in the app.
          </Txt>
          <Button
            look="plain"
            label="Show more"
            accessibilityHint="Foods with a lot of it"
            onPress={() => openPage({ pathname: '/rich', params: { code: String(code) } })}
          />
        </Section>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  apart: { paddingTop: 16 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 48, paddingVertical: 8 },
  grow: { flex: 1 },
  number: { fontVariant: ['tabular-nums'] },
});

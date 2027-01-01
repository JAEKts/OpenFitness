import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Rows } from '@/components/card';
import { NutrientRow } from '@/components/nutrient-row';
import { Section } from '@/components/section';
import { Button, Header, IconButton, LinkRow, Page, Segments, Txt } from '@/components/ui';
import { allNutrients, dayNeeds, daysToAverage, nutrientsOn } from '@/db/nutrients';
import { getAbout } from '@/db/profile';
import { addDays, type Day, dayLabel, shortDate, today } from '@/lib/dates';
import { nutrientParts } from '@/lib/nutrient-names';
import { openPage } from '@/lib/open-page';
import { useQuery } from '@/state/database';

const spans = { day: 1, week: 7, month: 28 };
type Span = keyof typeof spans;
const usual = new Set(nutrientParts.flatMap(({ codes }) => codes));

/** Everything in a day's food, or in a day of the last weeks on average, against what someone needs. */
export default function Nutrients() {
  const params = useLocalSearchParams<{ day?: Day }>();
  const [day, setDay] = useState(params.day ?? today());
  const [span, setSpan] = useState<Span>('day');
  const [showAll, setShowAll] = useState(false);
  const { all, totals, needs, days, age } = useQuery(
    ({ db }) => {
      const days = span === 'day' ? [day] : daysToAverage(db, day, spans[span]);
      return {
        all: allNutrients(db),
        totals: nutrientsOn(db, days),
        needs: dayNeeds(db, day),
        days,
        age: getAbout(db, day).age,
      };
    },
    [day, span],
  );
  /** There are a hundred more, so only the ones that a food said something about. */
  const rest = all.filter(({ code }) => !usual.has(code) && totals.has(code)).map(({ code }) => code);
  const parts =
    showAll && rest.length > 0
      ? [...nutrientParts, { title: 'Single fats, carotenes and more', codes: rest }]
      : nutrientParts;
  const hasGaps = [...totals].some(([code, { atLeast }]) => atLeast && usual.has(code));
  const from = days.length === 1 ? '1 day' : `${days.length} days`;
  const when =
    totals.size === 0
      ? `${span === 'day' ? `${dayLabel(day)}: n` : 'N'}othing logged`
      : span === 'day'
        ? dayLabel(day)
        : `A day on average, from ${from} between ${shortDate(days[0]!)} and ${shortDate(days.at(-1)!)}`;

  return (
    <Page
      header={
        <Header back title="Nutrients">
          <IconButton label="Earlier" icon="chevron-back" onPress={() => setDay(addDays(day, -spans[span]))} />
          {day < today() && (
            <IconButton
              label="Later"
              icon="chevron-forward"
              onPress={() => setDay([addDays(day, spans[span]), today()].sort()[0]!)}
            />
          )}
        </Header>
      }>
      <Segments
        options={[
          { value: 'day', label: 'A day' },
          { value: 'week', label: '7 days' },
          { value: 'month', label: '4 weeks' },
        ]}
        value={span}
        onChange={setSpan}
      />
      <View style={styles.about}>
        <Txt>{when}</Txt>
        {hasGaps && (
          <Txt kind="small" quiet>
            A plus means there’s more, because a food doesn’t say how much it has.
          </Txt>
        )}
      </View>
      {age === null && (
        <Rows>
          <LinkRow
            label="Fill in your age and sex"
            detail="It takes them to know how much of each you need"
            onPress={() => openPage('/setup')}
          />
        </Rows>
      )}
      {parts.map(({ title, codes }, i) => (
        <Section key={title} title={title}>
          <Rows ruled={false}>
            {codes.map((code) => (
              <NutrientRow
                key={code}
                nutrient={all.find((one) => one.code === code)!}
                total={totals.get(code)}
                need={needs.get(code)}
                onPress={() => openPage({ pathname: '/nutrient/[code]', params: { code: String(code), day } })}
              />
            ))}
            {i === 0 && <LinkRow label="Your daily targets" onPress={() => openPage('/targets')} />}
          </Rows>
        </Section>
      ))}
      {!showAll && rest.length > 0 && (
        <Button look="plain" label="Show single fats and more" onPress={() => setShowAll(true)} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({ about: { gap: 4, paddingTop: 4 } });

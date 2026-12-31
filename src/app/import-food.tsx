import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Header, Notices, Page, Txt } from '@/components/ui';
import { importFood, planFood } from '@/db/import-food';
import { importMeasurements, newMeasurements } from '@/db/import-measurements';
import { isDailyTotals, isServings, readServings, waterIn } from '@/lib/cronometer';
import { dayInText } from '@/lib/dates';
import { pickText } from '@/lib/files';
import { goBack } from '@/lib/go-back';
import { showNumber } from '@/lib/numbers';
import { foodsText } from '@/lib/portions';
import { readMeasurements } from '@/lib/read-measurements';
import { useQuery, useSave } from '@/state/database';
import { say } from '@/state/toast';

const daysText = (n: number) => (n === 1 ? 'one day' : `${showNumber(n)} days`);

/** Brings a food diary over from Cronometer, and body weight and measurements too. */
export default function ImportFood() {
  const save = useSave();
  const [text, setText] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);

  const read = useMemo(() => {
    const nothing = { foods: null, body: null, error: null };
    if (text === null) return nothing;
    if (isDailyTotals(text)) {
      return { ...nothing, error: 'This file only has the totals of each day. Pick Export Servings instead.' };
    }
    try {
      return isServings(text)
        ? { ...nothing, foods: readServings(text) }
        : { ...nothing, body: readMeasurements(text).found };
    } catch (error) {
      return { ...nothing, error: (error as Error).message };
    }
  }, [text]);
  const { foods, body, error } = read;
  const plan = useQuery(({ db }) => (foods && foods.length > 0 ? planFood(db, foods) : null), [foods]);
  const weighed = useQuery(({ db }) => (body ? newMeasurements(db, body).length : 0), [body]);
  const isEmpty = (foods ?? body)?.length === 0;

  async function choose() {
    setProblem(null);
    try {
      const next = await pickText();
      if (next !== null) setText(next);
    } catch (problem) {
      setProblem(`The file couldn’t be opened. ${(problem as Error).message}`);
    }
  }

  /** A year of food takes a few seconds, so the page says that it's busy before it starts. */
  function start(task: () => string) {
    setBusy(true);
    setTimeout(() => {
      say(task());
      goBack();
    }, 60);
  }

  const trouble = problem ?? error ?? (isEmpty ? 'There’s nothing in this file that the app can use.' : null);
  return (
    <Page header={<Header back title="Import from Cronometer" />}>
      <View style={styles.content}>
        <Txt quiet>
          On Cronometer’s website, open your account’s settings and look for Export Data. Pick all your days, then
          Export Servings for your food, and Export Biometrics for your weight and measurements.
        </Txt>
        <Txt quiet>Choose the files here one after the other.</Txt>
        <Button look={plan || body ? 'outlined' : 'filled'} label="Choose a file" disabled={isBusy} onPress={choose} />
        <Notices>{trouble && <Txt>{trouble}</Txt>}</Notices>

        {plan && foods && (
          <>
            <Txt>
              Found {foodsText(foods.length)} from {dayInText(plan.firstDay)} to {dayInText(plan.lastDay)}.
              {plan.known > 0 && ` ${foodsText(plan.known)} came over before and won’t be added twice.`}
            </Txt>
            {plan.taken.length > 0 && (
              <Txt>
                You already logged food here on {daysText(plan.taken.length)} of them. Those stay the way they are, or
                everything on them would count twice.
              </Txt>
            )}
            <Txt quiet>
              Each food becomes one of your own, with everything Cronometer knew about it. So your days keep their
              totals, and you can log it again.
              {foods.some((entry) => waterIn(entry) !== null) && ' Water goes with the water on Today.'}
            </Txt>
            <Button
              label={
                isBusy
                  ? 'Importing…'
                  : plan.fresh.length === 0
                    ? 'Nothing new to import'
                    : `Import ${foodsText(plan.fresh.length)}`
              }
              disabled={isBusy || plan.fresh.length === 0}
              onPress={() => start(() => `${foodsText(save(({ db }) => importFood(db, foods)))} imported`)}
            />
          </>
        )}
        {body && body.length > 0 && (
          <>
            <Txt>
              Found {showNumber(body.length)} {body.length === 1 ? 'measurement' : 'measurements'} of your body.
              {weighed < body.length && ' A day that has one already keeps its own.'}
            </Txt>
            <Button
              label={isBusy ? 'Importing…' : weighed === 0 ? 'Nothing new to import' : `Import ${showNumber(weighed)}`}
              disabled={isBusy || weighed === 0}
              onPress={() =>
                start(() => {
                  const added = save(({ db }) => importMeasurements(db, body));
                  return added === 1 ? 'One measurement imported' : `${showNumber(added)} measurements imported`;
                })
              }
            />
          </>
        )}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({ content: { gap: 14, paddingTop: 4 } });

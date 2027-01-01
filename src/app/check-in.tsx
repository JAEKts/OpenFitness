import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Rows } from '@/components/card';
import { showKcal } from '@/components/charts';
import { Big, big, Button, Fact, Header, Heading, LinkRow, Page, Txt } from '@/components/ui';
import { finishCheck, getFinding } from '@/db/burn';
import { getGoal } from '@/db/goals';
import { getWeightUnit } from '@/db/profile';
import { checkDays } from '@/lib/burn';
import { addDays, dayInText, today } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { showNumber } from '@/lib/numbers';
import { showWeight } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';

const tens = (value: number) => showNumber(Math.round(value / 10) * 10);

/** What four weeks of food and weigh-ins say about your burn, and whether your target still fits. */
export default function CheckIn() {
  const save = useSave();
  // Kept as it was when the page opened, so using the new target doesn't change what it says.
  const [on] = useState(today);
  const { finding, goal, unit } = useQuery(
    ({ db }) => ({ finding: getFinding(db, on), goal: getGoal(db), unit: getWeightUnit(db) }),
    [on],
  );
  if (!finding) return <Redirect href="/progress" />;

  const { estimate, equation, foodDays, weighIns, eaten, weeklyKg, target, aim, isOff } = finding;
  const steady = weeklyKg === null || Math.abs(weeklyKg) < 0.05;
  const moved = steady
    ? 'Held steady'
    : `${weeklyKg > 0 ? 'Up' : 'Down'} ${showWeight(Math.abs(weeklyKg), 'kg', unit)} a week`;
  const wanted =
    !goal || goal.rate === 0 ? 'stay the same weight' : `${goal.rate > 0 ? 'gain' : 'lose'} at the pace you picked`;

  function finish(useTarget: boolean) {
    save(({ db }) => finishCheck(db, on, finding!, useTarget));
    goBack();
  }

  return (
    <Page header={<Header back title="Four-week check" />}>
      <View style={styles.burn}>
        <View accessible>
          <Txt quiet>You burn about</Txt>
          <View style={styles.total}>
            <Big size={big.number}>{tens(estimate.burn)}</Big>
            <Txt quiet>kcal a day</Txt>
          </View>
        </View>
        <Txt>
          Two times out of three, the real number is between {tens(estimate.low)} and {tens(estimate.high)}.
        </Txt>
      </View>
      <Rows>
        <Fact label="You ate" value={showKcal(eaten)} more={`A day on average, over ${foodDays} days`} />
        <Fact label="Your weight" value={moved} more={`From ${weighIns} weigh-ins`} />
        <Fact label="The setup’s estimate was" value={showKcal(equation)} />
      </Rows>
      <Card style={styles.section}>
        {isOff ? (
          <>
            <Txt>
              {target === null
                ? `To ${wanted}, eat about ${showKcal(aim.kcal)} a day.`
                : `To ${wanted}, you need about ${showKcal(aim.kcal)} a day. Your target is ${showKcal(target)}, so it’s ${tens(Math.abs(target - aim.kcal))} too ${target > aim.kcal ? 'high' : 'low'}.`}
            </Txt>
            {aim.held && (
              <Txt quiet>
                This is as low as the app goes.{' '}
                {aim.held === 'rest'
                  ? 'Your body needs this much at rest.'
                  : 'Eating less isn’t advised without a doctor.'}
              </Txt>
            )}
            <View style={styles.actions}>
              <Button label={`Use ${showKcal(aim.kcal)} a day`} onPress={() => finish(true)} />
              <Button
                look="tonal"
                label={target === null ? 'Not now' : `Keep ${showKcal(target)}`}
                onPress={() => finish(false)}
              />
            </View>
          </>
        ) : (
          <>
            <Heading inside>Your target still fits</Heading>
            <Txt>
              To {wanted}, you need about {showKcal(aim.kcal)} a day. Your target of {showKcal(target!)} is within 100
              kcal of that, so there’s nothing to change.
            </Txt>
            <View style={styles.actions}>
              <Button label="Done" onPress={() => finish(false)} />
            </View>
          </>
        )}
      </Card>
      <Txt kind="small" quiet>
        The next check is {dayInText(addDays(on, checkDays))}. A shorter wait would mostly follow water, not you.
      </Txt>
      <Rows>
        <LinkRow
          label="See the chart"
          onPress={() => router.replace({ pathname: '/chart/[of]', params: { of: 'burn' } })}
        />
      </Rows>
    </Page>
  );
}

const styles = StyleSheet.create({
  burn: { gap: 8, paddingBottom: 8 },
  section: { paddingBottom: 16 },
  total: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  actions: { gap: 8, paddingTop: 8 },
});

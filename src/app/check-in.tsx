import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { showKcal } from '@/components/charts';
import { Big, Button, Header, Page, Rule, Txt } from '@/components/ui';
import { finishCheck, getFinding } from '@/db/burn';
import { getGoal } from '@/db/goals';
import { getWeightUnit } from '@/db/profile';
import { checkDays } from '@/lib/burn';
import { addDays, dayInText, today } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { showNumber } from '@/lib/numbers';
import { showWeight } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';
import { isLarge, useZoom } from '@/theme';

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
      <View style={styles.section}>
        <View accessible>
          <Txt quiet>You burn about</Txt>
          <View style={styles.total}>
            <Big size={48}>{tens(estimate.burn)}</Big>
            <Txt kind="section" quiet>
              kcal a day
            </Txt>
          </View>
        </View>
        <Txt>
          Two times out of three, the real number is between {tens(estimate.low)} and {tens(estimate.high)}.
        </Txt>
      </View>
      <Rule />
      <View style={styles.facts}>
        <Fact label={`You ate, over ${foodDays} days`} value={showKcal(eaten)} />
        <Fact label={`Your weight, from ${weighIns} weigh-ins`} value={moved} />
        <Fact label="The setup’s estimate was" value={showKcal(equation)} />
      </View>
      <Rule />
      <View style={styles.section}>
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
                look="outlined"
                label={target === null ? 'Not now' : `Keep ${showKcal(target)}`}
                onPress={() => finish(false)}
              />
            </View>
          </>
        ) : (
          <>
            <Txt kind="section" heading>
              Your target still fits
            </Txt>
            <Txt>
              To {wanted}, you need about {showKcal(aim.kcal)} a day. Your target of {showKcal(target!)} is within 100
              kcal of that, so there’s nothing to change.
            </Txt>
            <View style={styles.actions}>
              <Button label="Done" onPress={() => finish(false)} />
            </View>
          </>
        )}
        <Txt quiet>
          The next check is {dayInText(addDays(on, checkDays))}. A shorter wait would mostly follow water, not you.
        </Txt>
        <Button
          look="plain"
          label="See the chart"
          onPress={() => router.replace({ pathname: '/chart/[of]', params: { of: 'burn' } })}
        />
      </View>
    </Page>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const isTall = isLarge(useZoom());
  return (
    <View accessible style={isTall ? styles.tall : styles.fact}>
      <Txt style={!isTall && styles.grow}>{label}</Txt>
      <Big size={17}>{value}</Big>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10, paddingVertical: 20 },
  total: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8, marginTop: 4 },
  facts: { paddingVertical: 10 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40, paddingVertical: 6 },
  tall: { paddingVertical: 8, gap: 2 },
  grow: { flex: 1 },
  actions: { gap: 12, paddingVertical: 6 },
});

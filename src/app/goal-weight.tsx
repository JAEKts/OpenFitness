import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { Button, Header, Notices, Page, Txt } from '@/components/ui';
import { getGoalWithStart, setGoalWeight } from '@/db/goals';
import { getAbout, getWeightUnit } from '@/db/profile';
import { weighIns } from '@/db/progress';
import { today } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { isOpposite } from '@/lib/goal-weight';
import { isUnderweight } from '@/lib/needs';
import { openPage } from '@/lib/open-page';
import { smooth } from '@/lib/trend';
import { convertWeight, showWeight } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';

/** The weight someone wants to get to. */
export default function GoalWeight() {
  const save = useSave();
  const { goal, unit, heightCm, trend } = useQuery(
    ({ db }) => ({
      goal: getGoalWithStart(db),
      unit: getWeightUnit(db),
      heightCm: getAbout(db).heightCm,
      trend: smooth(weighIns(db)).at(-1)?.value ?? null,
    }),
    [],
  );
  const saved = goal?.targetKg ?? null;
  const [weight, setWeight] = useState(saved === null ? null : convertWeight(saved, 'kg', unit));
  const kg = weight === null ? null : convertWeight(weight, unit, 'kg');
  const isTooLow = kg !== null && heightCm !== null && isUnderweight(kg, heightCm);
  const isOdd = kg !== null && (kg < 30 || kg > 300);
  const goesOtherWay = kg !== null && trend !== null && goal !== null && isOpposite({ from: trend, to: kg }, goal.rate);

  function use(targetKg: number | null) {
    save(({ db }) => setGoalWeight(db, today(), targetKg));
    goBack();
  }

  return (
    <Page header={<Header back title="Goal weight" />}>
      <View style={styles.content}>
        <View style={styles.entry}>
          <NumberBox
            label={`Goal weight in ${unit === 'kg' ? 'kilograms' : 'pounds'}`}
            value={weight}
            onChange={setWeight}
            size={48}
            autoFocus
            style={styles.box}
          />
          <Txt aria-hidden kind="section" quiet>
            {unit}
          </Txt>
        </View>
        {trend !== null && <Txt quiet>You’re at {showWeight(trend, 'kg', unit)} now, without the daily swings.</Txt>}
        <Notices>
          {isTooLow && !isOdd && (
            <Txt>
              That’s lower than what’s healthy for your height. If you have a reason to go there, plan it with a doctor.
            </Txt>
          )}
          {goesOtherWay && !isTooLow && !isOdd && (
            <Txt>
              Your plan goes the other way: you eat to{' '}
              {goal.rate > 0 ? 'gain' : goal.rate < 0 ? 'lose' : 'stay the same'}. Save this, then change your plan to
              match.
            </Txt>
          )}
        </Notices>
        <Button
          label="Save"
          disabled={kg === null || isTooLow || isOdd}
          onPress={() => {
            use(kg);
            if (goesOtherWay) openPage('/setup/goal');
          }}
        />
        {saved !== null && <Button look="outlined" label="No goal weight" onPress={() => use(null)} />}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingTop: 8 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { flex: 1, minHeight: 84 },
});

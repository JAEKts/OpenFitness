import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { Button, Header, Page, Txt } from '@/components/ui';
import { getWeighIn, lastWeighIn, removeWeighIn, saveWeighIn } from '@/db/body';
import { getWeightUnit } from '@/db/profile';
import { dayLabel } from '@/lib/dates';
import { convertWeight, showWeight } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';

export default function WeighIn() {
  const { day, isToday } = useLogTarget();
  const save = useSave();
  const { unit, saved, last } = useQuery(
    ({ db }) => ({ unit: getWeightUnit(db), saved: getWeighIn(db, day), last: lastWeighIn(db, day) }),
    [day],
  );
  const [weight, setWeight] = useState(saved ? convertWeight(saved.value, saved.unit, unit) : null);

  return (
    <Page header={<Header back title={isToday ? 'Weigh in' : `Weigh in, ${dayLabel(day).toLowerCase()}`} />}>
      <View style={styles.content}>
        <View style={styles.entry}>
          <NumberBox
            label={`Body weight in ${unit === 'kg' ? 'kilograms' : 'pounds'}`}
            value={weight}
            onChange={setWeight}
            size={48}
            autoFocus
            style={styles.box}
          />
          <Txt kind="section" quiet>
            {unit}
          </Txt>
        </View>
        <Txt quiet>
          {last
            ? `${showWeight(last.value, last.unit, unit)} last time, ${dayLabel(last.day).toLowerCase()}.`
            : 'Mornings before breakfast give the steadiest numbers.'}
        </Txt>
        <Button
          label="Save"
          disabled={!weight || weight <= 0}
          onPress={() => {
            save(({ db }) => saveWeighIn(db, day, weight!, unit));
            router.back();
          }}
        />
        {saved && (
          <Button
            look="outlined"
            icon="trash-outline"
            label="Remove this weigh-in"
            onPress={() => {
              save(({ db }) => removeWeighIn(db, day));
              router.back();
            }}
          />
        )}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingTop: 8 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { flex: 1, minHeight: 84 },
});

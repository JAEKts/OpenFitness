import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Rows } from '@/components/card';
import { NumberBox } from '@/components/number-box';
import { big, Button, Header, LinkRow, Page, Txt } from '@/components/ui';
import { getWeighIn, lastWeighIn, removeWeighIn, restoreWeighIn, saveWeighIn } from '@/db/body';
import { getWeightUnit } from '@/db/profile';
import { dayInText } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { openPage } from '@/lib/open-page';
import { convertWeight, showWeight } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';
import { say } from '@/state/toast';

export default function WeighIn() {
  const { day, isToday } = useLogTarget();
  const save = useSave();
  const { unit, saved, last } = useQuery(
    ({ db }) => ({ unit: getWeightUnit(db), saved: getWeighIn(db, day), last: lastWeighIn(db, day) }),
    [day],
  );
  const [weight, setWeight] = useState(saved ? convertWeight(saved.value, saved.unit, unit) : null);

  return (
    <Page header={<Header back title={isToday ? 'Weigh in' : `Weigh in, ${dayInText(day)}`} />}>
      <View style={styles.entry}>
        <NumberBox
          label={`Body weight in ${unit === 'kg' ? 'kilograms' : 'pounds'}`}
          value={weight}
          onChange={setWeight}
          size={big.number}
          autoFocus
          style={styles.box}
        />
        <Txt aria-hidden quiet>
          {unit}
        </Txt>
      </View>
      <Txt quiet style={styles.last}>
        {last
          ? `${showWeight(last.value, last.unit, unit)} last time, ${dayInText(last.day)}.`
          : 'Mornings before breakfast give the steadiest numbers.'}
      </Txt>
      <Button
        label="Save"
        disabled={!weight || weight <= 0}
        onPress={() => {
          save(({ db }) => saveWeighIn(db, day, weight!, unit));
          goBack();
        }}
      />
      {saved && (
        <Button
          look="tonal"
          icon="trash-outline"
          label="Remove this weigh-in"
          onPress={() => {
            save(({ db }) => removeWeighIn(db, day));
            say('Weigh-in removed', () => save(({ db }) => restoreWeighIn(db, saved)));
            goBack();
          }}
        />
      )}
      <View style={styles.more}>
        <Rows>
          <LinkRow
            label="Measurements"
            detail="Waist, body fat, photos and more"
            onPress={() => openPage('/measurements')}
          />
        </Rows>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  entry: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  box: { flex: 1, minHeight: 72 },
  more: { paddingTop: 16 },
  last: { paddingBottom: 8 },
});

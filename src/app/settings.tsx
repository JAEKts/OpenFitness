import Constants from 'expo-constants';
import { StyleSheet, View } from 'react-native';

import { Choice, Header, Page, Rule, Txt } from '@/components/ui';
import { foodCount } from '@/db/foods';
import { getWeightUnit, setWeightUnit } from '@/db/profile';
import { showNumber } from '@/lib/numbers';
import { useQuery, useSave } from '@/state/database';

export default function Settings() {
  const save = useSave();
  const { unit, foods } = useQuery(({ db, ref }) => ({ unit: getWeightUnit(db), foods: foodCount(ref) }), []);
  const name = Constants.expoConfig?.name;

  return (
    <Page header={<Header back title="Settings" />}>
      <View style={styles.section}>
        <Txt kind="section">Weights</Txt>
        <Choice
          options={[
            { value: 'kg', label: 'Kilograms' },
            { value: 'lb', label: 'Pounds' },
          ]}
          value={unit}
          onChange={(next) => save(({ db }) => setWeightUnit(db, next))}
        />
        <Txt quiet>Numbers you’ve already logged keep the unit you typed them in.</Txt>
      </View>
      <Rule />
      <View style={styles.section}>
        <Txt kind="section">Where the lists come from</Txt>
        <Txt>
          {foods === 0 ? 'Foods' : `${showNumber(foods)} foods`} from USDA FoodData Central, and 897 exercises from
          free-exercise-db. Both are in the public domain and work offline.
        </Txt>
      </View>
      <Rule />
      <View style={styles.section}>
        <Txt kind="section">
          {name} {Constants.expoConfig?.version}
        </Txt>
        <Txt>
          Free software under the GNU Affero General Public License, version 3 or later. It comes with no warranty.
        </Txt>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({ section: { gap: 10, paddingVertical: 20 } });

import Constants from 'expo-constants';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Choice, Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { YourData } from '@/components/your-data';
import { allExercises } from '@/db/exercises';
import { foodCount } from '@/db/foods';
import { getAbout, getWeightUnit, setWeightUnit } from '@/db/profile';
import { getTargets } from '@/db/targets';
import { today } from '@/lib/dates';
import { showNumber } from '@/lib/numbers';
import { showHeight } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';

export default function Settings() {
  const save = useSave();
  const { unit, foods, exercises, targets, about } = useQuery(
    ({ db, ref }) => ({
      unit: getWeightUnit(db),
      foods: foodCount(ref),
      exercises: allExercises(db).length,
      targets: getTargets(db, today()),
      about: getAbout(db),
    }),
    [],
  );
  const name = Constants.expoConfig?.name;

  return (
    <Page header={<Header back title="Settings" />}>
      <LinkRow
        label="Daily targets"
        detail={targets ? `${showNumber(targets.kcal)} kcal` : 'Not set'}
        onPress={() => router.push('/targets')}
      />
      <Rule />
      <LinkRow
        label="About you"
        detail={
          about.age !== null && about.heightCm !== null
            ? `${about.age} years, ${showHeight(about.heightCm, unit)}`
            : 'Not filled in yet'
        }
        onPress={() => router.push('/setup')}
      />
      <Rule />
      <LinkRow label="Import from Strong" onPress={() => router.push('/import-strong')} />
      <Rule />
      <YourData />
      <Rule />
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
          {foods === 0 ? 'Foods' : `${showNumber(foods)} foods`} from USDA FoodData Central, and {exercises} exercises,
          most of them from free-exercise-db. Both are in the public domain and work offline.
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

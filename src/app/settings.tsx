import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';

import { RestTime } from '@/components/rest-time';
import { CheckRow, Choice, Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { YourData } from '@/components/your-data';
import { allExercises } from '@/db/exercises';
import { foodCount } from '@/db/foods';
import {
  getAbout,
  getOnlineLookup,
  getUsualRest,
  getWeightUnit,
  setOnlineLookup,
  setUsualRest,
  setWeightUnit,
} from '@/db/profile';
import { getTargets } from '@/db/targets';
import { today } from '@/lib/dates';
import { showNumber } from '@/lib/numbers';
import { openFoodFacts } from '@/lib/open-food-facts';
import { showHeight } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';

export default function Settings() {
  const save = useSave();
  const { unit, foods, exercises, targets, about, rest, online } = useQuery(
    ({ db, ref }) => ({
      unit: getWeightUnit(db),
      foods: foodCount(ref),
      exercises: allExercises(db).length,
      targets: getTargets(db, today()),
      about: getAbout(db),
      rest: getUsualRest(db),
      online: getOnlineLookup(db),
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
        <Txt kind="section">Rest timer</Txt>
        <RestTime
          label="Usual rest"
          seconds={rest}
          onChange={(seconds) => save(({ db }) => setUsualRest(db, seconds))}
        />
        <Txt quiet>
          It starts when you tick a set, and the phone vibrates when it’s over. Any exercise can have a rest of its own.
        </Txt>
      </View>
      <Rule />
      <View style={styles.section}>
        <Txt kind="section">Barcodes</Txt>
        <CheckRow
          label="Look them up online"
          detail="Only the ones the built-in list doesn’t have. The app then asks Open Food Facts, which sees the barcode and your internet address."
          checked={online}
          onChange={(on) => save(({ db }) => setOnlineLookup(db, on))}
        />
      </View>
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
          {foods === 0 ? 'Foods' : `${showNumber(foods)} foods`} and over 400,000 US products from USDA FoodData
          Central, and {exercises} exercises, most of them from free-exercise-db. All are in the public domain and work
          offline.
        </Txt>
        <Txt>
          Barcodes that aren’t in there come from <Link to={openFoodFacts}>Open Food Facts</Link>, under the{' '}
          <Link to="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License</Link>.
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

function Link({ to, children }: { to: string; children: string }) {
  return (
    <Txt accessibilityRole="link" onPress={() => Linking.openURL(to)} style={styles.link}>
      {children}
    </Txt>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10, paddingVertical: 20 },
  link: { textDecorationLine: 'underline' },
});

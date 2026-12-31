import Constants from 'expo-constants';
import { StyleSheet, View } from 'react-native';

import { RestTime } from '@/components/rest-time';
import { CheckRow, Choice, Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { YourData } from '@/components/your-data';
import { getMeals } from '@/db/meals';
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
import { openPage } from '@/lib/open-page';
import { showHeight } from '@/lib/units';
import { useQuery, useSave } from '@/state/database';

export default function Settings() {
  const save = useSave();
  const { unit, targets, about, rest, online, meals } = useQuery(
    ({ db }) => ({
      unit: getWeightUnit(db),
      targets: getTargets(db, today()),
      about: getAbout(db),
      rest: getUsualRest(db),
      online: getOnlineLookup(db),
      meals: getMeals(db),
    }),
    [],
  );
  const name = Constants.expoConfig?.name;

  return (
    <Page header={<Header back title="Settings" />}>
      <LinkRow
        label="Daily targets"
        detail={targets ? `${showNumber(targets.kcal)} kcal` : 'Not set'}
        onPress={() => openPage('/targets')}
      />
      <Rule />
      <LinkRow
        label="About you"
        detail={
          about.age !== null && about.heightCm !== null
            ? `${about.age} years, ${showHeight(about.heightCm, unit)}`
            : 'Not filled in yet'
        }
        onPress={() => openPage('/setup')}
      />
      <Rule />
      <LinkRow label="Meals" detail={meals.map(({ name }) => name).join(', ')} onPress={() => openPage('/meals')} />
      <Rule />
      <YourData />
      <Rule />
      <LinkRow
        label="Export"
        detail="For a doctor, a spreadsheet, another app or health records"
        onPress={() => openPage('/export')}
      />
      <Rule />
      <LinkRow label="Import from Strong or Hevy" onPress={() => openPage('/import-workouts')} />
      <Rule />
      <View style={styles.section}>
        <Txt kind="section" heading>
          Rest timer
        </Txt>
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
        <Txt kind="section" heading>
          Food
        </Txt>
        <CheckRow
          label="Look food up online"
          detail="Only what the built-in lists don’t have. The app then asks Open Food Facts, which sees the barcode or the words you typed, and your internet address."
          checked={online}
          onChange={(on) => save(({ db }) => setOnlineLookup(db, on))}
        />
      </View>
      <Rule />
      <View style={styles.section}>
        <Txt kind="section" heading>
          Weights
        </Txt>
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
      <LinkRow
        label="Credits"
        detail="Where the lists come from, and the code it’s built on"
        onPress={() => openPage('/credits')}
      />
      <Rule />
      <View style={styles.section}>
        <Txt kind="section" heading>
          {name} {Constants.expoConfig?.version}
        </Txt>
        <Txt>
          Free software under the GNU Affero General Public License, version 3 or later. It comes with no warranty.
        </Txt>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10, paddingVertical: 20 },
});

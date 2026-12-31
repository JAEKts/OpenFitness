import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Header, Icon, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { foodCount } from '@/db/foods';
import { showNumber } from '@/lib/numbers';
import { openFoodFacts } from '@/lib/open-food-facts';
import { openPage } from '@/lib/open-page';
import { useQuery } from '@/state/database';
import { useTheme } from '@/theme';

import credits from '../../assets/credits.json';

/** Where the lists come from, and the work of others that the app is built on. */
export default function Credits() {
  const theme = useTheme();
  const { foods, exercises } = useQuery(
    ({ ref }) => ({
      foods: foodCount(ref),
      exercises: ref.getFirstSync<{ n: number }>('SELECT count(*) AS n FROM exercise')!.n,
    }),
    [],
  );

  return (
    <Page header={<Header back title="Credits" />}>
      <View style={styles.section}>
        <Txt>
          OpenFitness is free software. Anyone can read <Link to="https://github.com/JAEKts/OpenFitness">its code</Link>
          , change it and share it, as long as their version stays open too.
        </Txt>
      </View>
      <LinkRow
        label="Its license"
        detail="GNU Affero General Public License, version 3 or later"
        onPress={() => openPage({ pathname: '/license', params: { at: 0 } })}
      />
      <Rule />
      <View style={styles.section}>
        <Txt kind="section" heading>
          The lists
        </Txt>
        <Txt>
          {foods === 0 ? 'Foods' : `${showNumber(foods)} foods`} and over 400,000 US products from{' '}
          <Link to="https://fdc.nal.usda.gov">USDA FoodData Central</Link>, and {showNumber(exercises)} exercises, most
          of them from <Link to="https://github.com/yuhonas/free-exercise-db">free-exercise-db</Link>. All are in the
          public domain.
        </Txt>
        <Txt>
          Food that isn’t in there comes from <Link to={openFoodFacts}>Open Food Facts</Link>, under the{' '}
          <Link to="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License</Link>.
        </Txt>
        <Txt>
          Files for health records use the codes of <Link to="https://loinc.org">LOINC</Link> and{' '}
          <Link to="https://ucum.org">UCUM</Link>, so other software knows what each number is.
        </Txt>
        <Txt kind="small" quiet>
          This material contains content from LOINC (http://loinc.org). LOINC is copyright © Regenstrief Institute, Inc.
          and the Logical Observation Identifiers Names and Codes (LOINC) Committee and is available at no cost under
          the license at http://loinc.org/license. LOINC® is a registered United States trademark of Regenstrief
          Institute, Inc. UCUM is copyright © Regenstrief Institute, Inc. and available under the license at
          https://ucum.org/license.
        </Txt>
      </View>
      <Rule />
      <View style={styles.section}>
        <Txt kind="section" heading>
          The exercise drawings
        </Txt>
        <Txt>
          Original artwork by <Link to="https://github.com/everkinetic/data">Everkinetic</Link>, expanded by{' '}
          <Link to="https://github.com/bryllim/workout-guide">Bryl Lim</Link>, licensed under{' '}
          <Link to="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</Link>.
        </Txt>
        <Txt>
          For this app they were cleaned up, lined up and cropped. That version is in the app’s code under the same
          license, so you can use and change the drawings too.
        </Txt>
      </View>
      <Rule />
      <View style={styles.section}>
        <Txt kind="section" heading>
          The code, the font and the icons
        </Txt>
        <Txt quiet>All of it is open source. Tap a line to read its license.</Txt>
      </View>
      {credits.slice(1).map(({ license, packages }, i) => {
        const names = Object.keys(packages).join(', ');
        return (
          <View key={names}>
            <Rule />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${names}, ${license}`}
              onPress={() => openPage({ pathname: '/license', params: { at: i + 1 } })}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
              <View style={styles.names}>
                <Txt>{names}</Txt>
                <Txt kind="small" quiet>
                  {license}
                </Txt>
              </View>
              <Icon name="chevron-forward" size={20} color={theme.quiet} />
            </Pressable>
          </View>
        );
      })}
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  names: { flex: 1, gap: 2 },
  pressed: { opacity: 0.6 },
});

import { Linking, Platform, StyleSheet, View } from 'react-native';

import { GoalBar } from '@/components/goals';
import { MacroRow } from '@/components/macro-row';
import { Section } from '@/components/section';
import { CheckRow, Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { changeSettings } from '@/db/settings';
import type { Settings } from '@/lib/settings';
import { useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

const amount = (value: number) => ({ amount: value, atLeast: false });
const example = { kcal: amount(1980), protein: amount(150), carbs: amount(210), fat: amount(60) };
const goals = { protein: 150, carbs: 300, fat: 80 };

export default function Accessibility() {
  const save = useSave();
  const { highContrast, clearColors, touchBuzz } = useSettings();
  const change = (changes: Partial<Settings>) => save(({ db }) => changeSettings(db, changes));

  return (
    <Page header={<Header back title="Accessibility" />}>
      <Section title="Easier to see">
        <CheckRow
          label="High contrast"
          detail="Stronger text, and clear lines around every button and box"
          checked={highContrast}
          onChange={(on) => change({ highContrast: on })}
        />
        <CheckRow
          label="Colors that are easier to tell apart"
          detail="Orange in place of red, and teal in place of green"
          checked={clearColors}
          onChange={(on) => change({ clearColors: on })}
        />
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.example}>
          <GoalBar totals={example} targets={goals} />
          <MacroRow totals={example} targets={goals} net={false} />
        </View>
      </Section>
      <Rule />
      <Section title="Touch">
        <CheckRow
          label="Vibrate"
          detail="A short buzz when you tick a set, add a food or find a barcode. The rest timer has a setting of its own."
          checked={touchBuzz}
          onChange={(on) => change({ touchBuzz: on })}
        />
      </Section>
      <Rule />
      <Section title="In your phone’s settings">
        <Txt quiet>
          The app goes along with your phone’s text size, bold text, screen reader and slower messages, so you only set
          those once.
        </Txt>
        {Platform.OS === 'android' && (
          <LinkRow
            label="Open them"
            leaves
            onPress={() => Linking.sendIntent('android.settings.ACCESSIBILITY_SETTINGS')}
          />
        )}
      </Section>
    </Page>
  );
}

const styles = StyleSheet.create({ example: { gap: 12, paddingTop: 4 } });

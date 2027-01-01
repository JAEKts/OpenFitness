import { Linking, Platform, StyleSheet, View } from 'react-native';

import { Rows } from '@/components/card';
import { GoalBar } from '@/components/goals';
import { MacroRow } from '@/components/macro-row';
import { Section } from '@/components/section';
import { Header, LinkRow, Page, SwitchRow, Txt } from '@/components/ui';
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
        <Rows>
          <SwitchRow
            label="High contrast"
            detail="Stronger text, and clear lines around every button and box"
            checked={highContrast}
            onChange={(on) => change({ highContrast: on })}
          />
          <SwitchRow
            label="Colors that are easier to tell apart"
            detail="Orange in place of red, and teal in place of green"
            checked={clearColors}
            onChange={(on) => change({ clearColors: on })}
          />
        </Rows>
        <View aria-hidden style={styles.example}>
          <GoalBar totals={example} targets={goals} />
          <MacroRow totals={example} targets={goals} net={false} />
        </View>
      </Section>
      <Section title="Touch">
        <Rows>
          <SwitchRow
            label="Vibrate"
            detail="A short buzz when you tick a set, add a food or find a barcode"
            checked={touchBuzz}
            onChange={(on) => change({ touchBuzz: on })}
          />
        </Rows>
      </Section>
      <Section title="In your phone’s settings">
        {Platform.OS === 'android' && (
          <Rows>
            <LinkRow
              label="Open them"
              leaves
              onPress={() => Linking.sendIntent('android.settings.ACCESSIBILITY_SETTINGS')}
            />
          </Rows>
        )}
        <Txt kind="small" quiet>
          Text size, bold text, less motion and the screen reader come from there.
        </Txt>
      </Section>
    </Page>
  );
}

const styles = StyleSheet.create({ example: { gap: 12, paddingVertical: 8 } });

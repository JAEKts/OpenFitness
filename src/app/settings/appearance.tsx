import { View } from 'react-native';

import { Rows } from '@/components/card';
import { Section } from '@/components/section';
import { CheckRow, Header, LinkRow, Page } from '@/components/ui';
import { changeSettings } from '@/db/settings';
import { openPage } from '@/lib/open-page';
import { choices, themeNames } from '@/lib/settings';
import { useSave } from '@/state/database';
import { useSettings } from '@/state/settings';

export default function Appearance() {
  const save = useSave();
  const { theme } = useSettings();

  return (
    <Page header={<Header back title="Appearance" />}>
      <Section title="Light or dark">
        <View accessibilityRole="radiogroup">
          <Rows>
            {choices.theme.map((option) => (
              <CheckRow
                key={option}
                oneOf
                label={themeNames[option]}
                detail={option === 'black' ? 'Saves battery on most phones' : undefined}
                checked={theme === option}
                onChange={() => save(({ db }) => changeSettings(db, { theme: option }))}
              />
            ))}
          </Rows>
        </View>
      </Section>
      <Rows>
        <LinkRow
          label="Contrast and colors"
          detail="Under Accessibility"
          onPress={() => openPage('/settings/accessibility')}
        />
      </Rows>
    </Page>
  );
}

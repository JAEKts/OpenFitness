import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Header, Page, Txt } from '@/components/ui';

import credits from '../../assets/credits.json';

/** One license from the Credits page, `at` its place in the list. */
export default function License() {
  const { at } = useLocalSearchParams<{ at: string }>();
  const credit = credits[Number(at)];
  return (
    <Page header={<Header back title="License" />}>
      {credit && (
        <View style={styles.text}>
          <Txt kind="section" heading>
            {Object.keys(credit.packages).join(', ')}
          </Txt>
          {credit.text.split('\n\n').map((paragraph, i) => (
            <Txt key={i} selectable>
              {paragraph}
            </Txt>
          ))}
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({ text: { gap: 14, paddingVertical: 8 } });

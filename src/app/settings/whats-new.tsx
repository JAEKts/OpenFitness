import { StyleSheet, View } from 'react-native';

import { Header, Page, Rule, Txt } from '@/components/ui';
import { shortDate } from '@/lib/dates';
import { versions } from '@/lib/whats-new';

/** What each version brought, the newest first. */
export default function WhatsNew() {
  return (
    <Page header={<Header back title="What’s new" />}>
      {versions.map(({ name, day, changes }, i) => (
        <View key={name}>
          {i > 0 && <Rule />}
          <View style={styles.version}>
            <View style={styles.head}>
              <Txt kind="section" heading style={styles.grow}>
                {name}
              </Txt>
              <Txt quiet>{shortDate(day)}</Txt>
            </View>
            {changes.map((change) => (
              <Txt key={change}>{change}</Txt>
            ))}
          </View>
        </View>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  version: { gap: 8, paddingVertical: 18 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  grow: { flex: 1 },
});

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Txt } from '@/components/ui';

/** A part of a page, with a heading of its own. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Txt kind="section" heading>
        {title}
      </Txt>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: 10, paddingVertical: 20 } });

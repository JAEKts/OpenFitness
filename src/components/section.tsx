import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Heading } from '@/components/ui';
import { between } from '@/theme';

type Props = {
  title: string;
  /** A small button for this part, next to its heading. */
  action?: ReactNode;
  children: ReactNode;
};

/** A part of a page, with a heading of its own. */
export function Section({ title, action, children }: Props) {
  return (
    <View style={styles.section}>
      <Heading action={action}>{title}</Heading>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: between } });

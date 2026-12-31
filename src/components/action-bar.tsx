import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useRoomBelow } from '@/state/typing';
import { gutter, useTheme } from '@/theme';

/** What a long page is for, always in reach at the bottom of the screen. */
export function ActionBar({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const room = useRoomBelow();
  return (
    <View style={[styles.bar, { paddingBottom: room + 12, backgroundColor: theme.ground, borderColor: theme.line }]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: 10, paddingHorizontal: gutter, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
});

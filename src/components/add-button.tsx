import { StyleSheet } from 'react-native';

import { TapShape } from '@/components/tap';
import { Icon, onInk } from '@/components/ui';
import { corner, useTheme } from '@/theme';

/** The plus between the tabs, for everything you can log. */
export function AddButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <TapShape
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      ripple={onInk}
      shape={[styles.shape, { backgroundColor: theme.ink }]}
      style={styles.button}>
      <Icon name="add" size={28} color={theme.ground} />
    </TapShape>
  );
}

const styles = StyleSheet.create({
  shape: { borderRadius: corner.card },
  button: { width: 52, height: 48, alignItems: 'center', justifyContent: 'center' },
});

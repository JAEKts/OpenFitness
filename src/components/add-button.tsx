import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/components/ui';
import { useTheme } from '@/theme';

/** The plus between the tabs, for everything you can log. */
export function AddButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: theme.ink }, pressed && styles.pressed]}>
      <Icon name="add" size={28} color={theme.ground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.94 }] },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/theme';

/** The plus that stays in the corner of a page while the rest scrolls. */
export function AddButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: theme.ink, borderColor: theme.ground },
        pressed && styles.pressed,
      ]}>
      <Ionicons name="add" size={32} color={theme.ground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The border keeps it apart from what passes behind it.
  button: { width: 56, height: 56, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.94 }] },
});

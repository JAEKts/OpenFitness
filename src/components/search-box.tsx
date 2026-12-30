import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef } from 'react';
import { Pressable, StyleSheet, TextInput, type TextInputInstance } from 'react-native';

import { IconButton } from '@/components/ui';
import { spoken } from '@/lib/spoken';
import { useTheme } from '@/theme';

type Props = { label: string; value: string; onChange: (text: string) => void; autoFocus?: boolean };

export function SearchBox({ label, value, onChange, autoFocus }: Props) {
  const theme = useTheme();
  const box = useRef<TextInputInstance>(null);
  return (
    // All of it is the box, also the magnifying glass and the space around the words.
    <Pressable
      accessible={false}
      onPress={() => box.current?.focus()}
      style={[styles.box, { backgroundColor: theme.field, borderColor: theme.edge }]}>
      <Ionicons name="search" size={20} color={theme.quiet} />
      <TextInput
        ref={box}
        {...spoken(label, value, '')}
        placeholder={label}
        placeholderTextColor={theme.quiet}
        value={value}
        onChangeText={onChange}
        autoCorrect={false}
        autoFocus={autoFocus}
        returnKeyType="search"
        style={[styles.text, { color: theme.ink }]}
      />
      {value !== '' && <IconButton label="Clear search" icon="close" onPress={() => onChange('')} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    marginTop: 4,
    marginBottom: 8,
    paddingLeft: 12,
    borderWidth: 1,
    borderRadius: 10,
  },
  text: { flex: 1, minWidth: 0, fontSize: 17, minHeight: 46, paddingVertical: 8 },
});

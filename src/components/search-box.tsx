import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef } from 'react';
import { Pressable, type SectionListInstance, StyleSheet, TextInput, type TextInputInstance } from 'react-native';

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

/**
 * For the list below the box: every new search starts at the top. Otherwise its best matches would be out of
 * view when the list was scrolled down before.
 */
export function useTopOfList(search: string) {
  const list = useRef<SectionListInstance>(null);
  useEffect(() => {
    list.current?.getScrollResponder()?.scrollTo({ y: 0, animated: false });
  }, [search]);
  return list;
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

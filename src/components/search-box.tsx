import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, TextInput, View } from 'react-native';

import { IconButton } from '@/components/ui';
import { useTheme } from '@/theme';

type Props = { label: string; value: string; onChange: (text: string) => void };

export function SearchBox({ label, value, onChange }: Props) {
  const theme = useTheme();
  return (
    <View style={[styles.box, { backgroundColor: theme.field, borderColor: theme.line }]}>
      <Ionicons name="search" size={20} color={theme.quiet} />
      <TextInput
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={theme.quiet}
        value={value}
        onChangeText={onChange}
        autoCorrect={false}
        returnKeyType="search"
        style={[styles.text, { color: theme.ink }]}
      />
      {value !== '' && <IconButton label="Clear search" icon="close" onPress={() => onChange('')} />}
    </View>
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

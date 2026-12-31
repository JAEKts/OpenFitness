import { Pressable, StyleSheet, View } from 'react-native';

import { Big, Icon, type IconName, Txt } from '@/components/ui';
import { useTheme } from '@/theme';

type Props = {
  title: string;
  value?: string | null;
  /** The value with its unit, for screen readers. */
  spoken?: string;
  icon: IconName;
  action: string;
  onPress: () => void;
};

/** The first line of a part of Today. The whole line is the button, so it's easy to hit. */
export function SectionHead({ title, value, spoken, icon, action, onPress }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="header" // screen readers jump from one to the next, and say that you can tap it
      accessibilityLabel={value ? `${title}, ${spoken ?? value}. ${action}` : action}
      onPress={onPress}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
      <Txt kind="section" style={styles.grow}>
        {title}
      </Txt>
      {value && <Big size={18}>{value}</Big>}
      <View style={styles.action}>
        <Icon name={icon} size={24} color={theme.ink} />
      </View>
    </Pressable>
  );
}

/** Empty on lines without a button, so every number on the page lines up in one column. */
export const actionWidth = 28;

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  grow: { flex: 1 },
  action: { width: actionWidth, alignItems: 'flex-end' },
  pressed: { opacity: 0.6 },
});

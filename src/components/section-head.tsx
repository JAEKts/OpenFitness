import { Pressable, StyleSheet, View } from 'react-native';

import { Big, Icon, type IconName, Txt } from '@/components/ui';
import { useTheme } from '@/theme';

type Props = {
  title: string;
  value?: string | null;
  /** The value with its unit, for screen readers. */
  spoken?: string;
  icon?: IconName;
  /** What a tap does, for screen readers. */
  action: string;
  onPress: () => void;
};

/** The first line of a part of Today. All of it is a button. */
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
      {icon && (
        <View style={styles.action}>
          <Icon name={icon} size={24} color={theme.ink} />
        </View>
      )}
    </Pressable>
  );
}

/** The column on the right for something to tap, on the lines that have it. */
export const actionWidth = 28;

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  grow: { flex: 1 },
  action: { width: actionWidth, alignItems: 'flex-end' },
  pressed: { opacity: 0.6 },
});

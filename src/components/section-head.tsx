import { StyleSheet } from 'react-native';

import { Tap, wide } from '@/components/tap';
import { Big, big, Icon, type IconName } from '@/components/ui';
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

/** The first line of a block on Today. All of it is a button. */
export function SectionHead({ title, value, spoken, icon, action, onPress }: Props) {
  const theme = useTheme();
  return (
    <Tap
      accessibilityRole="header" // screen readers jump from one to the next, and say that you can tap it
      accessibilityLabel={value ? `${title}, ${spoken ?? value}. ${action}` : action}
      onPress={onPress}
      style={[wide, styles.line]}>
      <Big size={big.line} style={styles.grow}>
        {title}
      </Big>
      {value && <Big size={big.line}>{value}</Big>}
      {icon && <Icon name={icon} size={24} color={theme.ink} />}
    </Tap>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52, paddingVertical: 8 },
  grow: { flex: 1 },
});

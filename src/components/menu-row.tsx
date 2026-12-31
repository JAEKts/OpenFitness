import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, IconButton, type IconName, Txt } from '@/components/ui';
import { unbroken } from '@/lib/text';
import { useTheme } from '@/theme';

type Props = {
  icon: IconName;
  label: string;
  /** What it is now, at the end of the line. */
  detail?: string | null;
  /** More about it, on a line of its own. */
  note?: string;
  disabled?: boolean;
  onPress: () => void;
};

/** One thing to do in a menu. They're low enough that a menu with eight of them still fits on the screen. */
export function MenuRow({ icon, label, detail, note, disabled = false, onPress }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, detail, note].filter(Boolean).join(', ')}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.line, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}>
      <Icon name={icon} size={24} color={theme.ink} />
      <View style={styles.words}>
        <Txt style={styles.label}>{label}</Txt>
        {note !== undefined && (
          <Txt kind="small" quiet>
            {note}
          </Txt>
        )}
      </View>
      {detail && (
        <Txt quiet numberOfLines={1} style={styles.detail}>
          {detail}
        </Txt>
      )}
    </Pressable>
  );
}

/** A line of a menu with buttons at its end, such as an arrow for each way to move something. */
export function MenuLine({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.line, styles.withButtons]}>
      <Icon name={icon} size={24} color={theme.ink} />
      <Txt style={[styles.grow, styles.label]}>{label}</Txt>
      {children}
    </View>
  );
}

type MoveProps = {
  /** Where it is now, for a list that's behind the menu. */
  place?: string;
  canGoUp?: boolean;
  canGoDown?: boolean;
  onMove: (direction: 'up' | 'down') => void;
};

/** Moves something up or down in its list. */
export function MoveRow({ place, canGoUp = true, canGoDown = true, onMove }: MoveProps) {
  return (
    <MenuLine icon="swap-vertical" label={place === undefined ? 'Move it' : `Move it, now ${unbroken(place)}`}>
      <IconButton label="Move up" icon="arrow-up" disabled={!canGoUp} onPress={() => onMove('up')} />
      <IconButton label="Move down" icon="arrow-down" disabled={!canGoDown} onPress={() => onMove('down')} />
    </MenuLine>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingVertical: 6 },
  // The buttons bring their own room.
  withButtons: { paddingVertical: 2, marginRight: -8 },
  grow: { flex: 1 },
  words: { flexShrink: 1 },
  label: { fontWeight: '600' },
  // At the end by its margin. With textAlign, Android cuts off the first letter of what it shortens.
  detail: { flexShrink: 1, marginLeft: 'auto' },
});

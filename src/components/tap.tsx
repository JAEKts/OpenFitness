import type { Ref } from 'react';
import {
  Platform,
  Pressable,
  type PressableProps,
  type StyleProp,
  StyleSheet,
  View,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';

import { gutter, useTheme } from '@/theme';

type Props = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  ref?: Ref<ViewInstance>;
};

type TapProps = Props & {
  /** For something without a shape of its own, such as an icon: a circle with this radius around its middle. */
  circle?: number;
  /** The color of the ripple, for something that isn't on the page's own colors. */
  ripple?: string;
  /** Can't be tapped now, where what's around it shows that. */
  isOff?: boolean | null;
};

/** Anything you can tap. It answers a finger the way the phone does: with a ripple on Android, and by fading elsewhere. */
export function Tap({ style, circle, ripple, disabled, isOff = disabled, ...props }: TapProps) {
  const theme = useTheme();
  const isBare = circle !== undefined;
  return (
    <Pressable
      android_ripple={{
        color: ripple ?? theme.press,
        foreground: !isBare,
        borderless: isBare,
        // Android wants none at all when it isn't a circle.
        ...(isBare && { radius: circle }),
      }}
      {...props}
      aria-disabled={isOff ?? undefined}
      disabled={isOff ?? undefined}
      style={({ pressed }) => [
        style,
        pressed && Platform.OS !== 'android' && styles.pressed,
        disabled && styles.disabled,
      ]}
    />
  );
}

/**
 * Something to tap with a shape of its own, such as a button. A ripple fills a whole box, so the shape is a box around
 * it that cuts off its corners. With `slop`, you can tap a bit above and below it too.
 */
export function TapShape({
  shape,
  slop,
  disabled,
  fades = true,
  ...props
}: Omit<TapProps, 'circle'> & {
  shape: StyleProp<ViewStyle>;
  slop?: number;
  /** Off for something that shows by its colors that it can't be tapped. */
  fades?: boolean;
}) {
  const around = slop === undefined ? undefined : { top: slop, bottom: slop };
  return (
    <View hitSlop={around} style={[styles.shape, shape, disabled && fades && styles.disabled]}>
      <Tap hitSlop={around} {...props} isOff={disabled} />
    </View>
  );
}

/** For a line in a list: it runs to both edges of the block or the page it's on. */
export const wide: ViewStyle = { marginHorizontal: -gutter, paddingHorizontal: gutter };

const styles = StyleSheet.create({
  shape: { overflow: 'hidden' },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.38 },
});

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Txt } from '@/components/ui';
import { type Picture, pictureShapes } from '@/lib/art';
import type { Shape } from '@/lib/barbell-art';
import { between, useTheme } from '@/theme';

/** Colored paths on top of each other. Lines have round ends. */
export function Shapes({ shapes }: { shapes: Shape[] }) {
  return shapes.map(({ d, fill = 'none', stroke, width }, i) => (
    <Path key={i} d={d} fill={fill} stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
  ));
}

/** One of the app's own pictures. It's only there to look at, unless it has a label. */
export function Art({ name, size, label }: { name: Picture; size: number; label?: string }) {
  const theme = useTheme();
  return (
    <View aria-hidden={label === undefined} accessible={label !== undefined} accessibilityLabel={label}>
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Shapes shapes={pictureShapes(name, theme)} />
      </Svg>
    </View>
  );
}

/** For a page with nothing on it yet: a picture, what will be here, and how to start. Smaller inside a block. */
export function Empty({
  art,
  title,
  text,
  inside = false,
  children,
}: {
  art: Picture;
  title: string;
  text: string;
  inside?: boolean;
  children?: ReactNode;
}) {
  return (
    <View style={[styles.empty, inside && styles.inside]}>
      <Art name={art} size={inside ? 88 : 120} />
      <View style={styles.words}>
        <Txt kind="strong" accessibilityRole="header" style={styles.middle}>
          {title}
        </Txt>
        <Txt quiet style={styles.middle}>
          {text}
        </Txt>
      </View>
      {children && <View style={styles.actions}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: 24, paddingVertical: 32 },
  inside: { gap: 16, paddingVertical: 8 },
  words: { gap: 4, maxWidth: 420 },
  middle: { textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: between },
});

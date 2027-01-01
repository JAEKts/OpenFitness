import { Children, Fragment, type ReactNode } from 'react';
import { type PressableProps, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';

import { TapShape } from '@/components/tap';
import { Rule } from '@/components/ui';
import { between, corner, gutter, useTheme } from '@/theme';

type Props = { children: ReactNode; style?: StyleProp<ViewStyle> };

/** A block on the page, for what belongs together. */
export function Card({ children, style }: Props) {
  return <Block style={[styles.content, style]}>{children}</Block>;
}

/** A block that's one big button. */
export function TapCard({ children, style, ...props }: Props & Omit<PressableProps, 'style' | 'children'>) {
  const theme = useTheme();
  return (
    <TapShape
      accessibilityRole="button"
      {...props}
      shape={[styles.shape, { backgroundColor: theme.card, borderColor: theme.cardEdge }]}
      style={[styles.sides, styles.content, style]}>
      {children}
    </TapShape>
  );
}

/**
 * A block with lines to tap or to read, and a rule between them. What isn't there gets no rule. Each line brings its
 * own room, so a ripple runs to the edges.
 */
export function Rows({ children, style, ruled = true }: Props & { ruled?: boolean }) {
  const rows = Children.toArray(children);
  if (rows.length === 0) return null;
  return (
    <Block style={style}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {ruled && i > 0 && <Rule />}
          {row}
        </Fragment>
      ))}
    </Block>
  );
}

/**
 * One line of a long list. All of them together would be too much for one block, so each line has a piece of it behind
 * it: the first one has its top, and the last one its bottom.
 */
export function ListRow({ index, count, children }: { index: number; count: number; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.row,
        { backgroundColor: theme.card, borderColor: theme.cardEdge },
        index === 0 && styles.first,
        index === count - 1 && styles.last,
      ]}>
      {index > 0 && <Rule />}
      {children}
    </View>
  );
}

function Block({ children, style }: Props) {
  const theme = useTheme();
  return (
    <View style={[styles.shape, styles.sides, { backgroundColor: theme.card, borderColor: theme.cardEdge }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // Cuts off the ripple of what's at its edge.
  shape: { borderRadius: corner.card, borderWidth: 1, overflow: 'hidden' },
  sides: { paddingHorizontal: gutter - 1 },
  content: { paddingVertical: 12, gap: between },
  row: { borderLeftWidth: 1, borderRightWidth: 1, paddingHorizontal: gutter - 1, overflow: 'hidden' },
  first: { borderTopWidth: 1, borderTopLeftRadius: corner.card, borderTopRightRadius: corner.card },
  last: { borderBottomWidth: 1, borderBottomLeftRadius: corner.card, borderBottomRightRadius: corner.card },
});

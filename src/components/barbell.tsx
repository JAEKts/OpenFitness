import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

export type Plate = {
  key: string;
  colour: string;
  /** A thin line around it, for a color that's close to the background. */
  edge?: string;
  /** How big it is next to the biggest one, out of 1. */
  size?: number;
  /** How much of each end it takes up, out of 1. */
  share: number;
};

type Props = {
  /** From the collar out. */
  plates: Plate[];
  height: number;
  /** How much of the bar sticks out past the last plate, at the least. */
  end?: number;
  /** Where on each end to put a line, out of 1. */
  mark?: number;
};

/** A barbell loaded like a real one: the same plates on both ends, or it would tip over. */
export function Barbell({ height, ...ends }: Props) {
  const theme = useTheme();
  return (
    <View style={[styles.bar, { height }]}>
      <End side="left" height={height} {...ends} />
      <View style={[styles.shaft, { height: height * 0.16, backgroundColor: theme.steel }]} />
      <End side="right" height={height} {...ends} />
    </View>
  );
}

function End({ side, plates, height, end = 0, mark }: Props & { side: 'left' | 'right' }) {
  const theme = useTheme();
  const isLeft = side === 'left';
  const outwards = isLeft ? 'row-reverse' : 'row';
  const loaded = plates.filter(({ share }) => share > 0);
  return (
    <View style={[styles.end, { flexDirection: outwards }]}>
      <View
        style={[
          styles.sleeve,
          isLeft ? styles.leftSleeve : styles.rightSleeve,
          { height: height * 0.32, backgroundColor: theme.steel },
        ]}
      />
      <View style={[styles.collar, { height: height * 0.62, backgroundColor: theme.steel }]} />
      <View style={[styles.track, { flexDirection: outwards }, isLeft ? { marginLeft: end } : { marginRight: end }]}>
        {loaded.map(({ key, colour, edge, size = 1, share }, i) => {
          // The room between two plates comes out of the inner one, so the last one ends where it should.
          const room = i < loaded.length - 1 ? 2 : 0;
          return (
            <View
              key={key}
              style={[{ width: `${share * 100}%` }, isLeft ? { paddingLeft: room } : { paddingRight: room }]}>
              <View
                style={[
                  styles.plate,
                  { height: height * size, backgroundColor: colour },
                  edge !== undefined && { borderWidth: 1, borderColor: edge },
                ]}
              />
            </View>
          );
        })}
        {mark !== undefined && (
          <View
            style={[
              styles.mark,
              { height, backgroundColor: theme.ground },
              isLeft ? { right: `${mark * 100}%` } : { left: `${mark * 100}%` },
            ]}>
            <View style={[styles.line, { height: height + 8, backgroundColor: theme.ink }]} />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center' },
  shaft: { width: 56, marginHorizontal: -2 },
  end: { flex: 1, alignItems: 'center', gap: 2 },
  sleeve: { position: 'absolute' },
  leftSleeve: { left: 0, right: 4, borderTopLeftRadius: 3, borderBottomLeftRadius: 3 },
  rightSleeve: { left: 4, right: 0, borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  collar: { width: 8, borderRadius: 2 },
  track: { flex: 1, alignItems: 'center' },
  plate: { borderRadius: 4 },
  mark: { position: 'absolute', width: 7, marginHorizontal: -3.5, alignItems: 'center', justifyContent: 'center' },
  line: { width: 3, borderRadius: 1.5 },
});

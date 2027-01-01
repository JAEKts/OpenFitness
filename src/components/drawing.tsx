import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg from 'react-native-svg';

import { Shapes } from '@/components/art';
import { Txt } from '@/components/ui';
import { type ExerciseDrawing, mainDrawing } from '@/db/drawings';
import { drawingShapes } from '@/lib/art';
import { useLessMotion } from '@/lib/less-motion';
import { useQuery } from '@/state/database';
import { corner, useTheme } from '@/theme';

/** One drawing. Without a box it's all of the grid, so the drawings of an exercise line up. */
function Still({
  drawing,
  size,
  box,
}: {
  drawing: ExerciseDrawing;
  size: { width: number; height: number };
  box?: string;
}) {
  const theme = useTheme();
  return (
    <Svg {...size} viewBox={box ?? '0 0 1000 1000'}>
      <Shapes shapes={drawingShapes(drawing, theme)} />
    </Svg>
  );
}
const square = (size: number) => ({ width: size, height: size });

/** How long each drawing stays: the start and the end of the movement, and what's in between. */
const stays = { end: 850, between: 200 };

/**
 * How an exercise goes: a few drawings that take turns, there and back. A tap stops them. It says nothing that the
 * steps below it don't say in words, so a screen reader skips it.
 */
export function Drawing({ drawings, size }: { drawings: ExerciseDrawing[]; size: number }) {
  const isStill = useLessMotion();
  const isInFront = useIsFocused();
  const [isStopped, setStopped] = useState(false);
  const [turn, setTurn] = useState(0);
  const last = drawings.length - 1;
  const at = turn % Math.max(1, 2 * last);
  const shown = at > last ? 2 * last - at : at;
  const moves = last > 0 && !isStill && !isStopped && isInFront;
  const stay = shown === 0 || shown === last ? stays.end : stays.between;

  useEffect(() => {
    if (!moves) return;
    const timer = setTimeout(() => setTurn(turn + 1), stay);
    return () => clearTimeout(timer);
  }, [moves, turn, stay]);

  if (isStill && last > 0) {
    // Beside each other then, so it still shows where it starts and where it ends.
    const half = square(Math.floor(size * 0.72));
    return (
      <View aria-hidden style={styles.pair}>
        <Still drawing={drawings[last]!} size={half} />
        <Still drawing={drawings[0]!} size={half} />
      </View>
    );
  }
  return (
    <Pressable aria-hidden focusable={false} onPress={() => setStopped(!isStopped)} style={styles.middle}>
      <View style={{ width: size, height: size }}>
        {drawings.map((drawing, i) => (
          <View key={i} style={[StyleSheet.absoluteFill, { opacity: i === shown ? 1 : 0 }]}>
            <Still drawing={drawing} size={square(size)} />
          </View>
        ))}
      </View>
    </Pressable>
  );
}

/** How an exercise looks, as high as it gets in this much room, with its feet at the bottom. Nothing without one. */
export function Figure({ exerciseId, room }: { exerciseId: string; room: number }) {
  const drawing = useQuery(({ ref }) => mainDrawing(ref, exerciseId), [exerciseId]);
  if (drawing === null) return null;
  const { x, y, width, height } = drawing;
  const scale = room / Math.max(width, height);
  return (
    <View aria-hidden>
      <Still
        drawing={drawing}
        size={{ width: Math.ceil(width * scale), height: Math.ceil(height * scale) }}
        box={`${x} ${y} ${width} ${height}`}
      />
    </View>
  );
}

/** A small one for in a list. Without a drawing, it's the first letter of the name. */
export function Thumbnail({ exerciseId, name }: { exerciseId: string; name: string }) {
  const theme = useTheme();
  const drawing = useQuery(({ ref }) => mainDrawing(ref, exerciseId), [exerciseId]);
  const side = drawing && Math.max(drawing.width, drawing.height);
  return (
    <View aria-hidden style={[styles.tile, { backgroundColor: theme.field }]}>
      {drawing === null || side === null ? (
        <Txt quiet maxFontSizeMultiplier={1.3} style={styles.letter}>
          {name.charAt(0)}
        </Txt>
      ) : (
        <Still
          drawing={drawing}
          size={square(46)}
          box={[drawing.x - (side - drawing.width) / 2, drawing.y - (side - drawing.height) / 2, side, side].join(' ')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { alignItems: 'center' },
  pair: { flexDirection: 'row', justifyContent: 'center' },
  tile: { width: 52, height: 52, borderRadius: corner.box, alignItems: 'center', justifyContent: 'center' },
  letter: { fontWeight: '700' },
});

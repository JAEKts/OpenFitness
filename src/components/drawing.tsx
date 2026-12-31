import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Txt } from '@/components/ui';
import { mainDrawing } from '@/db/drawings';
import { useLessMotion } from '@/lib/less-motion';
import { useQuery } from '@/state/database';
import { useTheme } from '@/theme';

/** `bold` has lines twice as thick, or they'd be too thin to see in a small one. */
function Still({ path, size, bold = false }: { path: string; size: number; bold?: boolean }) {
  const theme = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 1000 1000">
      <Path d={path} fill={theme.ink} fillRule="evenodd" stroke={bold ? theme.ink : 'none'} strokeWidth={8} />
    </Svg>
  );
}

/** How long each drawing stays: the start and the end of the movement, and what's in between. */
const stays = { end: 850, between: 200 };

/**
 * How an exercise goes: a few drawings that take turns, there and back. A tap stops them. It says nothing that the
 * steps below it don't say in words, so a screen reader skips it.
 */
export function Drawing({ paths, size }: { paths: string[]; size: number }) {
  const isStill = useLessMotion();
  const isInFront = useIsFocused();
  const [isStopped, setStopped] = useState(false);
  const [turn, setTurn] = useState(0);
  const last = paths.length - 1;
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
    const half = Math.floor(size * 0.72);
    return (
      <View aria-hidden style={styles.pair}>
        <Still path={paths[last]!} size={half} />
        <Still path={paths[0]!} size={half} />
      </View>
    );
  }
  return (
    <Pressable aria-hidden focusable={false} onPress={() => setStopped(!isStopped)} style={styles.middle}>
      <View style={{ width: size, height: size }}>
        {paths.map((path, i) => (
          <View key={i} style={[StyleSheet.absoluteFill, { opacity: i === shown ? 1 : 0 }]}>
            <Still path={path} size={size} />
          </View>
        ))}
      </View>
    </Pressable>
  );
}

/** A small one for in a list. Without a drawing, it's the first letter of the name. */
export function Thumbnail({ exerciseId, name }: { exerciseId: string; name: string }) {
  const theme = useTheme();
  const path = useQuery(({ ref }) => mainDrawing(ref, exerciseId), [exerciseId]);
  return (
    <View aria-hidden style={[styles.tile, { backgroundColor: theme.field }]}>
      {path === null ? (
        <Txt quiet maxFontSizeMultiplier={1.3} style={styles.letter}>
          {name.charAt(0)}
        </Txt>
      ) : (
        <Still bold path={path} size={48} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { alignItems: 'center' },
  pair: { flexDirection: 'row', justifyContent: 'center' },
  tile: { width: 52, height: 52, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  letter: { fontWeight: '700' },
});

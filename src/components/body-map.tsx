import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { Txt } from '@/components/ui';
import { dark, figure, outline, type View as Side, views } from '@/lib/figure';
import { mix, shadow } from '@/lib/palette';
import { useTheme, useZoom } from '@/theme';

type Props = { muscles: { muscle: string; sets: number }[]; width: number };

/** The muscles that got the most sets stand out the most. Under it goes the list with the numbers. */
export function BodyMap({ muscles, width }: Props) {
  const theme = useTheme();
  const zoom = useZoom();
  const most = Math.max(...muscles.map(({ sets }) => sets), 1);
  const each = Math.min(Math.floor((width - 24) / 2), 150);
  const share = new Map(muscles.map(({ muscle, sets }) => [muscle, sets / most]));
  /** Even one set can be told from none. */
  const colourOf = (muscle: string) => {
    const part = share.get(muscle) ?? 0;
    return part === 0 ? theme.body : mix(theme.body, theme.green, 0.3 + 0.7 * part);
  };
  const line = { stroke: theme.outline, strokeLinejoin: 'round' } as const;
  return (
    <View aria-hidden style={styles.both}>
      {(Object.keys(views) as Side[]).map((side) => {
        const mirrored = (half: ReactNode) => (
          <>
            {half}
            <G transform={`translate(${figure.width}, 0) scale(-1, 1)`}>{half}</G>
          </>
        );
        return (
          <View key={side} style={styles.side}>
            <Svg
              width={each}
              height={Math.round((each * figure.height) / figure.width)}
              viewBox={`-2 -1 ${figure.width + 4} ${figure.height + 2}`}>
              {mirrored(<Path d={outline} {...line} strokeWidth={4} />)}
              {mirrored(
                <>
                  <Path d={outline} fill={theme.body} />
                  <Path d={Object.values(views[side]).flat().join('')} {...line} strokeWidth={2} />
                  {Object.entries(views[side]).map(([muscle, paths]) => (
                    <Path key={muscle} d={paths.join('')} fill={colourOf(muscle)} />
                  ))}
                </>,
              )}
              <Path d={dark} fill={shadow} transform="scale(0.1)" />
            </Svg>
            {zoom < 2 && (
              <Txt kind="small" quiet>
                {side === 'front' ? 'Front' : 'Back'}
              </Txt>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  both: { flexDirection: 'row', justifyContent: 'center', gap: 24, paddingVertical: 8 },
  side: { alignItems: 'center', gap: 6 },
});

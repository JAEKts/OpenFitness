import { StyleSheet, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { Txt } from '@/components/ui';
import { figure, outline, type View as Side, views } from '@/lib/figure';
import { mix } from '@/lib/palette';
import { useTheme, useZoom } from '@/theme';

type Props = { muscles: { muscle: string; sets: number }[]; width: number };

/** The muscles that got the most sets stand out the most. Under it goes the list with the numbers. */
export function BodyMap({ muscles, width }: Props) {
  const theme = useTheme();
  const zoom = useZoom();
  const most = Math.max(...muscles.map(({ sets }) => sets), 1);
  const each = Math.min(Math.floor((width - 24) / 2), 150);
  const resting = mix(theme.line, theme.ink, 0.1);
  const share = new Map(muscles.map(({ muscle, sets }) => [muscle, sets / most]));
  /** Even one set can be told from none. */
  const colourOf = (muscle: string) => {
    const part = share.get(muscle) ?? 0;
    return part === 0 ? resting : mix(resting, theme.green, 0.25 + 0.75 * part);
  };
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.both}>
      {(Object.keys(views) as Side[]).map((side) => {
        const half = (
          <>
            {outline.map((path) => (
              <Path key={path} d={path} fill={theme.line} />
            ))}
            {Object.entries(views[side]).flatMap(([muscle, paths]) =>
              paths.map((path) => <Path key={path} d={path} fill={colourOf(muscle)} />),
            )}
          </>
        );
        return (
          <View key={side} style={styles.side}>
            <Svg
              width={each}
              height={Math.round((each * figure.height) / figure.width)}
              viewBox={`0 0 ${figure.width} ${figure.height}`}>
              <G>{half}</G>
              <G transform={`translate(${figure.width}, 0) scale(-1, 1)`}>{half}</G>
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

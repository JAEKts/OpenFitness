import Svg, { G, Path, Text as Letters } from 'react-native-svg';

import { barbellEnd, halfBar, type Plate, plateBox } from '@/lib/barbell-art';
import { useTheme } from '@/theme';

/** A barbell from the side, `width` wide, with the same plates on both ends. They're listed from the collar out. */
export function Barbell({ plates, width }: { plates: Plate[]; width: number }) {
  const theme = useTheme();
  const end = barbellEnd(plates, theme).map(({ d, fill = 'none', stroke, width: thick }, i) => (
    <Path key={i} d={d} fill={fill} stroke={stroke} strokeWidth={thick} strokeLinecap="round" strokeLinejoin="round" />
  ));
  return (
    <Svg width={width} height={Math.round((width * 100) / (2 * halfBar))} viewBox={`${-halfBar} 0 ${2 * halfBar} 100`}>
      <G>{end}</G>
      <G transform="scale(-1, 1)">{end}</G>
      {plates.flatMap(({ key, size, label, lettering }, i) => {
        if (label === undefined) return [];
        const { left, width: thick } = plateBox(i, plates.length, size);
        // No wider than the plate it's on.
        const letter = Math.min(14, (thick - 3) / (label.length * 0.56));
        return [-1, 1].map((side) => (
          <Letters
            key={`${key} ${side}`}
            x={side * (left + thick / 2)}
            y={50 + letter * 0.36}
            textAnchor="middle"
            fontSize={letter}
            fontWeight="700"
            fill={lettering}>
            {label}
          </Letters>
        ));
      })}
    </Svg>
  );
}

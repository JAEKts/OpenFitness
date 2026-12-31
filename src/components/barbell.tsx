import Svg, { G, Text as Letters, Path, Rect } from 'react-native-svg';

import { mix, night } from '@/lib/palette';
import { clipPaths, crossedPath, farEdgePath, filledPath } from '@/lib/paths';
import { useTheme } from '@/theme';

export type Plate = {
  key: string;
  colour: string;
  /** What that colour turns to in the shade. */
  shade?: string;
  /** A line around it, for a color that's close to the background. */
  edge?: string;
  /** How high it is next to the highest one, out of 1. */
  size?: number;
  /** How full it is, from the bottom up, out of 1. */
  filled?: number;
  /** What's written on it, and in which color. */
  label?: string;
  lettering?: string;
};

// The drawing has its own measures, with a hundred for the highest plate, and all of it scales with the width it gets.
const shaft = { half: 42, thick: 9.8 };
const neck = { width: 6.4, height: 27 };
const collar = { width: 8.6, height: 47 };
const sleeve = 18.8;
const clip = 10.4;
const tip = 13;
const gap = 2.8;
/** Three plates fill up an end. More of them have to be thinner. */
const thickest = 33;
const room = 3 * (thickest + gap);
/** From the middle of the bar out. */
const first = shaft.half + collar.width + gap;
const half = first + room + clip + tip;

/**
 * A barbell from the side, `width` wide, with the same plates on both ends. They're listed from the collar out. It's
 * drawn like the app's icon: solid colors, with a darker one for what faces away.
 */
export function Barbell({ plates, width }: { plates: Plate[]; width: number }) {
  const theme = useTheme();
  const { steel } = theme;
  const shade = mix(steel, night, 0.26);
  const line = mix(steel, night, 0.5);
  const thick = Math.min(thickest, room / Math.max(1, plates.length) - gap);
  const last = first + plates.length * (thick + gap);
  const boxOf = (i: number, size = 1) => ({
    left: first + i * (thick + gap),
    top: 50 - 50 * size,
    width: thick,
    height: 100 * size,
  });

  const end = (
    <>
      <Rod from={0} to={shaft.half + 1} thick={shaft.thick} colour={steel} shade={shade} />
      <Path
        d={crossedPath(5, shaft.half - 11, 50 - shaft.thick / 2, shaft.thick, 3.6)}
        stroke={line}
        strokeWidth={0.8}
      />
      <Rod from={shaft.half + 3} to={half} thick={sleeve} colour={steel} shade={shade} />
      <Rect x={half - 5.4} y={50 - sleeve / 2} width={1.4} height={sleeve} fill={line} />
      <Disc left={shaft.half - neck.width + 1} {...neck} colour={steel} shade={shade} />
      <Disc left={shaft.half} {...collar} colour={steel} shade={shade} />
      {plates.map(({ key, colour, shade: dark = night, edge, size, filled = 1 }, i) => {
        const box = boxOf(i, size);
        const skin = { box, tone: colour, rim: mix(colour, dark, 0.24) };
        const { ground } = theme;
        return (
          <G key={key}>
            {filled < 1 && <Skin box={box} tone={mix(ground, colour, 0.24)} rim={mix(ground, colour, 0.17)} />}
            {filled > 0 && <Skin {...skin} filled={filled} />}
            {edge && <Rect {...box} x={box.left} y={box.top} rx={round} fill="none" stroke={edge} strokeWidth={1.4} />}
          </G>
        );
      })}
      {plates.length > 0 && <Clip left={last} wire={mix(steel, theme.ink, 0.36)} grip={mix(steel, theme.ink, 0.62)} />}
    </>
  );

  return (
    <Svg width={width} height={Math.round((width * 100) / (2 * half))} viewBox={`${-half} 0 ${2 * half} 100`}>
      <G>{end}</G>
      <G transform="scale(-1, 1)">{end}</G>
      {plates.flatMap(({ key, size, label, lettering }, i) => {
        if (label === undefined) return [];
        const { left } = boxOf(i, size);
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

type Tones = { colour: string; shade: string };

/** Something round and long: the shaft, or the sleeve that the plates slide on. */
const Rod = ({ from, to, thick, colour, shade }: Tones & { from: number; to: number; thick: number }) => (
  <>
    <Rect x={from} y={50 - thick / 2} width={to - from} height={thick} fill={colour} />
    <Rect x={from} y={50 + thick * 0.16} width={to - from} height={thick * 0.34} fill={shade} />
  </>
);

/** A collar. The side that faces away from the middle is darker. */
function Disc({ left, width, height, colour, shade }: Tones & { left: number; width: number; height: number }) {
  const box = { left, top: 50 - height / 2, width, height };
  return (
    <>
      <Rect x={left} y={box.top} width={width} height={height} rx={1.8} fill={colour} />
      <Path d={farEdgePath(box, 1.8, width * 0.4)} fill={shade} />
    </>
  );
}

/** What keeps the plates from sliding off. */
function Clip({ left, wire, grip }: { left: number; wire: string; grip: string }) {
  const paths = clipPaths(left);
  const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <>
      <Path d={paths.wire} stroke={wire} strokeWidth={2.5} {...line} />
      <Path d={paths.grip} stroke={grip} strokeWidth={5.4} {...line} />
    </>
  );
}

const round = 5.4;
type SkinProps = { box: Parameters<typeof filledPath>[0]; tone: string; rim: string; filled?: number };

/** The rubber of a plate, or the part of it that's full. Its rim starts at the lines on both sides. */
function Skin({ box, tone, rim, filled = 1 }: SkinProps) {
  const { left, top, height } = box;
  return (
    <>
      <Path d={filledPath(box, round, filled)} fill={tone} />
      <Rect x={left + 4.2} y={top + height * (1 - filled)} width={1.2} height={height * filled} fill={rim} />
      <Path d={farEdgePath(box, round, round, filled)} fill={rim} />
    </>
  );
}

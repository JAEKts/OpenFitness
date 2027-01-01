import { mix, night } from './palette.ts';
import { clipPaths, crossedPath, farEdgePath, filledPath } from './paths.ts';

export type Plate = {
  key: string;
  colour: string;
  /** What that colour turns to in the shade. */
  shade?: string;
  /** A line around it, for a color that's close to the background. */
  edge?: string;
  /** How high it is next to the highest one, out of 1. */
  size?: number;
  /** How full it is, from the bottom up, out of 1. What isn't full is plain iron. */
  filled?: number;
  /** What's written on it, and in which color. */
  label?: string;
  lettering?: string;
};

/** An SVG path with the color that fills it, or the one it's drawn with and how thick. */
export type Shape = { d: string; fill?: string; stroke?: string; width?: number };

// The drawing has its own measures, with a hundred for the highest plate, and all of it scales with the width it gets.
const shaft = { half: 42, thick: 9.8 };
const neck = { width: 6.4, height: 27 };
const collar = { width: 8.6, height: 47 };
const sleeve = 18.8;
const clip = 10.4;
const tip = 13;
const gap = 2.8;
const round = 5.4;
/** Three plates fill up an end. More of them have to be thinner. */
const thickest = 33;
const room = 3 * (thickest + gap);
/** From the middle of the bar out. */
const first = shaft.half + collar.width + gap;
/** From the middle to the tip. The whole drawing is twice as wide, and a hundred high. */
export const halfBar = first + room + clip + tip;

type Tones = { steel: string; ink: string; ground: string };
type Box = { left: number; top: number; width: number; height: number };

/** How thick each plate is when there are so many, and where one of them goes. */
export function plateBox(i: number, count: number, size = 1): Box {
  const width = Math.min(thickest, room / Math.max(1, count) - gap);
  return { left: first + i * (width + gap), top: 50 - 50 * size, width, height: 100 * size };
}

const rect = ({ left, top, width, height }: Box) => `M${left} ${top}h${width}v${height}h${-width}Z`;

/**
 * The right half of a barbell from the side, to be drawn a second time as in a mirror. The plates are listed from the
 * collar out. It looks like the app's icon: solid colors, with a darker one for what faces away.
 */
export function barbellEnd(plates: Plate[], { steel, ink, ground }: Tones): Shape[] {
  const shade = mix(steel, night, 0.26);
  const line = mix(steel, night, 0.5);

  /** Something round and long: the shaft, or the sleeve that the plates slide on. */
  const rod = (left: number, right: number, thick: number): Shape[] => [
    { d: rect({ left, top: 50 - thick / 2, width: right - left, height: thick }), fill: steel },
    { d: rect({ left, top: 50 + thick * 0.16, width: right - left, height: thick * 0.34 }), fill: shade },
  ];
  /** A collar. The side that faces away from the middle is darker. */
  const disc = (left: number, { width, height }: { width: number; height: number }): Shape[] => {
    const box = { left, top: 50 - height / 2, width, height };
    return [
      { d: filledPath(box, 1.8), fill: steel },
      { d: farEdgePath(box, 1.8, width * 0.4), fill: shade },
    ];
  };
  /** The rubber of a plate, or the part of it that's full. Its rim starts at the lines on both sides. */
  const skin = (box: Box, tone: string, rim: string, filled = 1): Shape[] => {
    const { left, top, height } = box;
    const level = { left: left + 4.2, top: top + height * (1 - filled), width: 1.2, height: height * filled };
    return [
      { d: filledPath(box, round, filled), fill: tone },
      { d: rect(level), fill: rim },
      { d: farEdgePath(box, round, round, filled), fill: rim },
    ];
  };

  const loaded = plates.flatMap(({ colour, shade: dark = night, edge, size, filled = 1 }, i): Shape[] => {
    const box = plateBox(i, plates.length, size);
    return [
      ...(filled < 1 ? skin(box, mix(ground, steel, 0.4), mix(ground, steel, 0.28)) : []),
      ...(filled > 0 ? skin(box, colour, mix(colour, dark, 0.24), filled) : []),
      ...(edge ? [{ d: filledPath(box, round), stroke: edge, width: 1.4 }] : []),
    ];
  });
  /** What keeps the plates from sliding off. */
  const spring = clipPaths(plateBox(plates.length, plates.length).left);

  return [
    ...rod(0, shaft.half + 1, shaft.thick),
    { d: crossedPath(5, shaft.half - 11, 50 - shaft.thick / 2, shaft.thick, 3.6), stroke: line, width: 0.8 },
    ...rod(shaft.half + 3, halfBar, sleeve),
    { d: rect({ left: halfBar - 5.4, top: 50 - sleeve / 2, width: 1.4, height: sleeve }), fill: line },
    ...disc(shaft.half - neck.width + 1, neck),
    ...disc(shaft.half, collar),
    ...loaded,
    ...(plates.length > 0
      ? [
          { d: spring.wire, stroke: mix(steel, ink, 0.36), width: 2.5 },
          { d: spring.grip, stroke: mix(steel, ink, 0.62), width: 5.4 },
        ]
      : []),
  ];
}

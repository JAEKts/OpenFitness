import type { ExerciseDrawing } from '../db/drawings.ts';
import type { Shape } from './barbell-art.ts';
import { mix, night, shades, shadow, type Theme } from './palette.ts';

/** What the art is colored with, out of the theme. */
type Tone = 'pale' | 'steel' | 'iron' | 'red' | 'yellow' | 'green' | 'blue';

/**
 * A part of a picture, as an SVG path on a grid of 120 by 120. `far` is the side that faces away from the light, which
 * comes from the left, and it's drawn in a darker tone. `marks` are lines in that same tone.
 */
type Part = { d: string; tone: Tone; far?: string; marks?: string[]; thick?: number };

// Everything is seen straight from the front or from above, with solid colors, like the barbell in the app's icon.
const pictures = {
  pot: [
    { tone: 'iron', d: 'M8 58h16v11H13.5a5.5 5.5 0 0 1-5.5-5.5ZM112 58H96v11h10.5a5.5 5.5 0 0 0 5.5-5.5Z' },
    {
      tone: 'steel',
      d: 'M20 50h80v38a12 12 0 0 1-12 12H32a12 12 0 0 1-12-12Z',
      far: 'M86 50h14v38a12 12 0 0 1-12 12H76a10 10 0 0 0 10-10Z',
    },
    {
      tone: 'pale',
      d: 'M18 50c2-14 20-22 42-22s40 8 42 22Z',
      far: 'M88 50h14c-2-10-11-17-24-20c6 4 10 11 10 20Z',
    },
    { tone: 'iron', d: 'M52 18h16v6a4 4 0 0 1-4 4h-8a4 4 0 0 1-4-4Z' },
  ],
  jar: [
    {
      tone: 'pale',
      d: 'M32 36h56c6 4 10 10 10 18v36a12 12 0 0 1-12 12H34a12 12 0 0 1-12-12V54c0-8 4-14 10-18Z',
      far: 'M76 36h12c6 4 10 10 10 18v36a12 12 0 0 1-12 12H74a12 12 0 0 0 12-12V54c0-8-4-14-10-18Z',
    },
    {
      tone: 'red',
      d: 'M28 18h64a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H28a4 4 0 0 1-4-4V22a4 4 0 0 1 4-4Z',
      far: 'M82 18h10a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H82Z',
    },
    { tone: 'red', d: 'M22 58h76v30H22Z', far: 'M86 58h12v30H86Z' },
    { tone: 'pale', d: 'M34 64h40v18H34Z' },
    { tone: 'iron', d: 'M38 67h3v12h-3ZM44 67h5v12h-5ZM52 67h2v12h-2ZM57 67h5v12h-5ZM65 67h2v12h-2Z' },
  ],
  apple: [
    {
      tone: 'red',
      d: 'M60 42c-9-8-32-8-36 16c-4 22 11 44 25 44c5 0 7-3 11-3s6 3 11 3c14 0 29-22 25-44c-4-24-27-24-36-16Z',
      far: 'M78 37c10 2 16 9 18 21c4 22-11 44-25 44c-3 0-5-1-7-2c12-4 22-22 20-40c-1-10-3-18-6-23Z',
    },
    { tone: 'iron', d: 'M57 42c0-9 2-16 8-22l6 4c-5 5-7 11-7 18Z' },
    { tone: 'green', d: 'M68 28c6-12 20-13 28-9c-4 12-18 16-28 9Z' },
  ],
  mug: [
    {
      tone: 'steel',
      d: 'M78 46h12a14 14 0 0 1 14 14v6a14 14 0 0 1-14 14h-12v-10h10a6 6 0 0 0 6-6v-2a6 6 0 0 0-6-6h-10Z',
    },
    {
      tone: 'pale',
      d: 'M22 32h60v50a14 14 0 0 1-14 14H36a14 14 0 0 1-14-14Z',
      far: 'M68 32h14v50a14 14 0 0 1-14 14h-12a12 12 0 0 0 12-12Z',
    },
    { tone: 'red', d: 'M22 48h60v14H22Z', far: 'M68 48h14v14H68Z' },
  ],
  bowl: [
    {
      tone: 'green',
      d: 'M26 56c-4-16 10-26 22-20c4-14 26-14 30 0c12-4 22 8 18 20Z',
      far: 'M78 36c12-4 22 8 18 20H82c4-8 2-16-4-20Z',
      marks: ['M48 36c4 4 6 10 6 18', 'M78 36c-4 4-7 10-7 18'],
      thick: 3,
    },
    { tone: 'red', d: 'M84 52a12 12 0 1 0-24 0v4h24Z', far: 'M84 52a12 12 0 0 0-10-11.8c4 4 4 10 3 15.8h7Z' },
    {
      tone: 'pale',
      d: 'M12 56h96c0 22-14 38-34 38H46C26 94 12 78 12 56Z',
      far: 'M94 56h14c0 22-14 38-34 38h-12c20 0 32-16 32-38Z',
    },
    { tone: 'steel', d: 'M44 94h32v6H44Z' },
  ],
  kettlebell: [
    {
      tone: 'steel',
      d: 'M44 18h32a14 14 0 0 1 13.800 16.300l-4.300 25.700h-11l3.600-24a7 7 0 0 0-6.900-8h-22.400a7 7 0 0 0-6.900 8l3.600 24h-11l-4.300-25.700A14 14 0 0 1 44 18Z',
      far: 'M76 18a14 14 0 0 1 13.800 16.300l-4.300 25.700h-11l3.600-24a7 7 0 0 0-6.900-8Z',
    },
    {
      tone: 'iron',
      d: 'M43 104a33 33 0 1 1 34 0Z',
      far: 'M78 48.200a33 33 0 0 1-1 55.800H65a33 33 0 0 0 13-55.800Z',
    },
    {
      tone: 'red',
      d: 'M60 62a14 14 0 1 0 0 28a14 14 0 1 0 0-28Z',
      far: 'M64 62.600a14 14 0 0 1 0 26.800a17 17 0 0 0 0-26.800Z',
    },
  ],
  clipboard: [
    {
      tone: 'iron',
      d: 'M28 18h64a8 8 0 0 1 8 8v74a8 8 0 0 1-8 8H28a8 8 0 0 1-8-8V26a8 8 0 0 1 8-8Z',
      far: 'M88 18h4a8 8 0 0 1 8 8v74a8 8 0 0 1-8 8h-4Z',
    },
    { tone: 'pale', d: 'M30 28h58v70H30Z', far: 'M80 28h8v70h-8Z' },
    { tone: 'steel', d: 'M46 12h28v6a4 4 0 0 0 4 4v10H42V22a4 4 0 0 0 4-4Z', far: 'M68 12h6v6a4 4 0 0 0 4 4v10H68Z' },
    { tone: 'green', d: 'M37 48l3-3l4 4l8-8l3 3l-11 11ZM37 66l3-3l4 4l8-8l3 3l-11 11Z' },
    { tone: 'steel', d: 'M60 45h16v4H60ZM60 63h16v4H60ZM38 81h12v4H38ZM60 81h16v4H60Z' },
  ],
  camera: [
    { tone: 'red', d: 'M24 26h14v8H24Z' },
    { tone: 'pale', d: 'M44 34l6-12h28l6 12Z', far: 'M72 34v-12h6l6 12Z' },
    {
      tone: 'steel',
      d: 'M18 34h84a8 8 0 0 1 8 8v46a8 8 0 0 1-8 8H18a8 8 0 0 1-8-8V42a8 8 0 0 1 8-8Z',
      far: 'M98 34h4a8 8 0 0 1 8 8v46a8 8 0 0 1-8 8h-4Z',
    },
    { tone: 'iron', d: 'M10 48h100v32H10Z', far: 'M98 48h12v32H98Z' },
    {
      tone: 'pale',
      d: 'M64 40a25 25 0 1 0 0 50a25 25 0 1 0 0-50Z',
      far: 'M72 41.300a25 25 0 0 1 0 47.400a29 29 0 0 0 0-47.400Z',
    },
    { tone: 'iron', d: 'M64 47a18 18 0 1 0 0 36a18 18 0 1 0 0-36Z' },
    {
      tone: 'blue',
      d: 'M64 54a11 11 0 1 0 0 22a11 11 0 1 0 0-22Z',
      far: 'M67 54.400a11 11 0 0 1 0 21.200a14 14 0 0 0 0-21.200Z',
    },
  ],
  tape: [
    { tone: 'pale', d: 'M60 90h52v14H60Z' },
    { tone: 'iron', d: 'M72 90h2.500v8H72ZM80 90h2.500v5H80ZM88 90h2.500v8H88ZM96 90h2.500v5H96ZM109 88h5v18h-5Z' },
    {
      tone: 'yellow',
      d: 'M44 22h16a34 34 0 0 1 34 34v44a4 4 0 0 1-4 4H18a8 8 0 0 1-8-8V56a34 34 0 0 1 34-34Z',
      far: 'M60 22a34 34 0 0 1 34 34v44a4 4 0 0 1-4 4h-8V56a34 34 0 0 0-26-33.700Z',
    },
    { tone: 'iron', d: 'M50 38a24 24 0 1 0 0 48a24 24 0 1 0 0-48Z' },
    {
      tone: 'pale',
      d: 'M50 46a16 16 0 1 0 0 32a16 16 0 1 0 0-32Z',
      far: 'M54 46.500a16 16 0 0 1 0 31a20 20 0 0 0 0-31Z',
    },
    { tone: 'iron', d: 'M50 57a5 5 0 1 0 0 10a5 5 0 1 0 0-10Z' },
  ],
  scale: [
    {
      tone: 'pale',
      d: 'M26 18h68a14 14 0 0 1 14 14v58a14 14 0 0 1-14 14H26a14 14 0 0 1-14-14V32a14 14 0 0 1 14-14Z',
      far: 'M90 18h4a14 14 0 0 1 14 14v58a14 14 0 0 1-14 14h-4a10 10 0 0 0 6-10V28a10 10 0 0 0-6-10Z',
    },
    { tone: 'iron', d: 'M36 26h48v12c0 8-10 12-24 12s-24-4-24-12Z' },
    { tone: 'pale', d: 'M44 31h3v7h-3ZM52 30h3v5h-3ZM65 30h3v5h-3ZM73 31h3v7h-3Z' },
    { tone: 'red', d: 'M58.500 47V31h3v16Z' },
    {
      tone: 'steel',
      d: 'M26 58h28v36H26ZM66 58h28v36H66Z',
      marks: ['M30 66h20M30 74h20M30 82h20M70 66h20M70 74h20M70 82h20'],
      thick: 3,
    },
  ],
  medal: [
    { tone: 'red', d: 'M26 8h24l20 42l-22 8Z' },
    { tone: 'red', d: 'M94 8H70L50 50l22 8Z', far: 'M94 8H82L60 54l12 4Z' },
    {
      tone: 'yellow',
      d: 'M60 46a33 33 0 1 0 0 66a33 33 0 1 0 0-66Z',
      far: 'M68 47a33 33 0 0 1 0 64a38 38 0 0 0 0-64Z',
      marks: ['M60 56a23 23 0 1 0 0 46a23 23 0 1 0 0-46Z'],
      thick: 4,
    },
  ],
} satisfies Record<string, Part[]>;

export type Picture = keyof typeof pictures;
export const allPictures = Object.keys(pictures) as Picture[];

/** A picture as colored paths, in the theme that's on. */
export const pictureShapes = (name: Picture, theme: Theme): Shape[] =>
  (pictures[name] as Part[]).flatMap(({ d, tone, far, marks = [], thick = 3 }) => {
    const shade = mix(theme[tone], tone in shades ? shades[tone as keyof typeof shades] : night, 0.24);
    return [
      { d, fill: theme[tone] },
      ...(far ? [{ d: far, fill: shade }] : []),
      ...marks.map((mark) => ({ d: mark, stroke: shade, width: thick })),
    ];
  });

/** Someone doing an exercise, in the same style: gray, with weights in the color of protein, and lines around it. */
export const drawingShapes = (drawing: ExerciseDrawing, theme: Theme): Shape[] =>
  (
    [
      ['body', theme.body],
      ['cloth', theme.cloth],
      ['steel', theme.metal],
      ['pad', theme.iron],
      ['weight', theme.red],
      ['dark', shadow],
      ['line', theme.outline],
      ['wire', theme.wire],
      ['bar', theme.metal],
    ] as const
  ).flatMap(([part, fill]) => (drawing[part] === null ? [] : [{ d: drawing[part], fill }]));

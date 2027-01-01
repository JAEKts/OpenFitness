/**
 * Colour only ever carries data. Competition weight plates have a fixed colour code, and here it
 * stands for what you logged: red is protein, blue is carbs, yellow is fat, green is done.
 * Everything else is ink on chalk, or chalk on rubber flooring in dark mode.
 */
const chalk = {
  ground: '#ECEEED',
  /** The blocks on it, each with what belongs together. */
  card: '#FFFFFF',
  /** Around a block. Only high contrast has one that shows. */
  cardEdge: 'transparent',
  /** In a box to type in. */
  field: '#F4F5F4',
  /** What you picked, and buttons next to the main one. */
  tone: '#DFE3E5',
  ink: '#1C1F22',
  quiet: '#545B61',
  /** Between things. It only has to be there, not to be seen by everyone. */
  line: '#DADEE0',
  /** Around a box to type in, or something to choose. At least 3 to 1 against what's next to it. */
  edge: '#7A8389',
  /** Under your finger. */
  press: 'rgba(28, 31, 34, 0.12)',
  /** What you typed in went wrong. */
  problem: '#C8202F',
  steel: '#9BA4AA',
  /** The other grays of the art: enamel and paper, and rubber and iron. */
  pale: '#CBD1D5',
  iron: '#4A5157',
  /** The figure that shows the exercises: its body, what it wears, and the lines around it. */
  body: '#C6CDD2',
  cloth: '#5A6167',
  outline: '#22282C',
  /** Its bench and bar, and the cables of a machine. */
  metal: '#DFE3E6',
  wire: '#22282C',
  red: '#C8202F',
  blue: '#1D5FBF',
  yellow: '#F5BD1F',
  /** Around yellow. On its own it's hard to tell from chalk. */
  yellowEdge: '#8F6A00',
  green: '#1B7F45',
  /** Lettering on red, blue and green plates, and on yellow ones. At least 4.5 to 1. */
  onPlate: '#FFFFFF',
  onYellow: '#1C1F22',
};
export type Theme = typeof chalk;

const rubber: Theme = {
  ground: '#1B1E20',
  card: '#272B2E',
  cardEdge: 'transparent',
  field: '#32373B',
  tone: '#3E454A',
  ink: '#F4F5F3',
  quiet: '#A9B0B5',
  line: '#3A4044',
  edge: '#858E94',
  press: 'rgba(244, 245, 243, 0.14)',
  problem: '#F47C88',
  steel: '#828B91',
  pale: '#C9CFD3',
  iron: '#59626A',
  body: '#8F989E',
  cloth: '#454D53',
  outline: '#15181A',
  metal: '#C9CFD3',
  wire: '#8F989E', // an outline's color would hardly show on rubber
  red: '#D93142',
  blue: '#2D73D8',
  yellow: '#F5BD1F',
  yellowEdge: '#F5BD1F', // on rubber, yellow stands out by itself
  green: '#24854B',
  onPlate: '#FFFFFF',
  onYellow: '#1C1F22',
};

/** Dark mode with the pixels off, for the kind of screen that saves power that way. */
const black: Partial<Theme> = {
  ground: '#000000',
  card: '#17191B',
  field: '#222629',
  tone: '#333A3E',
  line: '#2C3135',
  edge: '#7C858B',
};

/** Text at 7 to 1 or more, and lines you can't miss. */
const sharpChalk: Partial<Theme> = {
  ground: '#FFFFFF',
  card: '#FFFFFF',
  cardEdge: '#7F888E',
  field: '#FFFFFF',
  tone: '#D3D8DB',
  ink: '#000000',
  quiet: '#363C41',
  line: '#7F888E',
  edge: '#363C41',
  problem: '#A3121F',
  steel: '#6B747A',
  red: '#B01625',
  blue: '#174F9F',
  yellowEdge: '#6B4F00',
  green: '#125C32',
  onYellow: '#000000',
};
/** In the dark, brighter plates stand out more, and then the lettering on them has to be dark. */
const sharpRubber: Partial<Theme> = {
  ground: '#16181A',
  card: '#16181A',
  cardEdge: '#7C858B',
  field: '#16181A',
  tone: '#3A4045',
  ink: '#FFFFFF',
  quiet: '#D9DEE1',
  line: '#7C858B',
  edge: '#D9DEE1',
  problem: '#FF9AA4',
  steel: '#A4ADB3',
  red: '#FF8791',
  blue: '#8AB8FF',
  yellow: '#FFD24A',
  yellowEdge: '#FFD24A',
  green: '#68D49A',
  onPlate: '#000000',
  onYellow: '#000000',
};

/**
 * Orange for red and teal for green. With the usual two, people who see red and green alike can only tell them
 * apart by how dark they are.
 */
const clear = {
  chalk: { red: '#C04A00', green: '#00735C' },
  rubber: { red: '#C6520A', green: '#0C8474' },
  sharpChalk: { red: '#9A3A00', green: '#00594A' },
  sharpRubber: { red: '#FF9A5C', green: '#4FD1C1' },
};

/** A colour between two others: `share` is how much there is of the second one, out of 1. */
export function mix(one: string, other: string, share: number): string {
  const parts = (colour: string) => [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
  const second = parts(other);
  const mixed = parts(one).map((value, i) => Math.round(value + (second[i]! - value) * share));
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

/** Over the side of someone that faces away from the light. */
export const shadow = 'rgba(10, 16, 20, 0.2)';

/** What colours turn to in the shade: steel to nearly black, and the plates to a deep shade of their own. */
export const night = '#1E272D';
export const shades = { red: '#4A0010', blue: '#051C4F', yellow: '#8A4A00', green: '#00301A' };

export type Look = { base: 'light' | 'dark' | 'black'; highContrast: boolean; clearColors: boolean };

const made = new Map<string, Theme>();

/** All the colours for how someone wants the app to look. The same choices always give the same object. */
export function themeFor({ base, highContrast, clearColors }: Look): Theme {
  const key = `${base} ${highContrast} ${clearColors}`;
  if (!made.has(key)) {
    const isLight = base === 'light';
    const colours = clear[isLight ? (highContrast ? 'sharpChalk' : 'chalk') : highContrast ? 'sharpRubber' : 'rubber'];
    made.set(key, {
      ...(isLight ? chalk : rubber),
      ...(highContrast && (isLight ? sharpChalk : sharpRubber)),
      ...(base === 'black' && (highContrast ? { ground: '#000000', card: '#000000', field: '#000000' } : black)),
      ...(clearColors && colours),
    });
  }
  return made.get(key)!;
}

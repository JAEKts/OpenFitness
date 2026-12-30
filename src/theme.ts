import { useColorScheme, useWindowDimensions } from 'react-native';

/**
 * Colour only ever carries data. Competition weight plates have a fixed colour code, and here it
 * stands for what you logged: red is protein, blue is carbs, yellow is fat, green is done.
 * Everything else is ink on chalk, or chalk on rubber flooring in dark mode.
 */
const chalk = {
  ground: '#F4F5F3',
  field: '#FFFFFF',
  ink: '#1C1F22',
  quiet: '#5A6167',
  /** Between things. It only has to be there, not to be seen by everyone. */
  line: '#D3D7D9',
  /** Around a box to type in, or something to choose. At least 3 to 1 against what's next to it. */
  edge: '#7F888E',
  /** What you typed in went wrong. */
  problem: '#C8202F',
  steel: '#9BA4AA',
  red: '#C8202F',
  blue: '#1D5FBF',
  yellow: '#F5BD1F',
  /** Around yellow. On its own it's hard to tell from chalk. */
  yellowEdge: '#8F6A00',
  green: '#1B7F45',
};

const rubber: typeof chalk = {
  ground: '#232629',
  field: '#33383C',
  ink: '#F4F5F3',
  quiet: '#A9B0B5',
  line: '#3F454A',
  edge: '#7C858B',
  problem: '#F0707D',
  steel: '#828B91',
  red: '#D93142',
  blue: '#2D73D8',
  yellow: '#F5BD1F',
  yellowEdge: '#F5BD1F', // on rubber, yellow stands out by itself
  green: '#24854B',
};

/** Lettering on the plates, the same in light and dark. It's at least 4.5 to 1 on each of them. */
export const onPlate = { light: '#FFFFFF', dark: '#1C1F22' };

export type Theme = typeof chalk;
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? rubber : chalk);

/** Numbers and titles are set in Archivo Black, close to the lettering cast into plates. */
export const display = 'ArchivoBlack';

/** Space at the sides of every page. The loaded bar deliberately runs through it. */
export const gutter = 20;

/** How much bigger than usual the phone's text is set to, up to 2 on Android. */
export const useZoom = () => useWindowDimensions().fontScale;
/** From here on, things that normally sit side by side go under each other. */
export const isLarge = (zoom: number) => zoom > 1.35;

/** The names of the tabs grow with the phone's text, as far as four of them fit next to each other. */
export const mostTabZoom = 1.4;
/** How high the tabs are, without the room below them that the phone keeps for itself. */
export const tabBarHeight = (zoom: number) => Math.round(44 + 16 * Math.min(zoom, mostTabZoom));

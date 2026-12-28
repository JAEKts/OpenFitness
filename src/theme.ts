import { useColorScheme } from 'react-native';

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
  line: '#D3D7D9',
  steel: '#9BA4AA',
  red: '#C8202F',
  blue: '#1D5FBF',
  yellow: '#F5BD1F',
  green: '#1B7F45',
};

const rubber: typeof chalk = {
  ground: '#232629',
  field: '#33383C',
  ink: '#F4F5F3',
  quiet: '#A9B0B5',
  line: '#3F454A',
  steel: '#828B91',
  red: '#D93142',
  blue: '#2F75DB',
  yellow: '#F5BD1F',
  green: '#2A9455',
};

/** Lettering on the plates, the same in light and dark. */
export const onPlate = { light: '#FFFFFF', dark: '#1C1F22' };

export type Theme = typeof chalk;
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? rubber : chalk);

/** Numbers and titles are set in Archivo Black, close to the lettering cast into plates. */
export const display = 'ArchivoBlack';

/** Space at the sides of every page. The loaded bar deliberately runs through it. */
export const gutter = 20;

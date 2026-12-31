import { createContext, useContext } from 'react';
import { useWindowDimensions } from 'react-native';

import { type Theme, themeFor } from './lib/palette';

export type { Theme };

/** The colours in use. The root layout works them out from the settings and the phone's own light or dark mode. */
export const ThemeContext = createContext<Theme>(themeFor({ base: 'light', highContrast: false, clearColors: false }));
export const useTheme = (): Theme => useContext(ThemeContext);

/** Numbers and titles are set in Archivo Black, close to the lettering cast into plates. */
export const display = 'ArchivoBlack';

/** Those are large to begin with, so they grow less than other text. */
export const mostBigZoom = 1.4;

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

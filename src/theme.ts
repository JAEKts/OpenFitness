import { createContext, useContext } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type Theme, themeFor } from './lib/palette';
import { roughWidth } from './lib/text';

export type { Theme };

/** The colours in use. The root layout works them out from the settings and the phone's own light or dark mode. */
export const ThemeContext = createContext<Theme>(themeFor({ base: 'light', highContrast: false, clearColors: false }));
export const useTheme = (): Theme => useContext(ThemeContext);

/** Numbers and titles are set in Archivo Black, close to the lettering cast into plates. */
export const display = 'ArchivoBlack';

/** Those are large to begin with, so they grow less than other text. */
export const mostBigZoom = 1.4;

/** Space at the sides of every page, and of every block on it. A line in a list runs through it, so it can be tapped. */
export const gutter = 16;
/** A line gets hard to read when it's longer, so on a wide screen the page keeps to the middle. */
export const widest = 600;
/** How wide what's on a page can be. On its side, a phone has its camera to the left or right. */
export function usePageWidth(): number {
  const { left, right } = useSafeAreaInsets();
  return Math.min(useWindowDimensions().width - left - right, widest) - 2 * gutter;
}
/** Whether it's a phone on its side. Then there's no room for much that stays put above or below a list. */
export const useIsLow = () => useWindowDimensions().height < 480;
/** Space between two blocks, and between two things in one. */
export const between = 8;
/** How round something is: a mark or a bar in a chart, a box or a chip, a button, a block. */
export const corner = { mark: 4, box: 8, button: 12, card: 16 };

/** How much bigger than usual the phone's text is set to, up to 2 on Android. */
export const useZoom = () => useWindowDimensions().fontScale;
/**
 * Whether a name still has room for its longest word beside what comes behind it, in a block. Android would sooner break
 * that word in two than put the rest below it.
 */
export function useFits(name: string, behind: string): boolean {
  const longest = Math.max(...name.split(' ').map(roughWidth));
  return (longest + roughWidth(behind)) * 16 * useZoom() + 16 <= usePageWidth() - 2 * gutter;
}
/** From here on, things that normally sit side by side go under each other. */
export const isLarge = (zoom: number) => zoom > 1.35;

/** The names of the tabs grow with the phone's text, as far as four of them fit next to each other. */
export const mostTabZoom = 1.4;
/** How high the tabs are, without the room below them that the phone keeps for itself. */
export function useTabBarHeight(): number {
  const zoom = Math.min(useZoom(), mostTabZoom);
  return useIsLow() ? 56 : Math.round(44 + 16 * zoom);
}

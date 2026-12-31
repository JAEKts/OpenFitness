import { type Href, router } from 'expo-router';
import { Keyboard } from 'react-native';

import { keepSpot } from '@/lib/screen-reader';

let sheets = 0;

/** Every sheet that's on the screen says so here, and calls what this gives back once it isn't anymore. */
export function sheetOpened(): () => void {
  sheets++;
  return () => void sheets--;
}

/**
 * Opens a page. An iPhone remembers that you were typing on the page before, and opens the keyboard again
 * when you go back to it. So this puts it away first.
 */
export function openPage(page: Href) {
  keepSpot();
  Keyboard.dismiss();
  // Behind a sheet, Android wouldn't open the keyboard for a page that needs it, so the sheet goes away first.
  if (sheets > 0) setTimeout(() => router.push(page), 150);
  else router.push(page);
}

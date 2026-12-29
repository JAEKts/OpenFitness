import { type Href, router } from 'expo-router';
import { Keyboard } from 'react-native';

/**
 * Opens a page. An iPhone remembers that you were typing on the page before, and opens the keyboard again
 * when you go back to it. So this puts it away first.
 */
export function openPage(page: Href) {
  Keyboard.dismiss();
  router.push(page);
}

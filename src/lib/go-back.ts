import { router } from 'expo-router';

/** To the page before, or to Today when this page was opened by a link and there is none. */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

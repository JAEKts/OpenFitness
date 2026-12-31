import { useFocusEffect } from 'expo-router';
import { type RefObject, useCallback, useId, useRef } from 'react';
import { AccessibilityInfo, findNodeHandle, type HostInstance, Platform, TextInput } from 'react-native';

import { appWindow } from '../../modules/app-window';

/** Has a screen reader go on from something on a sheet that just opened, which it then says. */
export function readFrom(spot: HostInstance | null) {
  if (Platform.OS === 'ios' && spot) AccessibilityInfo.sendAccessibilityEvent(spot, 'focus');
  // On Android, React Native's own way does nothing in a sheet.
  const tag = appWindow && findNodeHandle(spot);
  if (tag != null) appWindow?.readFrom(tag).catch(() => {});
}

/** The page in front, by a name of its own. */
let inFront: string | null = null;

/** Remembers where a screen reader is on this page, for when you come back to it. */
export function keepSpot() {
  if (inFront !== null) appWindow?.keepSpot(inFront).catch(() => {});
}

type Ref = RefObject<HostInstance | null>;

/**
 * On a page that just opened, a screen reader starts with the title, so the first thing it says is where you are. On
 * one you come back to, it goes on from where it was. By itself, Android's would start at the top both times.
 */
export function useReaderStart(root: Ref, title: Ref, isOpened: boolean) {
  const page = useId();
  const wasAway = useRef(false);
  useFocusEffect(
    useCallback(() => {
      inFront = page;
      const start = () => {
        // When there's a box to type in, the reader is there already.
        if (Platform.OS === 'web' || TextInput.State.currentlyFocusedInput()) return;
        if (Platform.OS === 'ios' && isOpened && !wasAway.current && title.current) {
          AccessibilityInfo.sendAccessibilityEvent(title.current, 'focus');
        }
        const all = appWindow && findNodeHandle(root.current);
        const name = appWindow && isOpened ? findNodeHandle(title.current) : null;
        if (all != null) appWindow?.startPage(wasAway.current ? page : null, all, name ?? null).catch(() => {});
      };
      const timer = setTimeout(start, 300); // once the page is there
      return () => {
        clearTimeout(timer);
        wasAway.current = true;
      };
    }, [page, root, title, isOpened]),
  );
}

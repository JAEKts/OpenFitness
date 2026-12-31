import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Whether the keyboard is up. */
export function useIsTyping(): boolean {
  const [isTyping, setIsTyping] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const listeners = [
      Keyboard.addListener('keyboardDidShow', () => setIsTyping(true)),
      Keyboard.addListener('keyboardDidHide', () => setIsTyping(false)),
    ];
    return () => listeners.forEach((listener) => listener.remove());
  }, []);
  return isTyping;
}

/**
 * How much room a bar at the bottom of a page keeps free for the phone's own buttons. The keyboard is in front
 * of those, so none while it's up. On an iPhone, the page itself already takes care of that.
 */
export function useRoomBelow(): number {
  const { bottom } = useSafeAreaInsets();
  return useIsTyping() && Platform.OS === 'android' ? 0 : bottom;
}

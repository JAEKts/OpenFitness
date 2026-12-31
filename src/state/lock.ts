import * as Phone from 'expo-local-authentication';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useSettings } from '@/state/settings';

/** Whether there's anything to lock the app with: the phone's own fingerprint, face, PIN, pattern or password. */
export const canLock = async (): Promise<boolean> =>
  (await Phone.getEnrolledLevelAsync()) !== Phone.SecurityLevel.NONE;

let isOutside = false;
/** For something outside the app that the app itself asks for, such as picking a file. That isn't being away. */
export async function stepOut<T>(task: () => Promise<T>): Promise<T> {
  isOutside = true;
  try {
    return await task();
  } finally {
    setTimeout(() => (isOutside = false), 1000); // the phone may only say that the app is back after this
  }
}

/** Whether the app is locked now, and a way to ask the phone who's there. */
export function useLock(): { isLocked: boolean; unlock: () => void } {
  const { lockAfter } = useSettings();
  const [isLocked, setIsLocked] = useState(lockAfter !== null);
  const leftAt = useRef<number | null>(null);
  const isAsking = useRef(false); // which can count as being away as well

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (isAsking.current || isOutside || lockAfter === null) return;
      if (state === 'active') {
        if (leftAt.current !== null && Date.now() - leftAt.current >= lockAfter * 60_000) setIsLocked(true);
        leftAt.current = null;
      } else {
        leftAt.current ??= Date.now();
        if (lockAfter === 0) setIsLocked(true);
      }
    });
    return () => listener.remove();
  }, [lockAfter]);

  const unlock = useCallback(async () => {
    if (isAsking.current) return;
    isAsking.current = true;
    try {
      const { success } = await Phone.authenticateAsync({
        promptMessage: 'Unlock OpenFitness',
        requireConfirmation: false,
      });
      // With the lock taken off the phone, there's nothing to show anymore, and that shouldn't cost anyone their data.
      if (success || !(await canLock())) {
        leftAt.current = null;
        setIsLocked(false);
      }
    } finally {
      isAsking.current = false;
    }
  }, []);

  return { isLocked: isLocked && lockAfter !== null, unlock };
}

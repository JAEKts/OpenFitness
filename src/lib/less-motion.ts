import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Whether someone turned animations off in their phone's settings. */
export function useLessMotion(): boolean {
  const [isOn, setOn] = useState(false);
  useEffect(() => {
    let isGone = false;
    AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (!isGone) setOn(on);
    });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setOn);
    return () => {
      isGone = true;
      listener.remove();
    };
  }, []);
  return isOn;
}

import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';

import { useLessMotion } from '@/lib/less-motion';
import { useHasSheet } from '@/lib/open-page';

/** In milliseconds: how long it takes, and how long it waits for its page to be there. */
const motion = { takes: 700, waits: 250 };

/**
 * Levels that move to where they should be, so you see what the food you just added did. They only move on a page that's
 * in front, and not when they're suddenly about something else, such as another day.
 */
export function useFilling(goal: number[], about: string): number[] {
  const isStill = useLessMotion();
  const hasSheet = useHasSheet();
  const isInFront = useIsFocused() && !hasSheet;
  const [shown, setShown] = useState({ about, levels: goal });
  if (shown.about !== about) setShown({ about, levels: goal });

  const move = useEffectEvent(() => {
    const from = shown.levels;
    if (!isInFront || from.every((level, i) => level === goal[i])) return;
    if (isStill) return setShown({ about, levels: goal });
    let began: number | undefined;
    let frame = requestAnimationFrame(function step(now) {
      began ??= now + motion.waits;
      const part = Math.min(1, Math.max(0, (now - began) / motion.takes));
      const eased = 1 - (1 - part) ** 3;
      if (part > 0) setShown({ about, levels: goal.map((level, i) => from[i]! + (level - from[i]!) * eased) });
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  });
  const levels = goal.join(' ');
  useEffect(() => move(), [levels, about, isInFront, isStill]);

  return shown.about === about ? shown.levels : goal;
}

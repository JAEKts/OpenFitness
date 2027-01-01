import { useEffect } from 'react';
import { AppState } from 'react-native';

import { homeWidget, type WidgetName } from '../../modules/home-widget';
import { widgetData } from '@/db/widget';
import { workoutWidgetData } from '@/db/workout-widget';
import { today } from '@/lib/dates';
import { themeFor } from '@/lib/palette';
import { phonesFirstWeekday } from '@/lib/weekdays';
import { type Databases, useChange, useDatabases } from '@/state/database';
import { settings, useSettings } from '@/state/settings';

/** What each widget was given last. The phone keeps that itself. */
const given: Partial<Record<WidgetName, string>> = {};

function give({ db, ref }: Databases) {
  const { theme, highContrast, clearColors, weekStart } = settings();
  const look = (base: 'light' | 'dark') =>
    themeFor({ base: theme === 'phone' ? base : theme, highContrast, clearColors });
  const looks = { light: look('light'), dark: look('dark') };
  hand('day', () => widgetData(db, today(), looks));
  hand('workout', () => workoutWidgetData(db, ref, today(), weekStart ?? phonesFirstWeekday, looks));
}

function hand(which: WidgetName, make: () => unknown) {
  if (!homeWidget) return;
  // Once each time the app starts, so that there's something to show when someone adds the widget later on.
  if (given[which] !== undefined && !homeWidget.isUsed(which)) return;
  const next = JSON.stringify(make());
  if (next === given[which]) return;
  given[which] = next;
  homeWidget.set(which, next);
}

/** Keeps the widgets on the home screen up to date. */
export function WidgetSync() {
  const data = useDatabases();
  const change = useChange();
  const { theme, highContrast, clearColors, weekStart } = useSettings();
  useEffect(() => {
    // Not right away, since whatever you just did in the app goes first. When you leave it, it can't wait.
    const timer = setTimeout(() => give(data), 800);
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active') give(data);
    });
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [data, change, theme, highContrast, clearColors, weekStart]);
  return null;
}

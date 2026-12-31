import { useEffect } from 'react';
import { AppState } from 'react-native';

import { homeWidget } from '../../modules/home-widget';
import { widgetData } from '@/db/widget';
import { today } from '@/lib/dates';
import { themeFor } from '@/lib/palette';
import { type Databases, useChange, useDatabases } from '@/state/database';
import { settings, useSettings } from '@/state/settings';

/** What the widget was given last. The phone keeps that itself. */
let given: string | null = null;

function give({ db }: Databases) {
  if (!homeWidget) return;
  // Once each time the app starts, so that there's something to show when someone adds the widget later on.
  if (given !== null && !homeWidget.isUsed()) return;
  const { theme, highContrast, clearColors } = settings();
  const look = (base: 'light' | 'dark') =>
    themeFor({ base: theme === 'phone' ? base : theme, highContrast, clearColors });
  const next = JSON.stringify(widgetData(db, today(), { light: look('light'), dark: look('dark') }));
  if (next === given) return;
  given = next;
  homeWidget.set(next);
}

/** Keeps the widget on the home screen up to date. */
export function WidgetSync() {
  const data = useDatabases();
  const change = useChange();
  const { theme, highContrast, clearColors } = useSettings();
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
  }, [data, change, theme, highContrast, clearColors]);
  return null;
}

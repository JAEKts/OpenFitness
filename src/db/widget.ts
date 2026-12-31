import { barbellEnd, halfBar, type Shape } from '../lib/barbell-art.ts';
import { addDays, type Day } from '../lib/dates.ts';
import { macroColour, macroName, macros } from '../lib/macros.ts';
import { showNumber } from '../lib/numbers.ts';
import { shades, type Theme } from '../lib/palette.ts';
import { addTotals, getEntries } from './diary.ts';
import { getNetCarbs } from './profile.ts';
import { getDayTargets } from './training-plan.ts';
import type { Db } from './types.ts';

/** The colors of the app when the phone is in light mode, and in dark mode. They can be the same ones. */
type Looks = { light: Theme; dark: Theme };
type WidgetDay = {
  day: Day;
  kcal: string;
  text: string;
  macros: { name: string; left: string }[];
  /** Which of `bars` it has. */
  bar: { light: number; dark: number };
};
/** Everything the widget shows, worked out. It has no way to look anything up, or to know what a macro is. */
export type WidgetData = {
  colors: Record<keyof Looks, { ground: string; ink: string; quiet: string; macros: string[] }>;
  halfBar: number;
  bars: Shape[][];
  days: WidgetDay[];
};

/** Today and the seven days after it, so that the widget is still right on a morning before the app was opened. */
export function widgetData(db: Db, today: Day, looks: Looks): WidgetData {
  const net = getNetCarbs(db);
  const bars: Shape[][] = [];
  const places = new Map<string, number>();
  /** The same drawing only goes in once. Most days are still empty. */
  function place(bar: Shape[]): number {
    const key = JSON.stringify(bar);
    if (!places.has(key)) places.set(key, bars.push(bar) - 1);
    return places.get(key)!;
  }

  const days = Array.from({ length: 8 }, (_, i): WidgetDay => {
    const day = addDays(today, i);
    const totals = addTotals(getEntries(db, day), net);
    const { targets } = getDayTargets(db, day);
    const over = (left: number) => `${showNumber(Math.abs(left))} ${left < 0 ? 'g over' : 'g left'}`;
    const kcalLeft = targets && Math.round(targets.kcal) - Math.round(totals.kcal.amount);
    const barFor = (theme: Theme) =>
      place(
        barbellEnd(
          macros.map((macro) => {
            const colour = macroColour[macro];
            const filled = targets && targets[macro] > 0 ? Math.min(1, totals[macro].amount / targets[macro]) : 0;
            // To the whole percent, which is as much as anyone can see.
            return { key: macro, colour: theme[colour], shade: shades[colour], filled: Math.round(filled * 100) / 100 };
          }),
          theme,
        ),
      );
    return {
      day,
      kcal: showNumber(Math.abs(kcalLeft ?? totals.kcal.amount)),
      text: kcalLeft === null ? 'kcal today' : kcalLeft < 0 ? 'kcal over' : 'kcal left',
      macros: macros.map((macro) => ({
        name: macroName(macro, net),
        left: targets
          ? over(Math.round(targets[macro]) - Math.round(totals[macro].amount))
          : `${showNumber(totals[macro].amount)} g`,
      })),
      bar: { light: barFor(looks.light), dark: barFor(looks.dark) },
    };
  });

  const colorsOf = (theme: Theme) => ({
    ...{ ground: theme.ground, ink: theme.ink, quiet: theme.quiet },
    macros: macros.map((macro) => theme[macroColour[macro]]),
  });
  return { colors: { light: colorsOf(looks.light), dark: colorsOf(looks.dark) }, halfBar, bars, days };
}

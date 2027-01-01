import type { Shape } from './barbell-art.ts';
import type { Theme } from './palette.ts';
import type { WeekDay } from './training-week.ts';

/** Seven places next to each other, this wide and this high. */
export const markPlace = { width: 44, height: 28 };

/** A circle out of two halves, which is as much as the widget can read. */
const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}A${r} ${r} 0 0 1 ${x - r} ${y}Z`;

/** The days of a week as one drawing for the widget: a tick when you trained, and a ring for what's still planned. */
export const weekMarks = (days: WeekDay[], theme: Theme): Shape[] =>
  days.flatMap(({ isDone, isPlanned }, i): Shape[] => {
    const [x, y] = [(i + 0.5) * markPlace.width, markPlace.height / 2];
    if (isDone) {
      return [
        { d: circle(x, y, 14), fill: theme.green },
        { d: `M${x - 5.5} ${y + 0.5}L${x - 1.8} ${y + 4.2}L${x + 5.5} ${y - 4}`, stroke: theme.onPlate, width: 2.2 },
      ];
    }
    return [
      isPlanned ? { d: circle(x, y, 13), stroke: theme.ink, width: 2 } : { d: circle(x, y, 2), fill: theme.edge },
    ];
  });

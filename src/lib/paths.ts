import { addMonths, type Day, dayNumber, fromDayNumber, monthLabel, shortDate, toMonth } from './dates.ts';

type XY = { x: number; y: number };
const short = (n: number) => String(Math.round(n * 10) / 10);

/** The shapes a chart is drawn with, as SVG paths. One path holds a whole line, or all the bars of a colour. */
export const linePath = (points: XY[]) =>
  points.map(({ x, y }, i) => `${i === 0 ? 'M' : 'L'}${short(x)} ${short(y)}`).join('');

export const bandPath = (top: XY[], bottom: XY[]) =>
  top.length === 0 ? '' : `${linePath(top)}${linePath([...bottom].reverse()).replace('M', 'L')}Z`;

export const dotsPath = (points: XY[], radius: number) =>
  points
    .map(
      ({ x, y }) =>
        `M${short(x - radius)} ${short(y)}a${radius} ${radius} 0 1 0 ${2 * radius} 0a${radius} ${radius} 0 1 0 ${-2 * radius} 0`,
    )
    .join('');

/** A bar with its top corners rounded, or square where another bar sits on top of it. */
export function barPath(left: number, right: number, top: number, bottom: number, round: number): string {
  const r = Math.max(0, Math.min(round, (right - left) / 2, bottom - top));
  return (
    `M${short(left)} ${short(bottom)}V${short(top + r)}q0 ${short(-r)} ${short(r)} ${short(-r)}` +
    `H${short(right - r)}q${short(r)} 0 ${short(r)} ${short(r)}V${short(bottom)}Z`
  );
}

/** The dates under a chart: weeks for a month of data, months for a year, years for more. */
export function dateMarks(from: Day, to: Day, room = 4): { day: Day; label: string }[] {
  const days = dayNumber(to) - dayNumber(from);
  if (days <= 45) {
    const every = Math.max(1, Math.ceil(days / 7 / room)) * 7;
    const marks = [];
    for (let number = dayNumber(to); number >= dayNumber(from); number -= every) {
      marks.unshift({ day: fromDayNumber(number), label: shortDate(fromDayNumber(number), to) });
    }
    return marks;
  }
  const months = [];
  for (let month = addMonths(toMonth(from), 1); `${month}-01` <= to; month = addMonths(month, 1)) months.push(month);
  const years = months.filter((month) => month.endsWith('-01'));
  if (years.length >= 2) {
    const every = Math.ceil(years.length / room);
    return years.filter((_, i) => i % every === 0).map((year) => ({ day: `${year}-01`, label: year.slice(0, 4) }));
  }
  const every = Math.ceil(months.length / room);
  return months
    .filter((_, i) => i % every === 0)
    .map((month) => ({ day: `${month}-01`, label: monthLabel(month, `${month}-01`).slice(0, 3) }));
}

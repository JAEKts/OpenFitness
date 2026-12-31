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

type Box = { left: number; top: number; width: number; height: number };
const point = (x: number, y: number) => `${short(x)} ${short(y)}`;

/** The right side of a box with round corners, from the level it's filled to down to the bottom. */
function rightSide({ left, top, width, height }: Box, r: number, level: number) {
  const [right, bottom] = [left + width, top + height];
  // How far a corner cuts in at that level.
  const deep = Math.max(0, top + r - level, level - (bottom - r));
  const cut = r - Math.sqrt(Math.max(0, r * r - deep * deep));
  const corner = (x: number, y: number) => `A${short(r)} ${short(r)} 0 0 1 ${point(x, y)}`;
  const isLow = level >= bottom - r;
  const isHigh = level < top + r;
  const side =
    `H${short(right - cut)}` +
    (isHigh ? corner(right, top + r) : '') +
    (isLow ? '' : `V${short(bottom - r)}`) +
    corner(right - r, bottom);
  return { side, cut, corner, isLow, isHigh, bottom };
}
const levelOf = ({ top, height }: Box, filled: number) => top + height * (1 - Math.min(1, filled));

/** A box with round corners, but only as much of it as there is from the bottom up: a share out of 1. */
export function filledPath(box: Box, r: number, filled = 1): string {
  const { left, top } = box;
  const level = levelOf(box, filled);
  const { side, cut, corner, isLow, isHigh, bottom } = rightSide(box, r, level);
  const back = isLow
    ? corner(left + cut, level)
    : corner(left, bottom - r) + (isHigh ? `V${short(top + r)}${corner(left + cut, level)}` : '');
  return `M${point(left + cut, level)}${side}H${short(left + r)}${back}Z`;
}

/** The strip along the right side of that box. It can't be narrower than the corners are round. */
export function farEdgePath(box: Box, r: number, width: number, filled = 1): string {
  const start = box.left + box.width - width;
  return `M${point(start, levelOf(box, filled))}${rightSide(box, r, levelOf(box, filled)).side}H${short(start)}Z`;
}

/** A spring clip on a bar that's halfway up: three turns of wire around it, and an arm with a grip that leans out. */
export function clipPaths(left: number): { wire: string; grip: string } {
  const coil = [1.7, 5.1, 8.5].map((x) => `M${point(left + x - 0.8, 61.6)}L${point(left + x + 0.8, 38.4)}`);
  const bend = point(left + 12.3, 30.8);
  const grip = `L${point(left + 20, 13.6)}`;
  return { wire: `${coil.join('')}L${bend}${grip}`, grip: `M${bend}${grip}` };
}

/** Lines that cross each other at an angle, like the grip on a bar. */
export function crossedPath(left: number, right: number, top: number, height: number, every: number): string {
  let path = '';
  for (let x = left; x + height <= right; x += every) {
    path += `M${short(x)} ${short(top)}l${height} ${height}M${short(x + height)} ${short(top)}l${-height} ${height}`;
  }
  return path;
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

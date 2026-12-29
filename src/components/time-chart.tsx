import { useRef, useState } from 'react';
import { type GestureResponderEvent, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { Big, Txt } from '@/components/ui';
import { type Day, dayLabel, dayNumber, fromDayNumber, monthLabel, shortDate, toMonth } from '@/lib/dates';
import { bandPath, barPath, dateMarks, dotsPath, linePath } from '@/lib/paths';
import { daysIn, startOf, type Step } from '@/lib/scale';
import { firstWeekday } from '@/lib/weekdays';
import { type Theme, useTheme } from '@/theme';

/** `at` counts days, so the middle of a day is its number and a half. */
type At<T> = { at: number } & T;
export type Mark = { colour: keyof Theme } & (
  | { kind: 'line'; points: At<{ value: number }>[]; dashed?: boolean }
  | { kind: 'dots'; points: At<{ value: number }>[]; size?: number }
  | { kind: 'band'; points: At<{ low: number; high: number }>[] }
  /** `under` is where a stacked bar starts. Faint ones aren't complete. */
  | { kind: 'bars'; bars: At<{ value: number; under?: number; faint?: boolean; capped?: boolean }>[] }
);

/** What a row says for a date, a smaller line under it, and where the dot goes. */
export type Reading = { text: string; more?: string; at?: number; value?: number; day?: Day };

export type Row = {
  title: string;
  height: number;
  /** Round numbers from the bottom of the row to the top. */
  ticks: number[];
  tick: (value: number) => string;
  marks: Mark[];
  /** For the date under your finger, or the latest when there's none. */
  read: (day: Day | null) => Reading | null;
};

/** Room for the numbers along the right side. */
const side = 50;
const dates = 22;
const titleHeight = 30;

type Props = {
  from: Day;
  to: Day;
  /** What one bar stands for, and how far the marker jumps. */
  step: Step;
  rows: Row[];
  /** What a screen reader says in place of the picture. */
  spoken: string;
  /** What the latest numbers are from, when that isn't today or this week. */
  latest?: string;
  /** Says how to look back. Once on a page is enough. */
  hint?: boolean;
};

/**
 * One or more rows over the same dates, so you can see what moved together. Hold or drag to look back:
 * the numbers beside the titles follow your finger.
 */
export function TimeChart({ from, to, step, rows, spoken, latest, hint = false }: Props) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const [chosen, setChosen] = useState<Day | null>(null);
  const touch = useRef<{ x: number; y: number; before: Day | null; wait: ReturnType<typeof setTimeout> } | null>(null);

  const first = dayNumber(startOf(from, step, firstWeekday));
  const lastStep = startOf(to, step, firstWeekday);
  const last = dayNumber(lastStep) + daysIn(lastStep, step);
  const plot = Math.max(0, width - side);
  const x = (at: number) => ((at - first) / (last - first)) * plot;
  const middleOf = (day: Day) => dayNumber(day) + daysIn(day, step) / 2;
  // A chart can change under your finger, for example to fewer weeks.
  const day = chosen !== null && dayNumber(chosen) >= first && dayNumber(chosen) < last ? chosen : null;

  const dayAt = (position: number): Day => {
    const number = Math.floor(first + (position / plot) * (last - first));
    return startOf(fromDayNumber(Math.min(dayNumber(to), Math.max(first, number))), step, firstWeekday);
  };
  const start = ({ nativeEvent: { locationX, pageY } }: GestureResponderEvent) => {
    const show = () => setChosen(dayAt(locationX));
    touch.current = { x: locationX, y: pageY, before: day, wait: setTimeout(show, 150) };
  };
  const move = ({ nativeEvent: { locationX } }: GestureResponderEvent) => {
    if (touch.current && Math.abs(locationX - touch.current.x) > 4) {
      clearTimeout(touch.current.wait);
      setChosen(dayAt(locationX));
    }
  };
  const end = ({ nativeEvent: { locationX } }: GestureResponderEvent) => {
    if (!touch.current) return;
    clearTimeout(touch.current.wait);
    const next = dayAt(locationX);
    // A second tap on the same date goes back to the latest.
    setChosen(touch.current.before === next ? null : next);
    touch.current = null;
  };
  const stop = () => {
    // The page started scrolling, so this wasn't about the chart.
    if (touch.current) {
      clearTimeout(touch.current.wait);
      setChosen(touch.current.before);
    }
    touch.current = null;
  };

  return (
    <View>
      <View style={styles.when}>
        <Txt kind="small" quiet style={styles.grow}>
          {day === null
            ? `${latest ?? { day: 'Today', week: 'This week', month: 'This month' }[step]}${hint ? '. Hold or drag to look back.' : ''}`
            : stepLabel(rows[0]?.read(day)?.day ?? day, step)}
        </Txt>
        {day !== null && (
          <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setChosen(null)}>
            <Txt kind="small" style={styles.latest}>
              Latest
            </Txt>
          </Pressable>
        )}
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={spoken}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => true}
        onResponderGrant={start}
        onResponderMove={move}
        onResponderRelease={end}
        onResponderTerminate={stop}>
        {/* The children let touches through, so positions are always counted from this view. */}
        <View style={styles.untouched}>
          {rows.map((row) => (
            <ChartRow key={row.title} row={row} plot={plot} x={x} day={day} slot={x(daysIn(lastStep, step)) - x(0)} />
          ))}
          <View style={styles.dates}>
            {plot > 0 &&
              dateMarks(fromDayNumber(first), to).map(({ day: mark, label }) => {
                const middle = x(dayNumber(mark) + (step === 'day' ? 0.5 : 0));
                return middle < 14 || middle > plot - 6 ? null : (
                  <Txt
                    key={mark}
                    kind="small"
                    quiet
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.15}
                    style={[styles.date, { left: middle - 36 }]}>
                    {label}
                  </Txt>
                );
              })}
          </View>
          {day !== null && (
            <View
              style={[styles.marker, { left: Math.min(plot, x(middleOf(day))) - 0.5, backgroundColor: theme.ink }]}
            />
          )}
        </View>
      </View>
    </View>
  );
}

function stepLabel(day: Day, step: Step): string {
  if (step === 'day') return dayLabel(day);
  return step === 'week' ? `Week of ${shortDate(day)}` : monthLabel(toMonth(day));
}

type RowProps = { row: Row; plot: number; x: (at: number) => number; day: Day | null; slot: number };

function ChartRow({ row, plot, x, day, slot }: RowProps) {
  const theme = useTheme();
  const { title, height, ticks, tick, marks, read } = row;
  const [low, high] = [ticks[0]!, ticks.at(-1)!];
  const y = (value: number) => 2 + (1 - (value - low) / (high - low)) * (height - 4);
  const reading = read(day);
  const dot = day !== null && reading?.at !== undefined && reading.value !== undefined ? reading : null;
  // In a low row, only the lowest and highest numbers have room.
  const named = height / ticks.length < 17 ? [low, high] : ticks;

  return (
    <View style={styles.row}>
      <View style={styles.title}>
        <Txt style={styles.name}>{title}</Txt>
        <Big size={17} maxFontSizeMultiplier={1.2}>
          {reading?.text ?? '–'}
        </Big>
      </View>
      {reading?.more !== undefined && (
        <Txt kind="small" quiet style={styles.more}>
          {reading.more}
        </Txt>
      )}
      <View style={{ height }}>
        {plot > 0 && (
          <Svg width={plot} height={height}>
            {ticks.map((value) => (
              <Line key={value} x1={0} x2={plot} y1={y(value)} y2={y(value)} stroke={theme.line} strokeWidth={1} />
            ))}
            {marks.map((mark, i) => (
              <Shape key={i} mark={mark} x={x} y={y} slot={slot} />
            ))}
            {dot && (
              <Path
                d={dotsPath([{ x: x(dot.at!), y: y(dot.value!) }], 5)}
                fill={theme.ink}
                stroke={theme.ground}
                strokeWidth={2}
              />
            )}
          </Svg>
        )}
        {named.map((value) => (
          <Txt
            key={value}
            kind="small"
            quiet
            numberOfLines={1}
            maxFontSizeMultiplier={1.1}
            style={[styles.tick, { top: Math.min(height - 12, Math.max(-6, y(value) - 9)) }]}>
            {tick(value)}
          </Txt>
        ))}
      </View>
    </View>
  );
}

type ShapeProps = { mark: Mark; x: (at: number) => number; y: (value: number) => number; slot: number };

function Shape({ mark, x, y, slot }: ShapeProps) {
  const theme = useTheme();
  const colour = theme[mark.colour];
  const placed = (points: At<{ value: number }>[]) => points.map(({ at, value }) => ({ x: x(at), y: y(value) }));
  switch (mark.kind) {
    case 'line':
      // One day of data isn't a line yet.
      if (mark.points.length === 1) return <Path d={dotsPath(placed(mark.points), 3)} fill={colour} />;
      return (
        <Path
          d={linePath(placed(mark.points))}
          fill="none"
          stroke={colour}
          strokeWidth={mark.dashed ? 1.5 : 2}
          strokeDasharray={mark.dashed ? [6, 4] : undefined}
          strokeLinejoin="round"
          strokeLinecap={mark.dashed ? 'butt' : 'round'}
        />
      );
    case 'dots':
      return <Path d={dotsPath(placed(mark.points), mark.size ?? 2.5)} fill={colour} />;
    case 'band':
      return (
        <Path
          d={bandPath(
            mark.points.map(({ at, high }) => ({ x: x(at), y: y(high) })),
            mark.points.map(({ at, low }) => ({ x: x(at), y: y(low) })),
          )}
          fill={colour}
          fillOpacity={0.3}
        />
      );
    case 'bars': {
      // Bars get a gap between them, and never get wider than a thumb.
      const half = Math.max(1, Math.min(24, slot - Math.max(1, Math.min(4, slot * 0.2)))) / 2;
      const path = (faint: boolean) =>
        mark.bars
          .filter((bar) => (bar.faint ?? false) === faint && bar.value > (bar.under ?? 0))
          .map(({ at, value, under = 0, capped = true }) => {
            const bottom = y(under) - (under > 0 ? 1 : 0);
            const top = Math.min(bottom, y(value) + (capped ? 0 : 1));
            return barPath(x(at) - half, x(at) + half, top, bottom, capped ? 3 : 0);
          })
          .join('');
      return (
        <>
          <Path d={path(false)} fill={colour} />
          <Path d={path(true)} fill={colour} fillOpacity={0.35} />
        </>
      );
    }
  }
}

const styles = StyleSheet.create({
  untouched: { pointerEvents: 'none' },
  when: { flexDirection: 'row', alignItems: 'center', minHeight: 24 },
  grow: { flex: 1 },
  latest: { fontWeight: '700' },
  row: { paddingBottom: 14 },
  title: { minHeight: titleHeight, flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { flex: 1, fontWeight: '600' },
  more: { marginTop: -6, paddingBottom: 6 },
  tick: { position: 'absolute', right: 0, width: side - 8, textAlign: 'left', fontSize: 12, lineHeight: 18 },
  dates: { height: dates, marginTop: -8 },
  date: { position: 'absolute', width: 72, textAlign: 'center', fontSize: 12, lineHeight: 18 },
  marker: { position: 'absolute', top: titleHeight, bottom: dates, width: 1 },
});

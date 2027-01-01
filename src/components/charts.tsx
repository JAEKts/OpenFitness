import { StyleSheet, View } from 'react-native';
import Svg, { Line, Path, Rect } from 'react-native-svg';

import { BodyMap } from '@/components/body-map';
import { Card } from '@/components/card';
import { type Mark, type Reading, type Row, TimeChart } from '@/components/time-chart';
import { Txt } from '@/components/ui';
import type { FoodDay, TrainingDay } from '@/db/progress';
import type { Targets } from '@/db/targets';
import type { Estimate } from '@/lib/burn';
import { addDays, type Day, dayNumber, today } from '@/lib/dates';
import { showNumber } from '@/lib/numbers';
import { average, daysIn, groupBy, startOf, type Step, stepsBetween, ticks } from '@/lib/scale';
import type { Point } from '@/lib/trend';
import { chartNames, type ProgressChart } from '@/lib/parts';
import { capital } from '@/lib/text';
import { convertWeight, type WeightUnit } from '@/lib/units';
import { corner, gutter, usePageWidth, useTheme, useZoom } from '@/theme';

/** The dates every chart on the page covers. */
export type Span = { from: Day; to: Day; step: Step; /** 0 for Sunday. */ weekStart: number };
export type TargetFrom = Targets & { from: Day };

/** The middle of a day, and the middle of a bar. */
const noon = (day: Day) => dayNumber(day) + 0.5;
const middle = (start: Day, step: Step) => dayNumber(start) + daysIn(start, step) / 2;
const tens = (value: number) => Math.round(value / 10) * 10;
export const showKcal = (value: number) => `${showNumber(tens(value))} kcal`;
const showGrams = (value: number) => `${showNumber(value)} g`;
const signed = (value: number, decimals: number) =>
  `${value > 0 ? '+' : value < 0 ? '−' : ''}${showNumber(Math.abs(value), decimals)}%`;

/** The day in the middle of a bar, where the marker stands, or the latest day there is. */
const dayUnder = (start: Day, { step, to }: Span): Day => {
  const day = addDays(start, Math.floor(daysIn(start, step) / 2));
  return day < to ? day : to;
};

/** The value on a day, or the one before it when that day has none. */
const upTo = <T extends { day: Day }>(points: T[], day: Day | null): T | undefined =>
  (day === null ? points : points.filter((point) => point.day <= day)).at(-1);

type FoodStep = { start: Day; at: number; counts: boolean } & Record<'kcal' | 'protein' | 'carbs' | 'fat', number>;

/**
 * One bar for each day, or the average day of each week. Averages leave out today and the odd days,
 * unless a week has no others. Those bars are drawn faint.
 */
export function foodSteps(days: FoodDay[], { step, weekStart }: Span): FoodStep[] {
  const groups = groupBy(days, ({ day }) => startOf(day, step, weekStart));
  return [...groups].map(([start, all]) => {
    const counting = all.filter((day) => day.counts);
    const used = counting.length > 0 ? counting : all;
    const mean = (name: 'kcal' | 'protein' | 'carbs' | 'fat') => average(used.map((day) => day[name]))!;
    return {
      start,
      at: middle(start, step),
      counts: counting.length > 0,
      kcal: mean('kcal'),
      protein: mean('protein'),
      carbs: mean('carbs'),
      fat: mean('fat'),
    };
  });
}

/** The targets you had on each date, as a dashed line with a step wherever you changed them. */
function targetLine(history: TargetFrom[], name: keyof Targets, { from, to }: Span): Mark {
  const value = (day: Day) =>
    (upTo(
      history.map((t) => ({ ...t, day: t.from })),
      day,
    ) ?? history[0])?.[name] ?? 0;
  const points = [{ at: dayNumber(from), value: value(from) }];
  for (const { from: day } of history) {
    if (day <= from || day > to) continue;
    points.push({ at: dayNumber(day), value: points.at(-1)!.value }, { at: dayNumber(day), value: value(day) });
  }
  points.push({ at: dayNumber(to) + 1, value: points.at(-1)!.value });
  // Zero means there was no target.
  return { kind: 'line', dashed: true, colour: 'ink', points: points.every((p) => p.value > 0) ? points : [] };
}

const heights = (marks: Mark[]): number[] =>
  marks.flatMap((mark): number[] => {
    if (mark.kind === 'bars') return mark.bars.map(({ value }) => value);
    if (mark.kind === 'band') return mark.points.flatMap(({ low, high }) => [low, high]);
    return mark.points.map(({ value }) => value);
  });

/** A row whose numbers start from zero, for bars. */
function barRow(row: Omit<Row, 'ticks'>, about = 2): Row {
  return { ...row, ticks: ticks(0, Math.max(1, ...heights(row.marks)), about) };
}

/** The same for things you count, which don't come in halves. */
function countRow(row: Omit<Row, 'ticks'>): Row {
  const { ticks, ...rest } = barRow(row);
  return { ...rest, ticks: ticks.filter(Number.isInteger) };
}

/** A row that only shows the range its line moves in, which is at least `least` high. */
function lineRow(row: Omit<Row, 'ticks'>, least: number, about = 2): Row {
  const all = heights(row.marks);
  if (all.length === 0) return { ...row, ticks: [0, 1] };
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const room = Math.max(0, least - (high - low)) / 2;
  return { ...row, ticks: ticks(low - room, high + room, about) };
}

const foodRow = (
  title: string,
  name: 'kcal' | 'protein' | 'carbs' | 'fat',
  colour: 'quiet' | 'red' | 'blue' | 'yellow',
  steps: FoodStep[],
  targets: TargetFrom[],
  span: Span,
  height: number,
): Row =>
  barRow({
    title,
    height,
    tick: (value) => showNumber(value),
    marks: [
      { kind: 'bars', colour, bars: steps.map((step) => ({ at: step.at, value: step[name], faint: !step.counts })) },
      targetLine(targets, name, span),
    ],
    read: (day) => {
      const step = day === null ? steps.at(-1) : steps.find(({ start }) => start === day);
      if (!step) return null;
      return { text: name === 'kcal' ? showKcal(step.kcal) : showGrams(step[name]) };
    },
  });

/** Body weight as a line through the swings, in the unit you use. */
function weightRow(
  title: string,
  trend: Point[],
  unit: WeightUnit,
  span: Span,
  height: number,
  more: Mark[] = [],
): Row {
  const inUnit = (kg: number) => convertWeight(kg, 'kg', unit);
  const points = trend
    .filter(({ day }) => day >= span.from)
    .map(({ day, value }) => ({ day, at: noon(day), value: inUnit(value) }));
  return lineRow(
    {
      title,
      height,
      tick: (value) => showNumber(value, 1),
      marks: [...more, { kind: 'line', colour: 'ink', points }],
      read: (day) => {
        const point = upTo(points, day && dayUnder(day, span));
        return point ? { text: `${showNumber(point.value, 1)} ${unit}`, at: point.at, value: point.value } : null;
      },
    },
    unit === 'kg' ? 1 : 2,
    height > 100 ? 4 : 2,
  );
}

const burnMarks = (estimates: Estimate[]): Mark[] => [
  { kind: 'band', colour: 'steel', points: estimates.map(({ day, low, high }) => ({ at: noon(day), low, high })) },
  { kind: 'line', colour: 'ink', points: estimates.map(({ day, burn }) => ({ at: noon(day), value: burn })) },
];

/** How much stronger your key lifts got over the span, as a line that starts at zero. */
function strengthRow(strength: Point[], span: Span, height: number): Row | null {
  const lifted = strength.filter(({ day }) => day >= startOf(span.from, 'week', span.weekStart));
  if (lifted.length === 0) return null;
  const base = lifted[0]!.value;
  const points = lifted.map(({ day, value }) => ({
    day,
    at: Math.min(middle(day, 'week'), noon(span.to)),
    value: (value / base) * 100 - 100,
  }));
  return lineRow(
    {
      title: 'Strength',
      height,
      tick: (value) => signed(value, 1),
      marks: [
        { kind: 'line', colour: 'ink', points },
        { kind: 'dots', colour: 'ink', points, size: points.length > 30 ? 1.5 : height > 100 ? 3.5 : 2.5 },
      ],
      read: (day) => {
        const point = upTo(points, day && dayUnder(day, span));
        return point ? { text: signed(point.value, 1), at: point.at, value: point.value } : null;
      },
    },
    4,
    height > 100 ? 4 : 2,
  );
}

/** How often you trained, or how much you lifted, as a bar for each day, week or month. */
function trainingRow(
  name: 'workouts' | 'lifted',
  days: TrainingDay[],
  span: Span,
  unit: WeightUnit,
  height: number,
): Row {
  const { from, to, step, weekStart } = span;
  const starts = stepsBetween(from, to, step, weekStart);
  const groups = groupBy(days, ({ day }) => startOf(day, step, weekStart));
  const value = (start: Day) => {
    const all = groups.get(start) ?? [];
    return name === 'workouts'
      ? all.reduce((sum, { workouts }) => sum + workouts, 0)
      : convertWeight(
          all.reduce((sum, { volumeKg }) => sum + volumeKg, 0),
          'kg',
          unit,
        );
  };
  return (name === 'workouts' ? countRow : barRow)({
    title: chartNames[name],
    height,
    tick: (tick) => (tick >= 10_000 ? `${showNumber(tick / 1000, 1)}K` : showNumber(tick, 1)),
    marks: [
      {
        kind: 'bars',
        colour: name === 'workouts' ? 'green' : 'ink',
        bars: starts.map((start) => ({ at: middle(start, step), value: value(start) })),
      },
    ],
    read: (day) => {
      const now = value(day ?? starts.at(-1)!);
      return { text: name === 'workouts' ? String(now) : `${showNumber(now)} ${unit}` };
    },
  });
}

type TimelineData = {
  span: Span;
  strength: Point[];
  steps: FoodStep[];
  targets: TargetFrom[];
  trend: Point[];
  estimates: Estimate[];
  training: TrainingDay[];
  unit: WeightUnit;
  carbsName: string;
};

/** One of the low charts that share their dates, or null when there's nothing to draw yet. */
export function timelineRow(chart: ProgressChart, data: TimelineData): Row | null {
  const { span, steps, targets, trend, unit } = data;
  const height = 52;
  const food = (name: Parameters<typeof foodRow>[1], colour: Parameters<typeof foodRow>[2], title: string) =>
    steps.length === 0 ? null : foodRow(title, name, colour, steps, targets, span, height);
  switch (chart) {
    case 'strength':
      return strengthRow(data.strength, span, height);
    case 'workouts':
    case 'lifted':
      return data.training.length === 0 ? null : trainingRow(chart, data.training, span, unit, height);
    case 'calories':
      return food('kcal', 'quiet', 'Calories');
    case 'protein':
      return food('protein', 'red', 'Protein');
    case 'carbs':
      return food('carbs', 'blue', data.carbsName);
    case 'fat':
      return food('fat', 'yellow', 'Fat');
    case 'weight':
      return trend.some(({ day }) => day >= span.from) ? weightRow('Body weight', trend, unit, span, height) : null;
    case 'burn': {
      const burn = data.estimates.filter(({ day }) => day >= span.from);
      if (burn.length === 0) return null;
      return lineRow(
        {
          title: 'Burn',
          height,
          tick: (value) => showNumber(value),
          marks: burnMarks(burn),
          read: (day) => {
            const point = upTo(burn, day && dayUnder(day, span));
            return point ? { text: showKcal(point.burn), at: noon(point.day), value: point.burn } : null;
          },
        },
        400,
      );
    }
  }
}

/** Strength, food, body weight and burn over the same dates. */
export function Timeline({ span, rows }: { span: Span; rows: Row[] }) {
  return <TimeChart {...span} rows={rows} spoken={spoken(rows)} hint />;
}

/** How much stronger your key lifts got, together. */
export function StrengthChart({ span, strength }: { span: Span; strength: Point[] }) {
  const row = strengthRow(strength, span, 160);
  return row && <TimeChart {...span} rows={[row]} spoken={spoken([row])} hint />;
}

/** "Strength +4.2%, Calories 2,890 kcal": the latest numbers, for screen readers. */
const spoken = (rows: Row[]) =>
  rows.map(({ title, read }) => `${title} ${read(null)?.text ?? 'nothing yet'}`).join(', ');

type BurnProps = { span: Span; estimates: Estimate[]; food: FoodDay[]; targets: TargetFrom[] };

/** What you really burn and how sure that is, next to what you ate and your target. */
export function BurnChart({ span, estimates, food, targets }: BurnProps) {
  const burn = estimates.filter(({ day }) => day >= span.from);
  // By week at the least: single days of eating jump about far more than burn does.
  const eaten = foodSteps(food, { ...span, step: span.step === 'day' ? 'week' : span.step }).filter(
    ({ counts, at }) => counts && at >= dayNumber(span.from),
  );
  const target = targetLine(targets, 'kcal', span);
  const hasTarget = target.kind === 'line' && target.points.length > 0;
  const read = (day: Day | null): Reading | null => {
    const point = upTo(burn, day && dayUnder(day, span));
    if (!point) return null;
    const week = day === null ? eaten.at(-1) : eaten.filter(({ start }) => start <= day).at(-1);
    const range = `Between ${showNumber(tens(point.low))} and ${showNumber(tens(point.high))}`;
    return {
      text: showKcal(point.burn),
      more: week ? `${range}. You ate ${showNumber(tens(week.kcal))}.` : `${range}.`,
      at: noon(point.day),
      value: point.burn,
    };
  };
  const row = lineRow(
    {
      title: 'You burn about',
      height: 160,
      tick: (value) => showNumber(value),
      marks: [
        ...burnMarks(burn),
        target,
        {
          kind: 'dots',
          colour: 'quiet',
          size: 4,
          points: eaten.map(({ at, kcal }) => ({ at: Math.min(at, noon(span.to)), value: kcal })),
        },
      ],
      read,
    },
    600,
    4,
  );
  return (
    <View>
      <TimeChart {...span} rows={[row]} spoken={`${spoken([row])}. ${read(null)?.more ?? ''}`} hint />
      <Keys
        keys={[
          { look: 'line', label: 'Burn' },
          { look: 'band', label: 'Likely range' },
          ...(eaten.length > 0 ? [{ look: 'dot', label: 'Eaten, on average' } as const] : []),
          ...(hasTarget ? [{ look: 'dashes', label: 'Target' } as const] : []),
        ]}
      />
    </View>
  );
}

type WeightProps = {
  span: Span;
  weighIns: Point[];
  trend: Point[];
  unit: WeightUnit;
  /** Percent of body weight a week, and the day that began. Null without a goal. */
  goal: { rate: number; from: Day } | null;
};

/** Every weigh-in, the line through them, and the pace your goal needs. */
export function WeightChart({ span, weighIns, trend, unit, goal }: WeightProps) {
  const inUnit = (kg: number) => convertWeight(kg, 'kg', unit);
  const shown = weighIns.filter(({ day }) => day >= span.from);
  const paceFrom = goal && [goal.from, span.from, trend[0]?.day ?? span.from].reduce((a, b) => (a > b ? a : b));
  const begin = paceFrom === null ? undefined : upTo(trend, paceFrom);
  const last = trend.at(-1);
  const pace =
    goal && begin && last && dayNumber(last.day) - dayNumber(begin.day) >= 7
      ? [begin.day, last.day].map((day) => ({
          at: noon(day),
          value: inUnit(begin.value * (1 + ((goal.rate / 100) * (dayNumber(day) - dayNumber(begin.day))) / 7)),
        }))
      : [];
  const row = weightRow('Trend', trend, unit, span, 160, [
    { kind: 'dots', colour: 'edge', points: shown.map(({ day, value }) => ({ at: noon(day), value: inUnit(value) })) },
    { kind: 'line', colour: 'ink', dashed: true, points: pace },
  ]);
  return (
    <View>
      <TimeChart {...span} rows={[row]} spoken={spoken([row])} hint />
      <Keys
        keys={[
          { look: 'faintDot', label: 'Weigh-ins' },
          { look: 'line', label: 'Trend' },
          ...(pace.length > 0 ? [{ look: 'dashes', label: 'Your goal’s pace' } as const] : []),
        ]}
      />
    </View>
  );
}

type NutrientProps = {
  title: string;
  span: Span;
  days: { day: Day; amount: number }[];
  /** What to get, or else what to stay under. */
  target: number | null;
  show: (value: number) => string;
};

/** One nutrient on each day, against what someone needs. */
export function NutrientChart({ title, span, days, target, show }: NutrientProps) {
  const bars = days.map(({ day, amount }) => ({ at: noon(day), value: amount, faint: day === span.to }));
  const line = [dayNumber(span.from), dayNumber(span.to) + 1].map((at) => ({ at, value: target ?? 0 }));
  const row = barRow(
    {
      title,
      height: 110,
      tick: (value) => showNumber(value, 1),
      marks: [
        { kind: 'bars', colour: 'quiet', bars },
        ...(target === null ? [] : [{ kind: 'line', dashed: true, colour: 'ink', points: line } as const]),
      ],
      read: (day) => {
        const found = day === null ? days.at(-1) : days.find((one) => one.day === day);
        return found ? { text: show(found.amount) } : null;
      },
    },
    3,
  );
  return <TimeChart {...span} rows={[row]} spoken={spoken([row])} hint />;
}

type FoodProps = { span: Span; steps: FoodStep[]; targets: TargetFrom[]; carbsName: string };

/** Calories and each macro against your targets. */
export function FoodCharts({ span, steps, targets, carbsName }: FoodProps) {
  // The three don't add up to the calories exactly, so each gets its share of them.
  const stacked = steps.map((step) => {
    const [protein, carbs, fat] = [step.protein * 4, step.carbs * 4, step.fat * 9];
    const all = protein + carbs + fat;
    const share = all > 0 ? step.kcal / all : 0;
    return { ...step, tops: { protein: protein * share, carbs: (protein + carbs) * share } };
  });
  const bars = (
    colour: 'red' | 'blue' | 'yellow',
    edges: (step: (typeof stacked)[number]) => [number, number],
  ): Mark => ({
    kind: 'bars',
    colour,
    bars: stacked.map((step) => {
      const [under, value] = edges(step);
      return { at: step.at, under, value, faint: !step.counts, capped: colour === 'yellow' };
    }),
  });
  const calories = barRow(
    {
      title: 'Calories',
      height: 120,
      tick: (value) => showNumber(value),
      marks: [
        bars('red', ({ tops }) => [0, tops.protein]),
        bars('blue', ({ tops }) => [tops.protein, tops.carbs]),
        bars('yellow', ({ tops, kcal }) => [tops.carbs, kcal]),
        targetLine(targets, 'kcal', span),
      ],
      read: (day) => {
        const step = day === null ? steps.at(-1) : steps.find(({ start }) => start === day);
        return step ? { text: showKcal(step.kcal) } : null;
      },
    },
    3,
  );
  const rows = [
    calories,
    foodRow('Protein', 'protein', 'red', steps, targets, span, 52),
    foodRow(carbsName, 'carbs', 'blue', steps, targets, span, 52),
    foodRow('Fat', 'fat', 'yellow', steps, targets, span, 52),
  ];
  const faint = steps.filter(({ counts }) => !counts);
  const isToday = span.step === 'day' && faint.at(-1)?.start === span.to;
  const notes = [
    span.step === 'day' ? null : `Each bar is the average day of a ${span.step}.`,
    isToday ? 'Today is faint because it isn’t over yet.' : null,
    faint.length > (isToday ? 1 : 0)
      ? `${isToday ? 'The other faint' : 'Faint'} bars are left out of your burn.`
      : null,
    targets.length > 0 ? 'The dashed lines are your targets.' : null,
  ];
  return (
    <View>
      <TimeChart {...span} rows={rows} spoken={spoken(rows)} hint />
      <Txt kind="small" quiet>
        {notes.filter(Boolean).join(' ')}
      </Txt>
    </View>
  );
}

type TrainingProps = {
  span: Span;
  days: TrainingDay[];
  muscles: { muscle: string; sets: number }[];
  unit: WeightUnit;
};

/** How often you trained, how much you lifted, and which muscles got the sets. */
export function TrainingCharts({ span, days, muscles, unit }: TrainingProps) {
  const width = usePageWidth() - 2 * gutter;
  const long: Span = { ...span, step: span.step === 'month' ? 'month' : 'week' };
  const rows = (['workouts', 'lifted'] as const).map((name) => trainingRow(name, days, long, unit, 64));
  return (
    <>
      <Card>
        <TimeChart {...long} rows={rows} spoken={`This ${long.step}: ${spoken(rows)}`} hint />
      </Card>
      {muscles.length > 0 && (
        <Card>
          <BodyMap muscles={muscles} width={width} />
          <MuscleList muscles={muscles} weeks={Math.max(1, (dayNumber(span.to) - dayNumber(span.from) + 1) / 7)} />
        </Card>
      )}
    </>
  );
}

/** How many sets every muscle gets in a week, the most first. */
export function MuscleList({ muscles, weeks }: { muscles: TrainingProps['muscles']; weeks: number }) {
  const theme = useTheme();
  const zoom = useZoom();
  const most = Math.max(...muscles.map(({ sets }) => sets), 1);
  return (
    <View style={styles.muscles}>
      <Txt kind="strong">Sets a week for each muscle</Txt>
      {muscles.map(({ muscle, sets }) => (
        <View
          key={muscle}
          accessible
          accessibilityLabel={`${capital(muscle)}, ${showNumber(sets / weeks, 1)} sets a week`}
          style={styles.muscle}>
          <Txt kind="small" style={{ width: 92 * zoom }}>
            {capital(muscle)}
          </Txt>
          <View style={styles.track}>
            <View style={[styles.bar, { width: `${(sets / most) * 100}%`, backgroundColor: theme.ink }]} />
          </View>
          <Txt kind="small" style={[styles.sets, { minWidth: 34 * zoom }]}>
            {showNumber(sets / weeks, 1)}
          </Txt>
        </View>
      ))}
      <Txt kind="small" quiet>
        A set counts fully for the main muscle, and half for the ones that help.
      </Txt>
    </View>
  );
}

type ExerciseProps = { title: string; points: Point[]; show: (value: number) => string };

/** One of the numbers an exercise has, workout by workout. */
export function ExerciseChart({ title, points, show }: ExerciseProps) {
  const [first, to] = [points[0]!.day, today()];
  // A little room before the first dot, or half of it would be off the chart.
  const from = addDays(first, -Math.ceil((dayNumber(to) - dayNumber(first)) / 60));
  const placed = points.map(({ day, value }) => ({ day, at: noon(day), value }));
  const span: Span = { from, to, step: 'day', weekStart: 0 }; // which makes no difference to days
  const highest = Math.max(...points.map(({ value }) => value));
  const row = lineRow(
    {
      title,
      height: 150,
      tick: (value) => showNumber(value, 1),
      marks: [
        { kind: 'line', colour: 'ink', points: placed },
        { kind: 'dots', colour: 'ink', points: placed, size: points.length > 40 ? 2 : 3.5 },
      ],
      read: (day) => {
        const point = upTo(placed, day) ?? placed[0]!;
        return { text: show(point.value), at: point.at, value: point.value, day: point.day };
      },
    },
    highest * 0.1,
    4,
  );
  return (
    <TimeChart
      {...span}
      rows={[row]}
      stops={points.map(({ day }) => day)}
      latest="Last time"
      spoken={`${spoken([row])}, highest ${show(highest)}`}
      hint
    />
  );
}

type Key = { look: 'line' | 'dashes' | 'band' | 'dot' | 'faintDot'; label: string };

/** What each mark stands for. Screen readers get the numbers instead. */
function Keys({ keys }: { keys: Key[] }) {
  const theme = useTheme();
  return (
    <View aria-hidden style={styles.keys}>
      {keys.map(({ look, label }) => (
        <View key={label} style={styles.key}>
          <Svg width={20} height={12}>
            {look === 'line' && <Line x1={0} x2={20} y1={6} y2={6} stroke={theme.ink} strokeWidth={2} />}
            {look === 'dashes' && (
              <Line x1={0} x2={20} y1={6} y2={6} stroke={theme.ink} strokeWidth={1.5} strokeDasharray={[6, 4]} />
            )}
            {look === 'band' && <Rect width={20} height={12} fill={theme.steel} fillOpacity={0.3} />}
            {look === 'dot' && <Path d="M6 6a4 4 0 1 0 8 0a4 4 0 1 0 -8 0" fill={theme.quiet} />}
            {look === 'faintDot' && <Path d="M7 6a3 3 0 1 0 6 0a3 3 0 1 0 -6 0" fill={theme.edge} />}
          </Svg>
          <Txt kind="small" quiet>
            {label}
          </Txt>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  keys: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  muscles: { gap: 8, paddingTop: 8 },
  muscle: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 24 },
  track: { flex: 1 },
  bar: { height: 12, borderTopRightRadius: corner.mark, borderBottomRightRadius: corner.mark, minWidth: 2 },
  sets: { fontVariant: ['tabular-nums'], textAlign: 'right' },
});

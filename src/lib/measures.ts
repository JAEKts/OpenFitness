import { showNumber } from './numbers.ts';
import type { WeightUnit } from './units.ts';

/** What a measurement is counted in. Lengths are in the unit someone uses for their height. */
type Sort = 'percent' | 'length' | 'pressure' | 'beats';
type Measure = { name: string; sort: Sort; how?: string };

const sides = (name: string, how: string) => ({
  left: { name: `Left ${name}`, sort: 'length', how } as const,
  right: { name: `Right ${name}`, sort: 'length', how } as const,
});
const arm = sides('upper arm', 'Around the widest part, with the arm hanging down.');
const forearm = sides('forearm', 'Around the widest part, just below the elbow.');
const thigh = sides('thigh', 'Around the widest part, standing with your weight on both feet.');
const calf = sides('calf', 'Around the widest part, standing with your weight on both feet.');

/** Everything you can keep track of besides body weight, in the order it's listed. */
export const measures = {
  body_fat: { name: 'Body fat', sort: 'percent', how: 'From a scale, calipers or a scan. Use the same one each time.' },
  waist: { name: 'Waist', sort: 'length', how: 'Around your belly button, after breathing out.' },
  hips: { name: 'Hips', sort: 'length', how: 'Around the widest part, with your feet together.' },
  chest: { name: 'Chest', sort: 'length', how: 'Around the widest part, after breathing out.' },
  shoulders: { name: 'Shoulders', sort: 'length', how: 'Around the widest part, with your arms hanging down.' },
  neck: { name: 'Neck', sort: 'length', how: 'Just below the voice box.' },
  arm_left: arm.left,
  arm_right: arm.right,
  forearm_left: forearm.left,
  forearm_right: forearm.right,
  thigh_left: thigh.left,
  thigh_right: thigh.right,
  calf_left: calf.left,
  calf_right: calf.right,
  blood_pressure: {
    name: 'Blood pressure',
    sort: 'pressure',
    how: 'Sit still for five minutes first, with your arm at the height of your heart.',
  },
  heart_rate: {
    name: 'Resting heart rate',
    sort: 'beats',
    how: 'Before you get up, or after sitting still for five minutes.',
  },
} as const satisfies Record<string, Measure>;
export type MeasureKind = keyof typeof measures;
export const allMeasures = Object.keys(measures) as MeasureKind[];

export const isBuiltIn = (kind: string): kind is MeasureKind => kind in measures;

/** A kind of someone's own, such as sleep in hours. Its id is the kind of its measurements. */
export type OwnMeasure = { id: string; name: string; unit: string };

export type LengthUnit = 'cm' | 'in';
export const lengthUnit = (weight: WeightUnit, height: 'cm' | 'ft' | null): LengthUnit =>
  height === null ? (weight === 'lb' ? 'in' : 'cm') : height === 'ft' ? 'in' : 'cm';

/** Something to measure, as a page shows it: one of the app's kinds, or one of someone's own. */
export type Measurable = {
  kind: string;
  name: string;
  /** What a new one is stored in. */
  unit: string;
  isPressure: boolean;
  how?: string;
};

/** Everything there is to measure, the app's own kinds first. */
export function allMeasurables(own: OwnMeasure[], length: LengthUnit): Measurable[] {
  const units = { percent: '%', length, pressure: 'mmHg', beats: 'bpm' };
  return [
    ...allMeasures.map((kind) => {
      const { name, sort, how } = measures[kind];
      return { kind, name, unit: units[sort], isPressure: sort === 'pressure', how };
    }),
    ...own.map(({ id, name, unit }) => ({ kind: id, name, unit, isPressure: false })),
  ];
}

export type Taken = { kind: string; value: number; second: number | null; unit: string };

/** A stored length in the unit someone uses now. Everything else stays in the unit it has. */
export function inUnit({ kind, unit }: Pick<Taken, 'kind' | 'unit'>, value: number, length: LengthUnit): number {
  const isLength = isBuiltIn(kind) && measures[kind].sort === 'length';
  if (!isLength || unit === length) return value;
  return unit === 'in' ? value * 2.54 : value / 2.54;
}

/** "34.5 in", "18.2%", "118/76 mmHg", "58 beats a minute" or "7.5 hours". */
export function showMeasure(taken: Taken, length: LengthUnit, show = showNumber): string {
  const { kind, value, second, unit } = taken;
  if (!isBuiltIn(kind)) return `${show(value, 2)}${unit === '' || unit === '%' ? unit : ` ${unit}`}`;
  switch (measures[kind].sort) {
    case 'pressure':
      return `${show(value)}/${second === null ? '–' : show(second)} mmHg`;
    case 'beats':
      return `${show(value)} beats a minute`;
    case 'percent':
      return `${show(value, 1)}%`;
    default:
      return `${show(inUnit(taken, value, length), 1)} ${length}`;
  }
}

/** Not for what nobody measures, so it's a slip of the finger: a waist of 340 inches. */
export function isLikely({ kind, value, second, unit }: Taken): boolean {
  if (!isBuiltIn(kind)) return value >= 0;
  switch (measures[kind].sort) {
    case 'percent':
      return value >= 2 && value <= 75;
    case 'pressure':
      return second !== null && value >= 50 && value <= 300 && second >= 20 && second < value;
    case 'beats':
      return value >= 20 && value <= 250;
    default: {
      const cm = unit === 'in' ? value * 2.54 : value;
      return cm >= 10 && cm <= 300;
    }
  }
}

/** The ones someone keeps track of: what they chose, or else whatever they measured. */
export function chosenMeasures(setting: string | null, measured: string[], all: Measurable[]): Measurable[] {
  const chosen = setting === null ? ['waist', 'body_fat'] : setting.split(',');
  return all.filter(({ kind }) => chosen.includes(kind) || measured.includes(kind));
}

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

export type LengthUnit = 'cm' | 'in';
export type MeasureUnit = LengthUnit | '%' | 'mmHg' | 'bpm';
export const lengthUnit = (weight: WeightUnit, height: 'cm' | 'ft' | null): LengthUnit =>
  height === null ? (weight === 'lb' ? 'in' : 'cm') : height === 'ft' ? 'in' : 'cm';

/** What a new one is stored in. */
export function unitOf(kind: MeasureKind, length: LengthUnit): MeasureUnit {
  return ({ percent: '%', length, pressure: 'mmHg', beats: 'bpm' } as const)[measures[kind].sort];
}

export type Taken = { value: number; second: number | null; unit: MeasureUnit };

/** A stored length in the unit you use now. Everything else has only one unit. */
export const inUnit = (value: number, from: MeasureUnit, length: LengthUnit): number =>
  from === length || (from !== 'cm' && from !== 'in') ? value : from === 'in' ? value * 2.54 : value / 2.54;

/** "34.5 in", "18.2%", "118/76 mmHg" or "58 beats a minute". */
export function showMeasure({ value, second, unit }: Taken, length: LengthUnit, show = showNumber): string {
  if (unit === 'mmHg') return `${show(value)}/${second === null ? '–' : show(second)} mmHg`;
  if (unit === 'bpm') return `${show(value)} beats a minute`;
  if (unit === '%') return `${show(value, 1)}%`;
  return `${show(inUnit(value, unit, length), 1)} ${length}`;
}

/** What nobody measures, so it's a slip of the finger: a waist of 340 inches. */
export function isLikely(kind: MeasureKind, { value, second, unit }: Taken): boolean {
  switch (measures[kind].sort) {
    case 'percent':
      return value >= 2 && value <= 75;
    case 'pressure':
      return second !== null && value >= 50 && value <= 300 && second >= 20 && second < value;
    case 'beats':
      return value >= 20 && value <= 250;
    default: {
      const cm = inUnit(value, unit, 'cm');
      return cm >= 10 && cm <= 300;
    }
  }
}

/** The ones someone keeps track of: what they chose, or else whatever they measured. */
export const chosenMeasures = (setting: string | null, measured: MeasureKind[]): MeasureKind[] => {
  const chosen = setting === null ? (['waist', 'body_fat'] as MeasureKind[]) : setting.split(',');
  return allMeasures.filter((kind) => chosen.includes(kind) || measured.includes(kind));
};

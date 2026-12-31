import { readCsv } from './csv.ts';
import type { Day } from './dates.ts';
import { readNumber, readWrittenDate, startAt } from './imported.ts';
import { isLikely, type LengthUnit, type MeasureKind } from './measures.ts';
import type { WeightUnit } from './units.ts';

/** One number from another app's file. Body weight has a place of its own in this app. */
export type ReadMeasurement =
  | { day: Day; kind: 'weight'; value: number; unit: WeightUnit }
  | { day: Day; kind: MeasureKind; value: number; unit: MeasureUnit; second?: number }
  // Something this app has no kind for, such as sleep. It becomes one of someone's own.
  | { day: Day; kind: 'own'; name: string; value: number; unit: string };

type MeasureUnit = LengthUnit | '%' | 'mmHg' | 'bpm';
type Column = { kind: 'weight'; unit: WeightUnit } | { kind: MeasureKind; unit: MeasureUnit };

/** Other names for the same places, from Hevy, MyFitnessPal and people's own lists. */
const places: [RegExp, string][] = [
  [/forearm/, 'forearm'],
  [/bicep|\barms?\b/, 'arm'],
  [/thigh/, 'thigh'],
  [/cal(f|ves)/, 'calf'],
  [/waist/, 'waist'],
  [/abdomen/, 'abdomen'],
  [/hip/, 'hips'],
  [/chest/, 'chest'],
  [/shoulder/, 'shoulders'],
  [/neck/, 'neck'],
];

/** What a column has, by its name: "left_bicep_cm" is the left upper arm in centimeters. */
function columnOf(name: string): Column | 'abdomen' | null {
  const words = name
    .toLowerCase()
    .replace(/[^a-z%]+/g, ' ')
    .trim();
  const has = (word: RegExp) => word.test(words);
  if (has(/^(body )?weight\b/) && !has(/goal|target|lean|trend/)) {
    return { kind: 'weight', unit: has(/\b(lbs?|pounds)\b/) ? 'lb' : 'kg' };
  }
  // In grams, it's what someone ate.
  if (has(/\bfat\b/) && !has(/\b(g|kg|lbs?)\b/)) return { kind: 'body_fat', unit: '%' };
  if (has(/^blood pressure\b/)) return { kind: 'blood_pressure', unit: 'mmHg' };
  if (has(/^resting (heart rate|pulse)\b/)) return { kind: 'heart_rate', unit: 'bpm' };
  // A length with no unit is in centimeters, as in Hevy.
  const unit = has(/\b(in|inch|inches)\b/) ? 'in' : 'cm';
  const place = places.find(([word]) => word.test(words))?.[1];
  if (!place) return null;
  if (place === 'abdomen') return 'abdomen';
  if (!['forearm', 'arm', 'thigh', 'calf'].includes(place)) return { kind: place as MeasureKind, unit };
  const side = has(/\bleft\b/) ? 'left' : has(/\bright\b/) ? 'right' : null;
  return side && { kind: `${place}_${side}` as MeasureKind, unit };
}

/** "2025-03-28", "28 Mar 2025, 17:29", "Mar 28, 2025" or "28.03.2025". Which of 3/4/2025 is the month, nobody knows. */
function readDay(text: string): Day | null {
  const iso = /^(20\d\d)-(\d\d)-(\d\d)/.exec(text)?.slice(1).map(Number);
  if (iso) return startAt(iso).day;
  const dots = /^(\d{1,2})\.(\d{1,2})\.(20\d\d)/.exec(text)?.slice(1).map(Number);
  if (dots) return startAt([dots[2]!, dots[1]!, dots[0]!]).day;
  return readWrittenDate(/\d:\d\d/.test(text) ? text : `${text}, 12:00`)?.day ?? null;
}

type Read = { found: ReadMeasurement[]; skipped: string[] };

/** Cronometer's file has a row for each measurement, with its name and unit beside it. */
function readRows(header: string[], rows: string[][]): Read {
  const at = (name: string) => header.findIndex((heading) => heading.trim().toLowerCase() === name);
  const [dayAt, metricAt, unitAt, amountAt] = [at('day'), at('metric'), at('unit'), at('amount')];
  const found: ReadMeasurement[] = [];
  const skipped = new Set<string>();
  for (const row of rows) {
    const [metric = '', unit = '', amount = ''] = [row[metricAt], row[unitAt], row[amountAt]];
    const day = readDay((row[dayAt] ?? '').trim());
    if (day === null) throw new Error(`The date “${row[dayAt] ?? ''}” can’t be read.`);
    const column = columnOf(`${metric} ${unit}`);
    const [value = null, second] = amount.split('/').map(readNumber);
    if (value === null || value < 0 || (column !== null && value === 0)) {
      skipped.add(metric);
      continue;
    }
    if (column === null || column === 'abdomen') {
      found.push({ day, kind: 'own', name: metric.trim(), value, unit: unit.trim() });
    } else if (column.kind === 'weight') found.push({ day, value, ...column });
    else if (isLikely({ kind: column.kind, value, second: second ?? null, unit: column.unit })) {
      found.push({ day, value, ...column, ...(second ? { second } : {}) });
    }
  }
  return { found, skipped: [...skipped] };
}

/**
 * Reads a file with a date and a column for each measurement, such as the one from Hevy, or with a row for each,
 * such as the one from Cronometer. `skipped` is what this app has no place for.
 */
export function readMeasurements(text: string): Read {
  const [header = [], ...rows] = readCsv(text.replace(/^\uFEFF/, '').trimStart());
  if (header.some((name) => name.trim().toLowerCase() === 'metric')) return readRows(header, rows);
  const dateAt = header.findIndex((name) => /^(date|day)\b/i.test(name.trim()));
  if (dateAt < 0) throw new Error('This file has no dates in it. Is it the one with the measurements?');
  const columns = header.map((name, i) => (i === dateAt ? null : columnOf(name)));
  const hasWaist = columns.some((column) => column !== 'abdomen' && column?.kind === 'waist');

  const found: ReadMeasurement[] = [];
  const used = new Set<number>([dateAt]);
  for (const row of rows) {
    const day = readDay((row[dateAt] ?? '').trim());
    if (day === null) throw new Error(`The date “${row[dateAt] ?? ''}” can’t be read.`);
    columns.forEach((column, i) => {
      const value = readNumber(row[i]);
      if (column === null || value === null || value <= 0) return;
      if (column === 'abdomen') {
        // It's the same as a waist here, which goes around the belly button. Next to a real one it would clash.
        if (hasWaist) return;
        column = { kind: 'waist', unit: 'cm' };
      }
      if (column.kind !== 'weight' && !isLikely({ ...column, value, second: null })) return;
      used.add(i);
      found.push({ day, value, ...column } as ReadMeasurement);
    });
  }
  const isFilled = (i: number) => rows.some((row) => (row[i] ?? '').trim() !== '');
  return { found, skipped: header.filter((_, i) => !used.has(i) && isFilled(i)) };
}

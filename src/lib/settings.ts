import { type Day, dayNumber } from './dates.ts';
import { gymPlates } from './plates.ts';
import type { WeightUnit } from './units.ts';

/**
 * What people can set their own way, with everything that each can be. The first is what it starts as. Only what
 * someone changed gets saved, so a better start reaches everyone who left it alone.
 */
export const choices = {
  /** "phone" goes along with the phone's own light and dark mode. */
  theme: ['phone', 'light', 'dark', 'black'],
  highContrast: [false, true],
  /** Orange and teal in place of red and green, which many people can't tell apart. */
  clearColors: [false, true],
  /** A short buzz when you tick a set or add a food. */
  touchBuzz: [true, false],
  restBuzz: [true, false],
  restSound: [false, true],
  /** Keeps the phone from locking while a workout is open. */
  screenOn: [false, true],
  /** Which workout "last time" is: the latest one with that exercise, or the latest from the same template. */
  lastTime: ['any', 'template'],
  /** Asks how hard a set was once it's ticked: how many reps were left, or RPE. */
  effort: ['off', 'left', 'rpe'],
  /** Which plates go on each side, under the next set with a barbell. */
  platesShown: [true, false],
  /** Says so when a set beats your record. */
  recordNotice: [true, false],
  /** These two go along with the unit for weights, unless you say otherwise. */
  distance: [null, 'km', 'mi'],
  height: [null, 'cm', 'ft'],
  /** The day a week starts on, 0 for Sunday. Null goes along with the phone. */
  weekStart: [null, 0, 1, 2, 3, 4, 5, 6],
  /** Asks for your fingerprint or PIN after this many minutes away. Null never does. */
  lockAfter: [null, 0, 1, 10],
  hideInRecents: [false, true],
  /** How often the app saves a copy of everything by itself. */
  copies: ['off', 'day', 'week'],
  /** Shows when you ate something, and fills in the time for you. */
  eatenTimes: [false, true],
  /** The camera for photos of yourself, and how many seconds it waits. */
  photoCamera: ['front', 'back'],
  photoTimer: [10, 3, 0],
  /** Whether copies have the photos in them. */
  copyPhotos: [true, false],
  /** Takes over weigh-ins that other apps put in Health Connect. */
  healthTakes: [false, true],
} as const;

type Choices = { [K in keyof typeof choices]: (typeof choices)[K][number] };
/** `copyFolder` is where copies go, as the phone's own address for it. `lastCopy` is the day of the latest one. */
export type Settings = Choices & {
  copyFolder: string | null;
  lastCopy: string | null;
  /** The nutrients under the macros on Today, by USDA's numbers: "291,307". */
  onToday: string | null;
  /** The plates you have, such as "45,25,10". Null for the ones that most gyms have. */
  platesLb: string | null;
  platesKg: string | null;
  /** What Today shows under the calories and what Progress shows, in order: see src/lib/parts.ts. */
  todayParts: string | null;
  progressCharts: string | null;
  /** How much to drink in a day, and what one press of plus adds, in milliliters. Null for the usual. */
  waterGoal: string | null;
  waterGlass: string | null;
  /** What the exercise list is narrowed down to: see src/lib/equipment.ts. Null for everything. */
  equipment: string | null;
  /** The measurements someone keeps track of: see src/lib/measures.ts. Null for the usual ones. */
  measures: string | null;
  /** What goes to Health Connect, such as "food,weight", and the moment up to which it has everything. */
  healthShares: string | null;
  healthUpTo: string | null;
  /** What to remind someone of, and when: see src/lib/reminders.ts. */
  reminders: string | null;
};

export const themeNames: Record<Settings['theme'], string> = {
  phone: 'Same as the phone',
  light: 'Light',
  dark: 'Dark',
  black: 'Black',
};

export const defaults: Settings = {
  ...(Object.fromEntries(Object.entries(choices).map(([name, [first]]) => [name, first])) as Choices),
  copyFolder: null,
  lastCopy: null,
  onToday: null,
  platesLb: null,
  platesKg: null,
  todayParts: null,
  progressCharts: null,
  waterGoal: null,
  waterGlass: null,
  equipment: null,
  measures: null,
  healthShares: null,
  healthUpTo: null,
  reminders: null,
};

/** Reads what was saved, leaving out what this version of the app doesn't know. */
export function readSettings(rows: { name: string; value: string }[]): Settings {
  const settings: Record<string, unknown> = { ...defaults };
  for (const { name, value } of rows) {
    if (!Object.hasOwn(defaults, name)) continue;
    const saved: unknown = JSON.parse(value);
    const isKnown = Object.hasOwn(choices, name)
      ? (choices[name as keyof Choices] as readonly unknown[]).includes(saved)
      : typeof saved === 'string' || saved === null;
    if (isKnown) settings[name] = saved;
  }
  return settings as Settings;
}

/** The numbers in `onToday`. */
export const pinned = (onToday: string | null): number[] => (onToday ? onToday.split(',').map(Number) : []);

/** The plates someone has, the heaviest first. */
export function platesOf({ platesLb, platesKg }: Settings, unit: WeightUnit): number[] {
  const own = unit === 'lb' ? platesLb : platesKg;
  return own === null ? gymPlates[unit] : own === '' ? [] : own.split(',').map(Number);
}

/** Whether it's time for the app to save a copy by itself. */
export const isCopyDue = ({ copies, copyFolder, lastCopy }: Settings, now: Day): boolean =>
  copies !== 'off' &&
  copyFolder !== null &&
  (lastCopy === null || dayNumber(now) - dayNumber(lastCopy) >= (copies === 'day' ? 1 : 7));

/** "Documents" for a folder on the phone itself. Other apps give theirs addresses that say nothing. */
export function folderName(address: string): string | null {
  const [, owner, tree] = /^content:\/\/([^/]+)\/tree\/([^/]+)/.exec(address) ?? [];
  if (owner !== 'com.android.externalstorage.documents' || !tree) return null;
  return decodeURIComponent(tree).split(':')[1] || 'The phone’s storage';
}

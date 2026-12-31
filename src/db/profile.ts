import { type Day, today } from '../lib/dates.ts';
import type { Sex } from '../lib/needs.ts';
import { type Units, unitsFor, type WeightUnit } from '../lib/units.ts';
import { getSettings } from './settings.ts';
import { now, type Db } from './types.ts';

export function getWeightUnit(db: Db): WeightUnit {
  return db.getFirstSync<{ unit: WeightUnit }>('SELECT weight_unit AS unit FROM profile WHERE id = 1')!.unit;
}

export const getUnits = (db: Db): Units => unitsFor(getWeightUnit(db), getSettings(db));

export function setWeightUnit(db: Db, unit: WeightUnit) {
  db.runSync('UPDATE profile SET weight_unit = ? WHERE id = 1', unit);
}

/** Whether carbs are shown without fibre. */
export function getNetCarbs(db: Db): boolean {
  return db.getFirstSync<{ net: number }>('SELECT net_carbs AS net FROM profile WHERE id = 1')!.net === 1;
}

export function setNetCarbs(db: Db, net: boolean) {
  db.runSync('UPDATE profile SET net_carbs = ? WHERE id = 1', net ? 1 : 0);
}

/** Seconds of rest after a set, for every exercise without its own. 0 means the timer is off. */
export function getUsualRest(db: Db): number {
  return db.getFirstSync<{ rest: number }>('SELECT rest_seconds AS rest FROM profile WHERE id = 1')!.rest;
}

export function setUsualRest(db: Db, seconds: number) {
  db.runSync('UPDATE profile SET rest_seconds = ? WHERE id = 1', seconds);
}

/** Whether a barcode that isn't on the built-in list may be looked up online. */
export function getOnlineLookup(db: Db): boolean {
  return db.getFirstSync<{ online: number }>('SELECT online_lookup AS online FROM profile WHERE id = 1')!.online === 1;
}

export function setOnlineLookup(db: Db, online: boolean) {
  db.runSync('UPDATE profile SET online_lookup = ? WHERE id = 1', online ? 1 : 0);
}

/** The answers from the setup. Null for anything that hasn't been answered. */
export type About = {
  sex: Sex | null;
  age: number | null;
  heightCm: number | null;
  /** Minutes of walking on a normal day, one of `walkKinds`. */
  walkMinutes: number | null;
  workoutsWeek: number | null;
};

export function getAbout(db: Db, on: Day = today()): About {
  const row = db.getFirstSync<Omit<About, 'age'> & { born: Day | null }>(
    `SELECT sex, birth_date AS born, height_cm AS heightCm, walk_minutes AS walkMinutes,
            workouts_week AS workoutsWeek
     FROM profile WHERE id = 1`,
  )!;
  const { born, ...about } = row;
  if (born === null) return { ...about, age: null };
  const birthdayToCome = on.slice(5) < born.slice(5);
  return { ...about, age: Number(on.slice(0, 4)) - Number(born.slice(0, 4)) - (birthdayToCome ? 1 : 0) };
}

/** Only an age is asked for, so the birthday saved is the day you answered, that many years ago. */
export function saveBody(db: Db, { sex, age, heightCm }: { sex: Sex | null; age: number; heightCm: number }) {
  db.runSync('UPDATE profile SET sex = ?, height_cm = ? WHERE id = 1', sex, heightCm);
  if (getAbout(db).age === age) return;
  const [year, monthAndDay] = [today().slice(0, 4), today().slice(5)];
  db.runSync('UPDATE profile SET birth_date = ? WHERE id = 1', `${Number(year) - age}-${monthAndDay}`);
}

export function saveActivity(db: Db, walkMinutes: number, workoutsWeek: number) {
  db.runSync('UPDATE profile SET walk_minutes = ?, workouts_week = ? WHERE id = 1', walkMinutes, workoutsWeek);
}

/** The setup comes up once, until it's finished or skipped. */
export const needsSetup = (db: Db) =>
  db.getFirstSync('SELECT 1 FROM profile WHERE id = 1 AND setup_at IS NULL') !== null;

export function endSetup(db: Db) {
  db.runSync('UPDATE profile SET setup_at = ? WHERE id = 1', now());
}
